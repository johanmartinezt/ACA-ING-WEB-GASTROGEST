const { Router } = require('express');
const pool = require('../database/pool');
const authRoutes = require('./auth');
const userRoutes = require('./users');
const catalogRoutes = require('./catalog');
const { requireUser, requireRoles } = require('../middleware/auth');
const {
  currentBusinessDateTime,
  isPastBusinessSchedule,
  clientEditWindow,
} = require('../config/business-time');

const router = Router();
const reservationStatuses = new Set([
  'Pendiente', 'Confirmada', 'Cancelada', 'Completada', 'No asistió',
]);

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  return year >= 1000 &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
};
const taskStatuses = ['Pendiente', 'En proceso', 'Completada'];
const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const validId = (id) => /^[1-9]\d*$/.test(String(id));
const MESA_DURATION_HOURS = 3;
const reservationTimePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'gastrogest-api' }));
router.use('/auth', authRoutes);
router.use('/catalog', catalogRoutes);
router.use('/users', userRoutes);
router.use(requireUser);

async function markExpiredReservations() {
  const { date, time } = currentBusinessDateTime();

  await pool.execute(`
    UPDATE reservations r
    JOIN spaces s ON s.id = r.space_id
    SET r.status='No asistió'
    WHERE r.status IN ('Pendiente', 'Confirmada')
      AND (
        (s.type='Mesa' AND DATE_ADD(
          TIMESTAMP(r.reservation_date, r.reservation_time),
          INTERVAL ${MESA_DURATION_HOURS} HOUR
        ) <= TIMESTAMP(?, ?))
        OR (s.type='Salón de eventos' AND
          TIMESTAMP(r.reservation_date, r.reservation_time) < TIMESTAMP(?, ?))
      )
  `, [date, time, date, time]);
}

async function findReservations(user, id) {
  const filters = [];
  const values = [];
  if (user.role === 'cliente') {
    filters.push('r.customer_user_id=?');
    values.push(user.id);
  }
  if (id) {
    filters.push('r.id=?');
    values.push(id);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await pool.query(`SELECT r.id, r.customer_name AS name, r.customer_phone AS phone,
    r.reservation_date AS date, r.reservation_time AS time, r.guests, r.status, r.notes,
    s.name AS resource, s.type, GROUP_CONCAT(d.name ORDER BY d.id SEPARATOR '|') AS decorations
    FROM reservations r JOIN spaces s ON s.id=r.space_id
    LEFT JOIN reservation_decorations rd ON rd.reservation_id=r.id
    LEFT JOIN decorations d ON d.id=rd.decoration_id
    ${where}
    GROUP BY r.id, s.id ORDER BY r.reservation_date DESC, r.reservation_time DESC, r.id DESC`, values);

  const today = currentBusinessDateTime().date;

  return rows.map((row) => {
    const date = String(row.date).slice(0, 10);
    const reservation = {
      ...row,
      id: String(row.id),
      date,
      time: row.time.slice(0, 5),
      decorations: row.decorations ? row.decorations.split('|') : [],
    };

    if (user.role !== 'cliente') return reservation;

    return {
      ...reservation,
      ...clientEditWindow(date, row.status, today),
    };
  });
}

async function isTableAvailable(
  executor,
  spaceId,
  date,
  time,
  excludeReservationId = null,
) {
  const excludeClause = excludeReservationId === null
    ? ''
    : 'AND r.id <> ?';

  const values = [spaceId, date, time, date, time];

  if (excludeReservationId !== null) {
    values.push(excludeReservationId);
  }

  const [rows] = await executor.execute(`
    SELECT r.id
    FROM reservations r
    WHERE r.space_id=?
      AND r.status NOT IN ('Cancelada', 'No asistió')
      AND TIMESTAMP(r.reservation_date, r.reservation_time)
        < DATE_ADD(TIMESTAMP(?, ?), INTERVAL ${MESA_DURATION_HOURS} HOUR)
      AND DATE_ADD(
        TIMESTAMP(r.reservation_date, r.reservation_time),
        INTERVAL ${MESA_DURATION_HOURS} HOUR
      ) > TIMESTAMP(?, ?)
      ${excludeClause}
    LIMIT 1
  `, values);

  return rows.length === 0;
}

async function findAvailableTables(executor, date, time, excludeReservationId = null) {
  const [spaces] = await executor.execute(`
    SELECT id, name, capacity,
      location_description AS locationDescription,
      allows_additional_decor AS allowsAdditionalDecor
    FROM spaces
    WHERE active=1 AND type='Mesa'
    ORDER BY id
  `);

  const available = [];

  for (const space of spaces) {
    const free = await isTableAvailable(
      executor,
      space.id,
      date,
      time,
      excludeReservationId,
    );

    if (free) {
      available.push({
        ...space,
        id: String(space.id),
        capacity: Number(space.capacity),
        allowsAdditionalDecor: Boolean(space.allowsAdditionalDecor),
      });
    }
  }

  return available;
}

router.get('/reservations', wrap(async (req, res) => {
  await markExpiredReservations();
  res.json(await findReservations(req.user));
}));

router.get('/reservations/availability', wrap(async (req, res) => {
  const { date, time, reservationId } = req.query;

  if (
    typeof date !== 'string' ||
    !isValidDate(date) ||
    typeof time !== 'string' ||
    !reservationTimePattern.test(time)
  ) {
    throw fail(400, 'Indica una fecha y hora válidas.');
  }

  let excludeReservationId = null;

  if (reservationId !== undefined) {
    if (typeof reservationId !== 'string' || !validId(reservationId)) {
      throw fail(400, 'Identificador de reserva inválido.');
    }

    const [rows] = await pool.execute(
      'SELECT id, customer_user_id FROM reservations WHERE id=?',
      [reservationId],
    );

    if (
      !rows.length ||
      (req.user.role === 'cliente' &&
        String(rows[0].customer_user_id) !== req.user.id)
    ) {
      throw fail(404, 'Reserva no encontrada.');
    }

    excludeReservationId = String(rows[0].id);
  }

  await markExpiredReservations();

  res.json(await findAvailableTables(
    pool,
    date,
    time,
    excludeReservationId,
  ));
}));

router.get('/reservations/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');

  await markExpiredReservations();

  const [reservation] = await findReservations(req.user, req.params.id);
  if (!reservation) throw fail(404, 'Reserva no encontrada.');

  if (req.user.role !== 'cliente') {
    const [tasks] = await pool.execute(
      'SELECT id, title, responsible, status FROM tasks WHERE reservation_id=? ORDER BY id DESC',
      [req.params.id],
    );
    reservation.tasks = tasks.map((task) => ({ ...task, id: String(task.id) }));
  }

  res.json(reservation);
}));

