const { Router } = require('express');
const pool = require('../database/pool');

const router = Router();
const reservationStatuses = ['Pendiente', 'Confirmada', 'Cancelada', 'Completada'];
const taskStatuses = ['Pendiente', 'En proceso', 'Completada'];
const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const validId = (id) => /^[1-9]\d*$/.test(String(id));

router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'gastrogest-api' }));

router.get('/reservations', wrap(async (_req, res) => {
  const [rows] = await pool.query(`SELECT r.id, r.customer_name AS name, r.customer_phone AS phone,
    r.reservation_date AS date, r.reservation_time AS time, r.guests, r.status, r.notes,
    s.name AS resource, s.type, GROUP_CONCAT(d.name ORDER BY d.id SEPARATOR '|') AS decorations
    FROM reservations r JOIN spaces s ON s.id=r.space_id
    LEFT JOIN reservation_decorations rd ON rd.reservation_id=r.id
    LEFT JOIN decorations d ON d.id=rd.decoration_id
    GROUP BY r.id, s.id ORDER BY r.reservation_date DESC, r.reservation_time DESC, r.id DESC`);
  res.json(rows.map((row) => ({ ...row, id: String(row.id), time: row.time.slice(0, 5),
    decorations: row.decorations ? row.decorations.split('|') : [] })));
}));

router.get('/tasks', wrap(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, reservation_id AS reservationId, title, responsible, status FROM tasks ORDER BY id DESC');
  res.json(rows.map((row) => ({ ...row, id: String(row.id), reservationId: String(row.reservationId) })));
}));

async function reservationInput(value, connection) {
  const name = String(value.name || '').trim();
  const phone = String(value.phone || '').trim();
  const notes = String(value.notes || '').trim();
  const guests = Number(value.guests);
  const decorations = value.decorations || [];
  if (!name || name.length > 120 || !phone || phone.length > 30 || notes.length > 1000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time || '') ||
      !Number.isInteger(guests) || guests < 1 || guests > 65535 || !reservationStatuses.includes(value.status) ||
      !Array.isArray(decorations) || !decorations.every((item) => typeof item === 'string')) {
    throw fail(400, 'Revisa los datos de la reserva.');
  }
  const requested = new Date(`${value.date}T${value.time}:00`);
  if (Number.isNaN(requested.getTime()) || requested < new Date()) throw fail(400, 'La fecha y hora deben ser futuras.');
  const [spaces] = await connection.execute('SELECT id, type FROM spaces WHERE name=? AND active=1', [value.resource]);
  if (!spaces.length || spaces[0].type !== value.type) throw fail(400, 'Selecciona un espacio válido.');
  if (value.type !== 'Salón de eventos' && decorations.length) throw fail(400, 'Las decoraciones solo aplican al salón de eventos.');
  const selected = [...new Set(decorations)];
  let decorationIds = [];
  if (selected.length) {
    const [rows] = await connection.query('SELECT id, name FROM decorations WHERE active=1 AND name IN (?)', [selected]);
    if (rows.length !== selected.length) throw fail(400, 'Selecciona decoraciones válidas.');
    decorationIds = rows.map((row) => row.id);
  }
  return { name, phone, notes, guests, spaceId: spaces[0].id, decorationIds };
}

async function writeReservation(req, res, editing) {
  if (editing && !validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (editing) {
      const [existing] = await connection.execute('SELECT id FROM reservations WHERE id=? FOR UPDATE', [req.params.id]);
      if (!existing.length) throw fail(404, 'Reserva no encontrada.');
    }
    const data = await reservationInput(req.body, connection);
    const fields = [data.spaceId, data.name, data.phone, req.body.date, req.body.time, data.guests, req.body.status, data.notes];
    let id = req.params.id;
    if (editing) {
      await connection.execute(`UPDATE reservations SET space_id=?, customer_name=?, customer_phone=?, reservation_date=?,
        reservation_time=?, guests=?, status=?, notes=? WHERE id=?`, [...fields, id]);
      await connection.execute('DELETE FROM reservation_decorations WHERE reservation_id=?', [id]);
    } else {
      const [result] = await connection.execute(`INSERT INTO reservations
        (space_id, customer_name, customer_phone, reservation_date, reservation_time, guests, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, fields);
      id = result.insertId;
    }
    for (const decorationId of data.decorationIds) {
      await connection.execute('INSERT INTO reservation_decorations (reservation_id, decoration_id) VALUES (?, ?)', [id, decorationId]);
    }
    await connection.commit();
    res.status(editing ? 200 : 201).json({ id: String(id) });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

router.post('/reservations', wrap((req, res) => writeReservation(req, res, false)));
router.put('/reservations/:id', wrap((req, res) => writeReservation(req, res, true)));
router.delete('/reservations/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [result] = await pool.execute("UPDATE reservations SET status='Cancelada' WHERE id=?", [req.params.id]);
  if (!result.affectedRows) throw fail(404, 'Reserva no encontrada.');
  res.sendStatus(204);
}));

async function taskInput(value, currentReservationId) {
  const title = String(value.title || '').trim();
  const responsible = String(value.responsible || '').trim();
  const status = value.status || 'Pendiente';
  if (!validId(value.reservationId) || !title || title.length > 180 || !responsible || responsible.length > 120 || !taskStatuses.includes(status)) {
    throw fail(400, 'Revisa los datos de la tarea. La persona responsable es obligatoria.');
  }
  const [reservations] = await pool.execute('SELECT status FROM reservations WHERE id=?', [value.reservationId]);
  if (!reservations.length || (reservations[0].status === 'Cancelada' && String(value.reservationId) !== String(currentReservationId))) {
    throw fail(400, 'Selecciona una reserva activa.');
  }
  return { title, responsible, status };
}

router.post('/tasks', wrap(async (req, res) => {
  const data = await taskInput(req.body);
  const [result] = await pool.execute('INSERT INTO tasks (reservation_id, title, responsible, status) VALUES (?, ?, ?, ?)',
    [req.body.reservationId, data.title, data.responsible, data.status]);
  res.status(201).json({ id: String(result.insertId) });
}));
router.put('/tasks/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [existing] = await pool.execute('SELECT reservation_id FROM tasks WHERE id=?', [req.params.id]);
  if (!existing.length) throw fail(404, 'Tarea no encontrada.');
  const data = await taskInput(req.body, existing[0].reservation_id);
  const [result] = await pool.execute('UPDATE tasks SET reservation_id=?, title=?, responsible=?, status=? WHERE id=?',
    [req.body.reservationId, data.title, data.responsible, data.status, req.params.id]);
  if (!result.affectedRows) throw fail(404, 'Tarea no encontrada.');
  res.json({ id: req.params.id });
}));
router.delete('/tasks/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [result] = await pool.execute('DELETE FROM tasks WHERE id=?', [req.params.id]);
  if (!result.affectedRows) throw fail(404, 'Tarea no encontrada.');
  res.sendStatus(204);
}));

module.exports = router;
