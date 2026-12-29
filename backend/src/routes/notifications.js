const { Router } = require('express');
const pool = require('../database/pool');
const { requireUser } = require('../middleware/auth');

const router = Router();
router.use(requireUser);

router.get('/notifications', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, reservation_id AS reservationId, title, message, read_at AS readAt, created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50',
      [req.user.id],
    );
    res.json(rows.map((row) => ({ ...row, id: String(row.id), reservationId: row.reservationId ? String(row.reservationId) : null })));
  } catch (error) { next(error); }
});

router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) return res.status(400).json({ error: 'Notificación inválida.' });
    const [result] = await pool.execute('UPDATE notifications SET read_at=COALESCE(read_at, NOW()) WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Notificación no encontrada.' });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

module.exports = router;