router.use('/tasks', requireRoles('empleado', 'administrador', 'superadmin'));
router.get('/tasks', wrap(async (_req, res) => {
  const [rows] = await pool.query('SELECT id, reservation_id AS reservationId, title, responsible, status FROM tasks ORDER BY id DESC');
  res.json(rows.map((row) => ({ ...row, id: String(row.id), reservationId: String(row.reservationId) })));
}));

function normalizeReservationInput(value) {
  const input = value || {};

  return {
    input,
    name: String(input.name || '').trim(),
    phone: String(input.phone || '').trim(),
    notes: String(input.notes || '').trim(),
    guests: Number(input.guests),
    decorations: input.decorations || [],
  };
}

function validateReservationFields(data) {
  const { input, name, phone, notes, guests, decorations } = data;

  const validations = [
    name.length > 0 && name.length <= 120,
    phone.length > 0 && phone.length <= 30,
    notes.length <= 1000,
    isValidDate(input.date) &&
      reservationTimePattern.test(input.time || ''),
    Number.isInteger(guests) && guests >= 1 && guests <= 65535,
    reservationStatuses.has(input.status),
    Array.isArray(decorations) &&
      decorations.every((item) => typeof item === 'string'),
  ];

  if (validations.includes(false)) {
    throw fail(400, 'Revisa los datos de la reserva.');
  }
}

async function loadAndValidateSpace(connection, resource, type, guests, decorations) {
  const [spaces] = await connection.execute(`
    SELECT id, type, capacity, allows_additional_decor
    FROM spaces
    WHERE name=? AND active=1
    FOR UPDATE
  `, [resource]);

  const space = spaces[0];

  if (!space || space.type !== type) {
    throw fail(400, 'Selecciona un espacio válido.');
  }

  if (space.type === 'Mesa' && guests > Number(space.capacity)) {
    throw fail(400, `${resource} admite máximo ${space.capacity} personas.`);
  }

  if (decorations.length && !space.allows_additional_decor) {
    throw fail(400, 'Este espacio no permite decoración adicional.');
  }

  return space;
}

