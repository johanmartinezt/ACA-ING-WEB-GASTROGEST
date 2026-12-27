const { Router } = require('express');
const pool = require('../database/pool');
const { requireUser, requireRoles } = require('../middleware/auth');

const router = Router();
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);
const validId = (id) => /^[1-9]\d*$/.test(String(id));

function parseItem(input = {}) {
  const category = String(input.category || '');
  const name = String(input.name || '').trim();
  const description = String(input.description || '').trim();
  const price = input.price === '' || input.price == null ? null : Number(input.price);
  if (!['Platos', 'Bebidas', 'Cócteles'].includes(category) || !name || name.length > 100 ||
      description.length > 500 || (price !== null && (!Number.isFinite(price) || price < 0 || price > 99999999.99)) ||
      typeof input.available !== 'boolean') {
    const error = new Error('Revisa categoría, nombre, precio y disponibilidad.');
    error.status = 400;
    throw error;
  }
  return { category, name, description, price, available: input.available };
}

router.get('/', wrap(async (_request, response) => {
  const [rows] = await pool.query('SELECT id, category, name, description, price, available FROM menu_items ORDER BY category, name');
  response.json(rows.map((row) => ({
    ...row, id: String(row.id), price: row.price === null ? null : Number(row.price), available: Boolean(row.available),
  })));
}));

router.use(requireUser, requireRoles('superadmin'));

router.post('/', wrap(async (request, response) => {
  const item = parseItem(request.body);
  const [result] = await pool.execute(
    'INSERT INTO menu_items (category, name, description, price, available) VALUES (?, ?, ?, ?, ?)',
    [item.category, item.name, item.description, item.price, item.available],
  );
  response.status(201).json({ id: String(result.insertId), ...item });
}));

router.put('/:id', wrap(async (request, response) => {
  if (!validId(request.params.id)) return response.status(400).json({ error: 'Identificador inválido.' });
  const item = parseItem(request.body);
  const [result] = await pool.execute(
    'UPDATE menu_items SET category=?, name=?, description=?, price=?, available=? WHERE id=?',
    [item.category, item.name, item.description, item.price, item.available, request.params.id],
  );
  if (!result.affectedRows) return response.status(404).json({ error: 'Producto no encontrado.' });
  response.json({ id: request.params.id, ...item });
}));

router.delete('/:id', wrap(async (request, response) => {
  if (!validId(request.params.id)) return response.status(400).json({ error: 'Identificador inválido.' });
  const [result] = await pool.execute('DELETE FROM menu_items WHERE id=?', [request.params.id]);
  if (!result.affectedRows) return response.status(404).json({ error: 'Producto no encontrado.' });
  response.sendStatus(204);
}));

module.exports = router;
