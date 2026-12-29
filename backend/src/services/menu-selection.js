const fail = (status, message) => Object.assign(new Error(message), { status });

async function existingSelection(connection, reservationId) {
  if (!reservationId) return [];
  const [rows] = await connection.execute(
    'SELECT menu_item_id AS itemId, quantity, name_snapshot AS name, unit_price_snapshot AS price FROM reservation_menu_items WHERE reservation_id=?',
    [reservationId],
  );
  return rows;
}

async function validateSelection(connection, requested, date, reservationId, previous, previousDate) {
  if (!Array.isArray(requested) || requested.length > 30) {
    throw fail(400, 'Selecciona como máximo 30 productos del menú.');
  }
  const ids = new Set();
  const selected = [];
  for (const row of [...requested].sort((a, b) => Number(a.itemId) - Number(b.itemId))) {
    const id = String(row.itemId);
    const quantity = Number(row.quantity);
    if (!/^[1-9]\d*$/.test(id) || ids.has(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 5) {
      throw fail(400, 'Puedes pedir hasta 5 unidades de cada producto.');
    }
    ids.add(id);
    const [items] = await connection.execute(
      'SELECT id, category, name, price, available, daily_limit FROM menu_items WHERE id=? FOR UPDATE', [id],
    );
    const item = items[0];
    if (!item) throw fail(400, 'Uno de los productos ya no existe.');
    const prior = previousDate === date ? previous.find((value) => String(value.itemId) === id) : null;
    if (!item.available && quantity > Number(prior?.quantity || 0)) {
      throw fail(409, `${item.name} ya no está disponible para nuevas solicitudes.`);
    }
    const [limits] = await connection.execute(
      'SELECT daily_limit FROM menu_daily_limits WHERE menu_item_id=? AND service_date=?', [id, date],
    );
    const limit = limits[0]?.daily_limit ?? item.daily_limit;
    if (limit === null && quantity > Number(prior?.quantity || 0)) {
      throw fail(409, `${item.name} no admite pedidos anticipados.`);
    }
    const [allocated] = await connection.execute(`
      SELECT rmi.quantity FROM reservation_menu_items rmi
      JOIN reservations r ON r.id=rmi.reservation_id
      WHERE rmi.menu_item_id=? AND r.reservation_date=?
      AND r.status IN ('Pendiente','Confirmada','Completada')
      ${reservationId ? 'AND r.id<>?' : ''} FOR UPDATE
    `, reservationId ? [id, date, reservationId] : [id, date]);
    const used = allocated.reduce((total, value) => total + Number(value.quantity), 0);
    if (limit !== null && used + quantity > Number(limit)) {
      throw fail(409, `Se agotó el cupo de ${item.name} para ${date}.`);
    }
    selected.push({ itemId: id, category: item.category, quantity,
      name: prior?.name || item.name,
      price: prior ? prior.price : item.price });
  }
  return selected;
}

async function replaceSelection(connection, reservationId, selected) {
  await connection.execute('DELETE FROM reservation_menu_items WHERE reservation_id=?', [reservationId]);
  for (const item of selected) {
    await connection.execute(`INSERT INTO reservation_menu_items
      (reservation_id, menu_item_id, quantity, name_snapshot, unit_price_snapshot)
      VALUES (?, ?, ?, ?, ?)`, [reservationId, item.itemId, item.quantity, item.name, item.price]);
  }
}

module.exports = { existingSelection, validateSelection, replaceSelection };
