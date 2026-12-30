const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const pool = require('../database/pool');
const { requireUser, startSession, endSession } = require('../middleware/auth');
const { profileDetails } = require('../services/profile');

const router = Router();
const accessLimit = () => rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);

function publicUser(row) {
  return { id: String(row.id), name: row.name, email: row.email, phone: row.phone, role: row.role,
    documentType: row.documentType || null, documentNumber: row.documentNumber || null,
    birthDate: row.birthDate || null, address: row.address || '' };
}

router.post('/register', accessLimit(), wrap(async (request, response) => {
  const input = request.body || {};
  const profile = profileDetails(input, true);
  const password = String(input.password || '');

  if (password.length < 8 || password.length > 72) {
    return response.status(400).json({ error: 'La contraseña debe tener entre 8 y 72 caracteres.' });
  }

  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    `INSERT INTO users (name, email, phone, document_type, document_number, birth_date, address, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'cliente')`,
    [profile.name, profile.email, profile.phone, profile.documentType,
      profile.documentNumber, profile.birthDate, profile.address, hash],
  );
  startSession(response, result.insertId);
  response.status(201).json({ id: String(result.insertId), ...profile, role: 'cliente' });
}));

router.post('/login', accessLimit(), wrap(async (request, response) => {
  const input = request.body || {};
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (!email || !password) return response.status(400).json({ error: 'Ingresa correo y contraseña.' });

  const [rows] = await pool.execute(
    'SELECT id, name, email, phone, role, document_type AS documentType, document_number AS documentNumber, birth_date AS birthDate, address, password_hash FROM users WHERE email=? AND active=1',
    [email],
  );
  if (!rows.length || !await bcrypt.compare(password, rows[0].password_hash)) {
    return response.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }
  startSession(response, rows[0].id);
  response.json(publicUser(rows[0]));
}));

router.get('/me', requireUser, (request, response) => response.json(request.user));
router.patch('/profile', requireUser, wrap(async (request, response) => {
  const input = request.body || {};
  const profile = profileDetails(input, request.user.role === 'cliente');
  if (profile.email !== request.user.email) {
    const confirmation = String(input.confirmEmail || '').trim().toLowerCase();
    const currentPassword = String(input.currentPassword || '');
    if (confirmation !== profile.email || !currentPassword) {
      return response.status(400).json({ error: 'Confirma el nuevo correo e ingresa tu contraseña actual.' });
    }
    const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id=?', [request.user.id]);
    if (!rows.length || !await bcrypt.compare(currentPassword, rows[0].password_hash)) {
      return response.status(403).json({ error: 'La contraseña actual no coincide.' });
    }
  }
  await pool.execute(`UPDATE users SET name=?, email=?, phone=?, document_type=?, document_number=?,
    birth_date=?, address=? WHERE id=?`,
  [profile.name, profile.email, profile.phone, profile.documentType,
    profile.documentNumber, profile.birthDate, profile.address, request.user.id]);
  response.json({ ...request.user, ...profile });
}));
router.patch('/password', requireUser, (_request, response) => {
  response.status(410).json({ error: 'El cambio de contraseña no está disponible en esta versión.' });
});
router.post('/logout', (_request, response) => {
  endSession(response);
  response.sendStatus(204);
});

module.exports = router;
