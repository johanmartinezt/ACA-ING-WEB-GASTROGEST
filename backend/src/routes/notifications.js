const { Router } = require('express');
const pool = require('../database/pool');
const { requireUser } = require('../middleware/auth');

const router = Router();
const wrap = (handler) => (request, response, next) =>
  Promise.resolve(handler(request, response)).catch(next);
const validId = (id) => /^[1-9]\d*$/.test(String(id));

router.use(requireUser);

router.get('/notifications', wrap(async (request, response) => {
  const [rows] = await pool.execute(
    'SELECT id, reservation_id AS reservationId, title, message, read_at AS readAt, created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50',
    [request.user.id],
  );
  response.json(rows.map((row) => ({
    ...row,
    id: String(row.id),
    reservationId: row.reservationId ? String(row.reservationId) : null,
  })));
}));

router.patch('/notifications/:id/read', wrap(async (request, response) => {
  if (!validId(request.params.id)) {
    return response.status(400).json({ error: 'Notificación inválida.' });
  }
  const [result] = await pool.execute(
    'UPDATE notifications SET read_at=COALESCE(read_at, NOW()) WHERE id=? AND user_id=?',
    [request.params.id, request.user.id],
  );
  if (!result.affectedRows) {
    return response.status(404).json({ error: 'Notificación no encontrada.' });
  }
  return response.sendStatus(204);
}));

module.exports = router;
