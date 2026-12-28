const { Router } = require('express');
const pool = require('../database/pool');
const { requireUser, requireRoles } = require('../middleware/auth');
const { currentBusinessDateTime } = require('../config/business-time');

const router = Router();
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);
const validId = (id) => /^[1-9]\d*$/.test(String(id));
const fail = (status, message) => Object.assign(new Error(message), { status });
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function parseItem(input = {}) {
  const category = String(input.category || '');
  const name = String(input.name || '').trim();
  const description = String(input.description || '').trim();
  const ingredients = String(input.ingredients || '').trim();
  const flavorProfile = String(input.flavorProfile || '').trim();
  const price = input.price === '' || input.price == null ? null : Number(input.price);
  const dailyLimit = input.dailyLimit === '' || input.dailyLimit == null ? null : Number(input.dailyLimit);
  const featured = input.featured ?? false;
  if (!['Entradas', 'Platos', 'Bebidas', 'Cócteles'].includes(category) || !name || name.length > 100 ||
      description.length > 500 || ingredients.length > 500 || flavorProfile.length > 200 ||
      (price !== null && (!Number.isFinite(price) || price < 0 || price > 99999999.99)) ||
      (dailyLimit !== null && (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 65535)) ||
      typeof input.available !== 'boolean' || typeof featured !== 'boolean') {
    const error = new Error('Revisa categoría, nombre, precio y disponibilidad.');
    error.status = 400;
    throw error;
  }
  return { category, name, description, ingredients, flavorProfile, price,
    available: input.available, featured, dailyLimit };
}

router.get('/', wrap(async (request, response) => {
  const date = request.query.date;
  if (date && (!validDate(date) || date < currentBusinessDateTime().date)) {
    return response.status(400).json({ error: 'Selecciona una fecha actual o futura.' });
  }
  const [rows] = await pool.query(`SELECT m.id, m.category, m.name, m.description, m.ingredients,
    m.flavor_profile AS flavorProfile, m.price, m.available, m.featured,
    m.daily_limit AS dailyLimit,
    ${date ? 'COALESCE(d.daily_limit, m.daily_limit) AS effectiveLimit, COALESCE(q.reserved, 0) AS reserved' : 'NULL AS effectiveLimit, 0 AS reserved'}
    FROM menu_items m
    ${date ? `LEFT JOIN menu_daily_limits d ON d.menu_item_id=m.id AND d.service_date=?
      LEFT JOIN (SELECT rmi.menu_item_id, SUM(rmi.quantity) AS reserved
        FROM reservation_menu_items rmi JOIN reservations r ON r.id=rmi.reservation_id
        WHERE r.reservation_date=? AND r.status IN ('Pendiente','Confirmada','Completada')
        GROUP BY rmi.menu_item_id) q ON q.menu_item_id=m.id` : ''}
    ORDER BY m.featured DESC, m.category, m.name`, date ? [date, date] : []);
  response.json(rows.map((row) => ({
    ...row, id: String(row.id), price: row.price === null ? null : Number(row.price),
    available: Boolean(row.available), featured: Boolean(row.featured),
    dailyLimit: row.dailyLimit === null ? null : Number(row.dailyLimit),
    effectiveLimit: row.effectiveLimit === null ? null : Number(row.effectiveLimit),
    remaining: row.effectiveLimit === null ? null : Math.max(0, Number(row.effectiveLimit) - Number(row.reserved)),
  })));
}));

router.use(requireUser, requireRoles('administrador', 'superadmin'));

router.post('/', wrap(async (request, response) => {
  const item = parseItem(request.body);
  const [result] = await pool.execute(
    'INSERT INTO menu_items (category, name, description, ingredients, flavor_profile, price, available, featured, daily_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [item.category, item.name, item.description, item.ingredients, item.flavorProfile,
      item.price, item.available, item.featured, item.dailyLimit],
  );
  response.status(201).json({ id: String(result.insertId), ...item });
}));

