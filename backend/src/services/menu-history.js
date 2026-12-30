async function insertHistory(connection, reservationId, item, action, previousQuantity, newQuantity,
  previousDate, newDate, userId) {
  await connection.execute(`INSERT INTO reservation_menu_history
    (reservation_id, menu_item_id, product_name, action, previous_quantity,
      new_quantity, previous_date, new_date, changed_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [reservationId, item.itemId, item.name, action, previousQuantity,
    newQuantity, previousDate, newDate, userId]);
}

async function recordMenuChanges(connection, reservationId, previous, selected,
  previousDate, newDate, userId) {
  const before = new Map(previous.map((item) => [String(item.itemId), item]));
  const after = new Map(selected.map((item) => [String(item.itemId), item]));
  const ids = new Set([...before.keys(), ...after.keys()]);
  for (const id of ids) {
    const oldItem = before.get(id);
    const newItem = after.get(id);
    const oldQuantity = Number(oldItem?.quantity || 0);
    const newQuantity = Number(newItem?.quantity || 0);
    if (oldQuantity === newQuantity && previousDate === newDate) continue;
    const action = !oldItem ? 'Agregado' : !newItem ? 'Retirado' : 'Modificado';
    await insertHistory(connection, reservationId, newItem || oldItem, action,
      oldQuantity, newQuantity, oldItem ? previousDate : null,
      newItem ? newDate : null, userId);
  }
}

async function recordMenuRelease(connection, reservationId, userId) {
  const [items] = await connection.execute(`
    SELECT rmi.menu_item_id AS itemId, rmi.quantity, rmi.name_snapshot AS name,
      r.reservation_date AS date
    FROM reservation_menu_items rmi JOIN reservations r ON r.id=rmi.reservation_id
    WHERE rmi.reservation_id=?`, [reservationId]);
  for (const item of items) {
    await insertHistory(connection, reservationId, item, 'Liberado', Number(item.quantity),
      0, String(item.date).slice(0, 10), null, userId);
  }
}

async function getMenuHistory(connection, reservationId, viewerRole) {
  const [rows] = await connection.execute(`SELECT h.id, h.menu_item_id AS itemId,
    h.product_name AS name, h.action, h.previous_quantity AS previousQuantity,
    h.new_quantity AS newQuantity, h.previous_date AS previousDate,
    h.new_date AS newDate, h.changed_at AS changedAt,
    u.name AS changedBy, u.role AS changedByRole
    FROM reservation_menu_history h LEFT JOIN users u ON u.id=h.changed_by
    WHERE h.reservation_id=? ORDER BY h.id`, [reservationId]);
  return rows.map((row) => ({ ...row, id: String(row.id), itemId: String(row.itemId),
    previousDate: row.previousDate ? String(row.previousDate).slice(0, 10) : null,
    newDate: row.newDate ? String(row.newDate).slice(0, 10) : null,
    changedBy: viewerRole === 'cliente'
      ? row.changedByRole === 'cliente' ? 'Cliente' : 'Gastrobar'
      : row.changedBy || 'Sistema',
    changedByRole: undefined }));
}

module.exports = { recordMenuChanges, recordMenuRelease, getMenuHistory };