function hasScheduleChanged(previousSchedule, input, spaceId) {
  return !previousSchedule ||
    previousSchedule.date !== input.date ||
    previousSchedule.time !== input.time ||
    String(previousSchedule.spaceId) !== String(spaceId);
}

function validateReservationSchedule(input, scheduleChanged) {
  const isPast = isPastBusinessSchedule(input.date, input.time);

  if (isPast && (
    scheduleChanged ||
    ['Pendiente', 'Confirmada'].includes(input.status)
  )) {
    throw fail(400, 'La fecha y hora deben ser futuras para crear o reprogramar una reserva.');
  }

  if (input.status === 'No asistió' && !isPast) {
    throw fail(400, 'El estado “No asistió” solo aplica después de la fecha y hora de la reserva.');
  }

  return isPast;
}

async function validateTableAvailability(
  connection,
  space,
  input,
  previousSchedule,
  scheduleChanged,
  currentReservationId,
) {
  if (space.type !== 'Mesa') return;

  const previousSlotWasReleased = previousSchedule &&
    ['Cancelada', 'No asistió'].includes(previousSchedule.status);
  const newSlotWillBeBlocked = !['Cancelada', 'No asistió'].includes(input.status);

  if (!scheduleChanged && !(previousSlotWasReleased && newSlotWillBeBlocked)) {
    return;
  }

  const available = await isTableAvailable(
    connection,
    space.id,
    input.date,
    input.time,
    currentReservationId,
  );

  if (!available) {
    throw fail(
      409,
      `${space.name} ya está ocupada durante parte de ese horario. Elige otra mesa u hora.`,
    );
  }
}

async function loadDecorationIds(connection, decorations) {
  const selected = [...new Set(decorations)];

  if (!selected.length) return [];

  const [rows] = await connection.query(
    'SELECT id, name FROM decorations WHERE active=1 AND name IN (?)',
    [selected],
  );

  if (rows.length !== selected.length) {
    throw fail(400, 'Selecciona decoraciones válidas.');
  }

  return rows.map((row) => row.id);
}

async function reservationInput(
  value,
  connection,
  previousSchedule,
  currentReservationId = null,
) {
  const data = normalizeReservationInput(value);
  validateReservationFields(data);

  const space = await loadAndValidateSpace(
    connection,
    data.input.resource,
    data.input.type,
    data.guests,
    data.decorations,
  );

  const scheduleChanged = hasScheduleChanged(
    previousSchedule,
    data.input,
    space.id,
  );

  validateReservationSchedule(data.input, scheduleChanged);

  await validateTableAvailability(
    connection,
    space,
    data.input,
    previousSchedule,
    scheduleChanged,
    currentReservationId,
  );

  const decorationIds = await loadDecorationIds(
    connection,
    data.decorations,
  );

  return {
    name: data.name,
    phone: data.phone,
    notes: data.notes,
    guests: data.guests,
    spaceId: space.id,
    decorationIds,
  };
}

async function loadReservationForEdit(req, connection) {
  const [rows] = await connection.execute(
    'SELECT id, customer_user_id, space_id, status, reservation_date, reservation_time FROM reservations WHERE id=? FOR UPDATE',
    [req.params.id],
  );

  const existing = rows[0];

  if (!existing || (
    req.user.role === 'cliente' &&
    String(existing.customer_user_id) !== req.user.id
  )) {
    throw fail(404, 'Reserva no encontrada.');
  }

  if (
    req.user.role === 'cliente' &&
    ['Cancelada', 'Completada', 'No asistió'].includes(existing.status)
  ) {
    throw fail(403, 'Esta reserva ya no se puede editar.');
  }

  if (req.user.role === 'cliente') {
    const reservationDate = String(existing.reservation_date).slice(0, 10);
    const { clientCanEdit, clientEditUntil } = clientEditWindow(
      reservationDate,
      existing.status,
    );

    if (!clientCanEdit) {
      throw fail(
        403,
        `El plazo para modificar esta reserva venció el ${clientEditUntil}.`,
      );
    }
  }

  return existing;
}