router.put('/:id', wrap(async (request, response) => {
  if (!validId(request.params.id)) return response.status(400).json({ error: 'Identificador inválido.' });
  const item = parseItem(request.body);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute('SELECT id FROM menu_items WHERE id=? FOR UPDATE', [request.params.id]);
    if (!existing.length) throw fail(404, 'Producto no encontrado.');
    if (item.dailyLimit !== null) {
      const [overbooked] = await connection.execute(`SELECT r.reservation_date
        FROM reservation_menu_items rmi JOIN reservations r ON r.id=rmi.reservation_id
        LEFT JOIN menu_daily_limits d ON d.menu_item_id=rmi.menu_item_id AND d.service_date=r.reservation_date
        WHERE rmi.menu_item_id=? AND r.reservation_date>=? AND d.menu_item_id IS NULL
        AND r.status IN ('Pendiente','Confirmada','Completada')
        GROUP BY r.reservation_date HAVING SUM(rmi.quantity)>? LIMIT 1`,
      [request.params.id, currentBusinessDateTime().date, item.dailyLimit]);
      if (overbooked.length) throw fail(409, 'El cupo predeterminado no puede ser menor que las unidades ya solicitadas.');
    }
    await connection.execute(
      'UPDATE menu_items SET category=?, name=?, description=?, ingredients=?, flavor_profile=?, price=?, available=?, featured=?, daily_limit=? WHERE id=?',
      [item.category, item.name, item.description, item.ingredients, item.flavorProfile,
        item.price, item.available, item.featured, item.dailyLimit, request.params.id],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  response.json({ id: request.params.id, ...item });
}));

router.put('/:id/daily-limit', wrap(async (request, response) => {
  const { date, limit } = request.body || {};
  if (!validId(request.params.id) || typeof date !== 'string' ||
      !validDate(date) || date < currentBusinessDateTime().date ||
      !Number.isInteger(limit) || limit < 1 || limit > 65535) {
    return response.status(400).json({ error: 'Indica producto, fecha futura y cupo positivo.' });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [items] = await connection.execute('SELECT id FROM menu_items WHERE id=? FOR UPDATE', [request.params.id]);
    if (!items.length) throw fail(404, 'Producto no encontrado.');
    const [used] = await connection.execute(`SELECT COALESCE(SUM(rmi.quantity), 0) AS total
      FROM reservation_menu_items rmi JOIN reservations r ON r.id=rmi.reservation_id
      WHERE rmi.menu_item_id=? AND r.reservation_date=?
      AND r.status IN ('Pendiente','Confirmada','Completada')`, [request.params.id, date]);
    if (used[0].total > limit) throw fail(409, 'El cupo no puede ser menor que las unidades ya solicitadas.');
    await connection.execute(`INSERT INTO menu_daily_limits (menu_item_id, service_date, daily_limit)
      VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE daily_limit=VALUES(daily_limit)`, [request.params.id, date, limit]);
    await connection.commit();
    response.json({ id: request.params.id, date, limit });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.delete('/:id', wrap(async (request, response) => {
  if (!validId(request.params.id)) return response.status(400).json({ error: 'Identificador inválido.' });
  const [linked] = await pool.execute(`SELECT menu_item_id FROM reservation_menu_items WHERE menu_item_id=?
    UNION SELECT menu_item_id FROM reservation_menu_history WHERE menu_item_id=? LIMIT 1`,
  [request.params.id, request.params.id]);
  if (linked.length) return response.status(409).json({ error: 'Este producto tiene reservas asociadas. Márcalo como no disponible.' });
  const [result] = await pool.execute('DELETE FROM menu_items WHERE id=?', [request.params.id]);
  if (!result.affectedRows) return response.status(404).json({ error: 'Producto no encontrado.' });
  response.sendStatus(204);
}));

module.exports = router;
