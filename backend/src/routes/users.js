const { Router } = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../database/pool');
const { requireUser, requireRoles } = require('../middleware/auth');

const router = Router();
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);

router.use(requireUser, requireRoles('administrador', 'superadmin'));

router.get('/', wrap(async (request, response) => {
  const sql = 'SELECT id, name, email, phone, role, active FROM users';
  const [rows] = request.user.role === 'superadmin'
    ? await pool.query(`${sql} ORDER BY id DESC`)
    : await pool.query(`${sql} WHERE role='empleado' ORDER BY id DESC`);
  response.json(rows.map((row) => ({ ...row, id: String(row.id), active: Boolean(row.active) })));
}));

router.post('/', requireRoles('superadmin'), wrap(async (request, response) => {
  const input = request.body || {};
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim();
  const password = String(input.password || '');
  const role = input.role;
  if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 255 ||
      phone.length > 30 || password.length < 8 || password.length > 72 ||
      !['empleado', 'administrador', 'superadmin'].includes(role)) {
    return response.status(400).json({ error: 'Revisa los datos y el rol de la cuenta.' });
  }

  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    [name, email, phone, hash, role],
  );
  response.status(201).json({ id: String(result.insertId), name, email, phone, role, active: true });
}));

router.patch('/:id/active', requireRoles('superadmin'), wrap(async (request, response) => {
  const active = request.body?.active;
  if (!/^[1-9]\d*$/.test(request.params.id) || typeof active !== 'boolean') {
    return response.status(400).json({ error: 'Indica una cuenta y un estado válidos.' });
  }
  if (request.params.id === request.user.id && !active) {
    return response.status(400).json({ error: 'No puedes desactivar tu propia cuenta.' });
  }
  const [result] = await pool.execute('UPDATE users SET active=? WHERE id=?', [active, request.params.id]);
  if (!result.affectedRows) return response.status(404).json({ error: 'Cuenta no encontrada.' });
  response.json({ id: request.params.id, active });
}));

module.exports = router;