async function saveReservationRecord(req, connection, editing, existing, payload, data) {
  const fields = [
    data.spaceId,
    data.name,
    data.phone,
    payload.date,
    payload.time,
    data.guests,
    payload.status,
    data.notes,
  ];

  let id;

  if (editing) {
    id = existing.id;

    await connection.execute(
      `UPDATE reservations SET space_id=?, customer_name=?, customer_phone=?, reservation_date=?,
        reservation_time=?, guests=?, status=?, notes=? WHERE id=?`,
      [...fields, id],
    );

    await connection.execute(
      'DELETE FROM reservation_decorations WHERE reservation_id=?',
      [id],
    );
  } else {
    const [result] = await connection.execute(
      `INSERT INTO reservations
        (space_id, customer_name, customer_phone, reservation_date, reservation_time, guests, status, notes, customer_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...fields, req.user.role === 'cliente' ? req.user.id : null],
    );

    id = result.insertId;
  }

  for (const decorationId of data.decorationIds) {
    await connection.execute(
      'INSERT INTO reservation_decorations (reservation_id, decoration_id) VALUES (?, ?)',
      [id, decorationId],
    );
  }

  return id;
}

async function writeReservation(req, res, editing) {
  if (editing && !validId(req.params.id)) {
    throw fail(400, 'Identificador inválido.');
  }

  await markExpiredReservations();

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const existing = editing
      ? await loadReservationForEdit(req, connection)
      : null;

    const payload = req.user.role === 'cliente'
      ? {
          ...req.body,
          name: req.user.name,
          phone: req.user.phone,
          status: existing?.status || 'Pendiente',
        }
      : req.body || {};

    const previousSchedule = existing ? {
      date: String(existing.reservation_date).slice(0, 10),
      time: String(existing.reservation_time).slice(0, 5),
      spaceId: String(existing.space_id),
      status: existing.status,
    } : null;

    const data = await reservationInput(
      payload,
      connection,
      previousSchedule,
      existing ? String(existing.id) : null,
    );
    const id = await saveReservationRecord(
      req,
      connection,
      editing,
      existing,
      payload,
      data,
    );

    await connection.commit();
    res.status(editing ? 200 : 201).json({ id: String(id) });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}


router.post('/reservations', wrap((req, res) => writeReservation(req, res, false)));
router.put('/reservations/:id', wrap((req, res) => writeReservation(req, res, true)));
router.delete('/reservations/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  await markExpiredReservations();
  if (req.user.role === 'cliente') {
    const [rows] = await pool.execute('SELECT customer_user_id, status FROM reservations WHERE id=?', [req.params.id]);
    if (!rows.length || String(rows[0].customer_user_id) !== req.user.id) throw fail(404, 'Reserva no encontrada.');
    if (['Cancelada', 'Completada', 'No asistió'].includes(rows[0].status)) throw fail(403, 'Esta reserva ya no se puede cancelar.');
  }
  const clause = req.user.role === 'cliente' ? 'AND customer_user_id=?' : '';
  const values = req.user.role === 'cliente' ? [req.params.id, req.user.id] : [req.params.id];
  const [result] = await pool.execute(`UPDATE reservations SET status='Cancelada' WHERE id=? ${clause}`, values);
  if (!result.affectedRows) throw fail(404, 'Reserva no encontrada.');
  res.sendStatus(204);
}));

async function taskInput(value, currentReservationId = null) {
  const input = value || {};
  const title = String(input.title || '').trim();
  const responsible = String(input.responsible || '').trim();
  const status = input.status || 'Pendiente';

  if (
    !validId(input.reservationId) ||
    !title ||
    title.length > 180 ||
    !responsible ||
    responsible.length > 120 ||
    !taskStatuses.includes(status)
  ) {
    throw fail(400, 'Revisa los datos de la tarea. La persona responsable es obligatoria.');
  }

  const [reservations] = await pool.execute(
    'SELECT status FROM reservations WHERE id=?',
    [input.reservationId],
  );

  const inactiveStatuses = ['Cancelada', 'No asistió'];
  const isUnavailable = reservations.length &&
    inactiveStatuses.includes(reservations[0].status) &&
    String(input.reservationId) !== String(currentReservationId);

  if (!reservations.length || isUnavailable) {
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
