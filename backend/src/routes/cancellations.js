const { Router } = require('express');
const pool = require('../database/pool');
const { requireUser, requireRoles } = require('../middleware/auth');
const { currentBusinessDateTime, isPastBusinessSchedule } = require('../config/business-time');
const { recordMenuRelease } = require('../services/menu-history');
const { notifyUser } = require('../services/notifications');

const router = Router();
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);
const validId = (value) => /^[1-9]\d*$/.test(String(value));
const fail = (status, message) => Object.assign(new Error(message), { status });
const staff = requireRoles('empleado', 'administrador', 'superadmin');

router.use(requireUser);

router.get('/cancellation-requests', wrap(async (request, response) => {
  const client = request.user.role === 'cliente';
  const employee = request.user.role === 'empleado';
  const [rows] = await pool.query(`
    SELECT c.id, c.reservation_id AS reservationId, c.status, c.requested_at AS requestedAt,
      c.days_notice AS daysNotice, c.decoration_count AS decorationCount,
      c.penalty_amount AS penaltyAmount, c.penalty_reason AS penaltyReason,
      r.customer_name AS customerName, r.reservation_date AS reservationDate,
      r.reservation_time AS reservationTime, s.name AS spaceName
    FROM cancellation_requests c
    JOIN reservations r ON r.id=c.reservation_id
    JOIN spaces s ON s.id=r.space_id
    ${client ? 'WHERE r.customer_user_id=?' : employee ? 'WHERE EXISTS (SELECT 1 FROM tasks t WHERE t.reservation_id=r.id AND t.assigned_user_id=?)' : ''}
    ORDER BY c.id DESC
  `, client || employee ? [request.user.id] : []);
  response.json(rows.map((row) => ({
    ...row,
    id: String(row.id),
    reservationId: String(row.reservationId),
    reservationTime: row.reservationTime.slice(0, 5),
    penaltyAmount: row.penaltyAmount === null ? null : Number(row.penaltyAmount),
  })));
}));

router.post('/reservations/:id/cancellation-request', wrap(async (request, response) => {
  if (!['cliente', 'superadmin'].includes(request.user.role)) {
    throw fail(403, 'No tienes permiso para solicitar esta cancelación.');
  }
  if (!validId(request.params.id)) throw fail(400, 'Identificador inválido.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT customer_user_id, status, reservation_date, reservation_time FROM reservations WHERE id=? FOR UPDATE',
      [request.params.id],
    );
    const reservation = rows[0];
    if (!reservation || (request.user.role === 'cliente' &&
        String(reservation.customer_user_id) !== request.user.id)) {
      throw fail(404, 'Reserva no encontrada.');
    }
    if (!['Pendiente', 'Confirmada'].includes(reservation.status) ||
        isPastBusinessSchedule(reservation.reservation_date, reservation.reservation_time)) {
      throw fail(409, 'Esta reserva ya no admite una solicitud de cancelación.');
    }
    const today = currentBusinessDateTime().date;
    const daysNotice = Math.max(0, Math.floor(
      (Date.parse(`${reservation.reservation_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
    ));
    const [decorations] = await connection.execute(
      'SELECT COUNT(*) AS total FROM reservation_decorations WHERE reservation_id=?',
      [request.params.id],
    );
    const [result] = await connection.execute(
      'INSERT INTO cancellation_requests (reservation_id, requested_by, days_notice, decoration_count) VALUES (?, ?, ?, ?)',
      [request.params.id, request.user.id, daysNotice, decorations[0].total],
    );
    await connection.commit();
    response.status(201).json({ id: String(result.insertId), status: 'Pendiente' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'Ya existe una solicitud para esta reserva.');
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/cancellation-requests/:id/approve', staff, wrap(async (request, response) => {
  if (!validId(request.params.id)) throw fail(400, 'Identificador inválido.');
  const rawAmount = request.body?.penaltyAmount;
  const amount = Number(rawAmount);
  const reason = String(request.body?.penaltyReason || '').trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(rawAmount)) ||
      !Number.isFinite(amount) || !reason || reason.length > 500) {
    throw fail(400, 'Indica un importe válido y el motivo de la penalización; usa 0 si no aplica.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT reservation_id, status FROM cancellation_requests WHERE id=? FOR UPDATE',
      [request.params.id],
    );
    if (!rows.length) throw fail(404, 'Solicitud no encontrada.');
    if (request.user.role === 'empleado') {
      const [assigned] = await connection.execute(
        'SELECT 1 FROM tasks WHERE reservation_id=? AND assigned_user_id=? LIMIT 1',
        [rows[0].reservation_id, request.user.id],
      );
      if (!assigned.length) throw fail(404, 'Solicitud no encontrada.');
    }
    if (rows[0].status !== 'Pendiente') throw fail(409, 'La solicitud ya fue aprobada.');
    const [reservations] = await connection.execute(
      'SELECT status FROM reservations WHERE id=? FOR UPDATE',
      [rows[0].reservation_id],
    );
    if (!['Pendiente', 'Confirmada'].includes(reservations[0]?.status)) {
      throw fail(409, 'La reserva ya no está activa.');
    }
    await connection.execute("UPDATE reservations SET status='Cancelada' WHERE id=?", [rows[0].reservation_id]);
    await connection.execute("UPDATE reservation_change_requests SET status='Rechazada', reviewed_by=?, reviewed_at=NOW() WHERE reservation_id=? AND status='Pendiente'",
      [request.user.id, rows[0].reservation_id]);
    const [owner] = await connection.execute('SELECT customer_user_id FROM reservations WHERE id=?', [rows[0].reservation_id]);
    await notifyUser(connection, owner[0]?.customer_user_id, rows[0].reservation_id, 'Cancelación aprobada', 'Tu reserva fue cancelada. Consulta el detalle para ver el estado actualizado.');
    await recordMenuRelease(connection, rows[0].reservation_id, request.user.id);
    await connection.execute(`
      UPDATE cancellation_requests SET status='Aprobada', reviewed_by=?, reviewed_at=NOW(),
        penalty_amount=?, penalty_reason=? WHERE id=?
    `, [request.user.id, amount, reason, request.params.id]);
    await connection.commit();
    response.json({ id: request.params.id, status: 'Aprobada', penaltyAmount: amount });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

module.exports = router;
