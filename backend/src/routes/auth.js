const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const pool = require('../database/pool');
const { requireUser, startSession, endSession } = require('../middleware/auth');

const router = Router();
const accessLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);

function publicUser(row) {
  return { id: String(row.id), name: row.name, email: row.email, phone: row.phone, role: row.role };
}

router.post('/register', accessLimit, wrap(async (request, response) => {
  const input = request.body || {};
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim();
  const password = String(input.password || '');

  if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 255 ||
      !phone || phone.length > 30 || password.length < 8 || password.length > 72) {
    return response.status(400).json({ error: 'Completa nombre, correo, teléfono y una contraseña de 8 a 72 caracteres.' });
  }

  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    "INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'cliente')",
    [name, email, phone, hash],
  );
  startSession(response, result.insertId);
  response.status(201).json({ id: String(result.insertId), name, email, phone, role: 'cliente' });
}));

router.post('/login', accessLimit, wrap(async (request, response) => {
  const input = request.body || {};
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (!email || !password) return response.status(400).json({ error: 'Ingresa correo y contraseña.' });

  const [rows] = await pool.execute(
    'SELECT id, name, email, phone, role, password_hash FROM users WHERE email=? AND active=1',
    [email],
  );
  if (!rows.length || !await bcrypt.compare(password, rows[0].password_hash)) {
    return response.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }
  startSession(response, rows[0].id);
  response.json(publicUser(rows[0]));
}));

router.get('/me', requireUser, (request, response) => response.json(request.user));
router.patch('/password', requireUser, wrap(async (request, response) => {
  const input = request.body || {};
  const currentPassword = String(input.currentPassword || '');
  const newPassword = String(input.newPassword || '');
  if (!currentPassword || newPassword.length < 8 || newPassword.length > 72) {
    return response.status(400).json({ error: 'La nueva contraseña debe tener entre 8 y 72 caracteres.' });
  }
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id=?', [request.user.id]);
  if (!await bcrypt.compare(currentPassword, rows[0].password_hash)) {
    return response.status(400).json({ error: 'La contraseña actual no coincide.' });
  }
  const hash = await bcrypt.hash(newPassword, 12);
  await pool.execute('UPDATE users SET password_hash=? WHERE id=?', [hash, request.user.id]);
  response.sendStatus(204);
}));
router.post('/logout', (_request, response) => {
  endSession(response);
  response.sendStatus(204);
});

module.exports = router;
