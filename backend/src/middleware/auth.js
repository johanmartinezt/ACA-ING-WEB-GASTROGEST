const jwt = require('jsonwebtoken');
const pool = require('../database/pool');
const secret = require('../config/session');

const cookieName = 'gastrogest_session';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function startSession(response, userId) {
  const token = jwt.sign({ sub: String(userId) }, secret, { expiresIn: '8h' });
  response.cookie(cookieName, token, { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 });
}

function endSession(response) {
  response.clearCookie(cookieName, cookieOptions);
}

async function requireUser(request, response, next) {
  const token = request.cookies?.[cookieName];
  if (!token) return response.status(401).json({ error: 'Inicia sesión para continuar.' });

  try {
    const payload = jwt.verify(token, secret);
    const [rows] = await pool.execute(
      'SELECT id, name, email, phone, role, document_type AS documentType, document_number AS documentNumber, birth_date AS birthDate, address FROM users WHERE id=? AND active=1',
      [payload.sub],
    );
    if (!rows.length) return response.status(401).json({ error: 'La sesión ya no está disponible.' });
    request.user = { ...rows[0], id: String(rows[0].id) };
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return response.status(401).json({ error: 'La sesión expiró. Inicia sesión nuevamente.' });
    }
    next(error);
  }
}

const requireRoles = (...roles) => (request, response, next) => {
  if (!roles.includes(request.user.role)) {
    return response.status(403).json({ error: 'No tienes permiso para esta acción.' });
  }
  next();
};

module.exports = { requireUser, requireRoles, startSession, endSession };
