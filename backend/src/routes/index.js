const { Router } = require('express');
const pool = require('../database/pool');
const authRoutes = require('./auth');
const userRoutes = require('./users');
const catalogRoutes = require('./catalog');
const cancellationRoutes = require('./cancellations');
const { selectOwner, syncAutomaticTasks } = require('../services/assignments');
const { existingSelection, validateSelection, replaceSelection } = require('../services/menu-selection');
const { recordMenuChanges, recordMenuRelease, getMenuHistory } = require('../services/menu-history');
const { requireUser, requireRoles } = require('../middleware/auth');
const { notifyUser } = require('../services/notifications');
const { isWithinReservationHours } = require('../config/reservation-hours');
const { reservationResponse } = require('../services/reservation-response');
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
router.use(cancellationRoutes);
router.use(requireUser);
router.use(require('./notifications'));

async function markExpiredReservations() {
  const { date, time } = currentBusinessDateTime();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [expired] = await connection.execute(`
    SELECT r.id, r.customer_user_id
    FROM reservations r JOIN spaces s ON s.id = r.space_id
    WHERE r.status='Pendiente'
      AND NOT EXISTS (
        SELECT 1 FROM cancellation_requests c
        WHERE c.reservation_id=r.id AND c.status='Pendiente'
      )
      AND (
        (s.type='Mesa' AND DATE_ADD(
          TIMESTAMP(r.reservation_date, r.reservation_time),
          INTERVAL ${MESA_DURATION_HOURS} HOUR
        ) <= TIMESTAMP(?, ?))
        OR (s.type='Salón de eventos' AND
          TIMESTAMP(r.reservation_date, r.reservation_time) < TIMESTAMP(?, ?))
      ) FOR UPDATE
  `, [date, time, date, time]);
    for (const row of expired) {
      await connection.execute("UPDATE reservations SET status='No asistió' WHERE id=?", [row.id]);
      await connection.execute("UPDATE reservation_change_requests SET status='Rechazada', reviewed_at=NOW() WHERE reservation_id=? AND status='Pendiente'", [row.id]);
      await recordMenuRelease(connection, row.id, null);
      await notifyUser(connection, row.customer_user_id, row.id, 'Estado de tu reserva',
        'Tu reserva figura como no asistida. Consulta el detalle para ver su estado.');
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function findReservations(user, id) {
  const filters = [];
  const values = [];
  if (user.role === 'cliente') {
    filters.push('r.customer_user_id=?');
    values.push(user.id);
  }
  if (user.role === 'empleado') {
    filters.push('EXISTS (SELECT 1 FROM tasks own WHERE own.reservation_id=r.id AND own.assigned_user_id=?)');
    values.push(user.id);
  }
  if (id) {
    filters.push('r.id=?');
    values.push(id);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await pool.query(`SELECT r.id, r.customer_name AS name, r.customer_phone AS phone,
    r.reservation_date AS date, r.reservation_time AS time, r.guests, r.status, r.notes,
    owner.name AS ownerName,
    s.name AS resource, s.type, GROUP_CONCAT(d.name ORDER BY d.id SEPARATOR '|') AS decorations
    FROM reservations r JOIN spaces s ON s.id=r.space_id
    LEFT JOIN users owner ON owner.id=r.owner_user_id
    LEFT JOIN reservation_decorations rd ON rd.reservation_id=r.id
    LEFT JOIN decorations d ON d.id=rd.decoration_id
    ${where}
    GROUP BY r.id, s.id ORDER BY r.reservation_date DESC, r.reservation_time DESC, r.id DESC`, values);

  const today = currentBusinessDateTime().date;

  const ids = rows.map((row) => row.id);
  const [menuRows] = ids.length ? await pool.query(`SELECT rmi.reservation_id AS reservationId,
    rmi.menu_item_id AS itemId, rmi.quantity, rmi.name_snapshot AS name,
    rmi.unit_price_snapshot AS price, r.status AS reservationStatus,
    m.available AS currentAvailable,
    COALESCE(d.daily_limit, m.daily_limit) AS currentLimit
    FROM reservation_menu_items rmi
    JOIN reservations r ON r.id=rmi.reservation_id
    JOIN menu_items m ON m.id=rmi.menu_item_id
    LEFT JOIN menu_daily_limits d ON d.menu_item_id=m.id AND d.service_date=r.reservation_date
    WHERE rmi.reservation_id IN (?) ORDER BY rmi.menu_item_id`, [ids]) : [[]];
  const menuByReservation = new Map();
  for (const item of menuRows) {
    const key = String(item.reservationId);
    if (!menuByReservation.has(key)) menuByReservation.set(key, []);
    menuByReservation.get(key).push({ itemId: String(item.itemId), quantity: Number(item.quantity),
      name: item.name, price: item.price === null ? null : Number(item.price),
      reviewReason: !['Pendiente', 'Confirmada'].includes(item.reservationStatus) ? null :
        !item.currentAvailable ? 'Producto desactivado' :
          item.currentLimit === null ? 'Sin cupo configurado' : null });
  }

  return rows.map((row) => {
    const date = String(row.date).slice(0, 10);
    const reservation = {
      ...row,
      id: String(row.id),
      date,
      time: row.time.slice(0, 5),
      decorations: row.decorations ? row.decorations.split('|') : [],
      menuItems: menuByReservation.get(String(row.id)) || [],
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
    !reservationTimePattern.test(time) ||
    !isWithinReservationHours(time, 'Mesa')
  ) {
    throw fail(400, 'Las mesas se reservan entre las 10:00 y las 18:00.');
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
        String(rows[0].customer_user_id) !== req.user.id) ||
      req.user.role === 'empleado'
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
  reservation.menuHistory = await getMenuHistory(pool, req.params.id, req.user.role);

  if (req.user.role !== 'cliente') {
    const [tasks] = await pool.execute(
      `SELECT id, title, responsible, status, task_kind AS taskKind,
        assigned_user_id AS assignedUserId, completion_requested_at AS completionRequestedAt
       FROM tasks WHERE reservation_id=?
       ${req.user.role === 'empleado' ? 'AND assigned_user_id=?' : ''} ORDER BY id DESC`,
      req.user.role === 'empleado' ? [req.params.id, req.user.id] : [req.params.id],
    );
    reservation.tasks = tasks.map((task) => ({
      ...task,
      id: String(task.id),
      assignedUserId: task.assignedUserId ? String(task.assignedUserId) : null,
      completionRequested: Boolean(task.completionRequestedAt),
      completionRequestedAt: undefined,
    }));
  }

  res.json(reservation);
}));

router.use('/tasks', requireRoles('empleado', 'administrador', 'superadmin'));
router.get('/tasks', wrap(async (req, res) => {
  const [rows] = await pool.query(`
    SELECT t.id, t.reservation_id AS reservationId, t.title, t.responsible,
      t.status, t.assigned_user_id AS assignedUserId, t.task_kind AS taskKind,
      r.status AS reservationStatus, t.completion_requested_at AS completionRequestedAt
    FROM tasks t JOIN reservations r ON r.id=t.reservation_id
    ${req.user.role === 'empleado' ? 'WHERE t.assigned_user_id=?' : ''}
    ORDER BY t.id DESC
  `, req.user.role === 'empleado' ? [req.user.id] : []);
  res.json(rows.map((row) => ({ ...row, id: String(row.id), reservationId: String(row.reservationId), assignedUserId: row.assignedUserId ? String(row.assignedUserId) : null, completionRequested: Boolean(row.completionRequestedAt) })));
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
  if (!name || name.length > 120) throw fail(400, 'Indica un nombre de hasta 120 caracteres.');
  if (!phone || phone.length > 30) throw fail(400, 'Indica un teléfono de hasta 30 caracteres.');
  if (notes.length > 1000) throw fail(400, 'Las notas no pueden superar 1000 caracteres.');
  if (!isValidDate(input.date) || !reservationTimePattern.test(input.time || '')) {
    throw fail(400, 'Indica una fecha y hora válidas.');
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 65535) {
    throw fail(400, 'El número de personas debe ser un entero positivo.');
  }
  if (!reservationStatuses.has(input.status)) throw fail(400, 'Selecciona un estado válido.');
  if (!Array.isArray(decorations) || !decorations.every((item) => typeof item === 'string')) {
    throw fail(400, 'Selecciona decoraciones válidas.');
  }
}

async function loadAndValidateSpace(connection, resource, type, guests, decorations) {
  if (typeof resource !== 'string' || !resource.trim() ||
      !['Mesa', 'Salón de eventos'].includes(type)) {
    throw fail(400, 'Selecciona un espacio válido.');
  }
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

function validateReservationStatus(existing, nextStatus, role) {
  if (!existing) {
    if (!['Pendiente', 'Confirmada'].includes(nextStatus)) {
      throw fail(400, 'Una reserva nueva debe quedar Pendiente o Confirmada.');
    }
    return;
  }

  if (['Cancelada', 'Completada', 'No asistió'].includes(existing.status)) {
    throw fail(409, 'Esta reserva ya tiene un estado final y no puede cambiarse.');
  }

  if (nextStatus === 'Cancelada') {
    throw fail(
      409,
      'La reserva solo puede cancelarse al aprobar una solicitud de cancelación.',
    );
  }

  if (nextStatus === 'No asistió') {
    if (!['administrador', 'superadmin'].includes(role)) {
      throw fail(403, 'Solo administración puede registrar la inasistencia.');
    }

    if (!isPastBusinessSchedule(existing.reservation_date, existing.reservation_time)) {
      throw fail(409, 'Registra la inasistencia después del inicio de la reserva.');
    }
  }

  if (nextStatus === 'Completada' && existing.status !== 'Confirmada') {
    throw fail(409, 'Confirma la reserva antes de completarla.');
  }
}

function hasScheduleChanged(previousSchedule, input, spaceId) {
  return !previousSchedule ||
    previousSchedule.date !== input.date ||
    previousSchedule.time !== input.time ||
    String(previousSchedule.spaceId) !== String(spaceId);
}

function validateReservationSchedule(input, scheduleChanged) {
  if (scheduleChanged && !isWithinReservationHours(input.time, input.type)) {
    throw fail(400, input.type === 'Mesa'
      ? 'Las mesas se reservan entre las 10:00 y las 18:00 para terminar antes del cierre.'
      : 'El salón se reserva entre las 10:00 y las 21:00.');
  }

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
        (space_id, customer_name, customer_phone, reservation_date, reservation_time, guests, status, notes, customer_user_id, owner_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...fields, req.user.role === 'cliente' ? req.user.id : null, data.ownerUserId],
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

    validateReservationStatus(existing, payload.status, req.user.role);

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
    const priorMenu = await existingSelection(connection, existing?.id);
    if (
      existing &&
      ['administrador', 'superadmin'].includes(req.user.role) &&
      priorMenu.length > 0 &&
      payload.menuItems !== undefined
    ) {
      const submittedMenu = payload.menuItems;

      const sameSelection =
        Array.isArray(submittedMenu) &&
        submittedMenu.every((row) => row && typeof row === 'object') &&
        new Set(submittedMenu.map((row) => String(row.itemId))).size === submittedMenu.length &&
        submittedMenu.length === priorMenu.length &&
        priorMenu.every((prior) =>
          submittedMenu.some((row) =>
            String(row.itemId) === String(prior.itemId) &&
            Number(row.quantity) === Number(prior.quantity)
          )
        );

      if (!sameSelection) {
        throw fail(403, 'El personal no puede modificar los productos elegidos por el cliente.');
      }
    }
    const requestedMenu = payload.menuItems === undefined ? priorMenu : payload.menuItems;
    const activeMenu = !['Cancelada', 'No asistió'].includes(payload.status);
    const selectedMenu = activeMenu
      ? await validateSelection(connection, requestedMenu, payload.date, existing?.id,
        priorMenu, previousSchedule?.date)
      : null;
    const plateCount = selectedMenu?.reduce((total, item) =>
      total + (item.category === 'Platos' ? item.quantity : 0), 0) || 0;
    const drinkCount = selectedMenu?.reduce((total, item) =>
      total + (['Bebidas', 'Cócteles'].includes(item.category) ? item.quantity : 0), 0) || 0;
    if ((plateCount > data.guests + 2 || drinkCount > data.guests + 2) && !data.notes.trim()) {
      throw fail(400, 'Cuéntanos en las notas si este pedido es para compartir, para llevar o para alguien más.');
    }
    if (!editing) {
      data.ownerUserId = await selectOwner(connection);
      if (!data.ownerUserId) throw fail(503, 'No hay un administrador activo para recibir la reserva.');
    }
    const id = await saveReservationRecord(
      req,
      connection,
      editing,
      existing,
      payload,
      data,
    );
    if (existing && existing.status !== payload.status && existing.customer_user_id) {
      await notifyUser(connection, existing.customer_user_id, id, 'Estado de tu reserva', `Tu reserva ahora está ${payload.status.toLowerCase()}.`);
    }
    if (selectedMenu) {
      await recordMenuChanges(connection, id, priorMenu, selectedMenu,
        previousSchedule?.date, payload.date, req.user.id);
      await replaceSelection(connection, id, selectedMenu);
    } else if (existing && !['Cancelada', 'No asistió'].includes(existing.status)) {
      await recordMenuRelease(connection, id, req.user.id);
    }

    if (['Confirmada', 'Completada'].includes(payload.status)) {
      await syncAutomaticTasks(connection, id, payload.type, data.guests, data.decorationIds.length);
    }
    if (payload.status === 'Completada') {
      const [unfinished] = await connection.execute(
        `SELECT COUNT(*) AS total FROM tasks WHERE reservation_id=?
         AND (status<>'Completada' OR (task_kind IS NOT NULL AND assigned_user_id IS NULL))`,
        [id],
      );
      if (unfinished[0].total) throw fail(409, 'El administrador debe confirmar todas las tareas antes de completar la reserva.');
    }

   const responseBody = reservationResponse(
    id,
    payload,
    data,
    selectedMenu,
    priorMenu,
  );

  await connection.commit();

  res
    .status(editing ? 200 : 201)
    .location(`/api/reservations/${id}`)
    .json(responseBody);

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}


router.post('/reservations', requireRoles('cliente', 'superadmin'), wrap((req, res) => writeReservation(req, res, false)));
router.put('/reservations/:id', requireRoles('superadmin'), wrap((req, res) => writeReservation(req, res, true)));
router.get('/reservation-change-requests', requireRoles('cliente', 'administrador', 'superadmin'), wrap(async (req, res) => {
  const client = req.user.role === 'cliente';
  const [rows] = await pool.query(`SELECT c.id, c.reservation_id AS reservationId, c.status,
    c.requested_at AS requestedAt, c.proposed_data AS proposedData,
    r.customer_name AS customerName, r.reservation_date AS currentDate, r.reservation_time AS currentTime
    FROM reservation_change_requests c JOIN reservations r ON r.id=c.reservation_id
    ${client ? 'WHERE c.requested_by=?' : ''} ORDER BY c.id DESC`, client ? [req.user.id] : []);
  res.json(rows.map((row) => ({ ...row, id: String(row.id), reservationId: String(row.reservationId),
    currentDate: String(row.currentDate).slice(0, 10), currentTime: String(row.currentTime).slice(0, 5),
    proposedData: typeof row.proposedData === 'string' ? JSON.parse(row.proposedData) : row.proposedData })));
}));
router.post('/reservations/:id/change-requests', requireRoles('cliente'), wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const existing = await loadReservationForEdit(req, connection);
    const proposed = {
      name: req.user.name, phone: req.user.phone, type: req.body?.type,
      resource: req.body?.resource, date: req.body?.date, time: req.body?.time,
      guests: req.body?.guests, decorations: req.body?.decorations,
      notes: req.body?.notes, menuItems: req.body?.menuItems,
      status: existing.status,
    };
    const previousSchedule = { date: String(existing.reservation_date).slice(0, 10),
      time: String(existing.reservation_time).slice(0, 5), spaceId: String(existing.space_id), status: existing.status };
    const data = await reservationInput(proposed, connection, previousSchedule, existing.id);
    const priorMenu = await existingSelection(connection, existing.id);
    const selectedMenu = await validateSelection(connection, proposed.menuItems || [], proposed.date,
      existing.id, priorMenu, previousSchedule.date);
    proposed.menuItems = selectedMenu.map((item) => ({ itemId: item.itemId, quantity: item.quantity, name: item.name }));
    const plateCount = selectedMenu.reduce((total, item) => total + (item.category === 'Platos' ? item.quantity : 0), 0);
    const drinkCount = selectedMenu.reduce((total, item) => total + (['Bebidas', 'Cócteles'].includes(item.category) ? item.quantity : 0), 0);
    if ((plateCount > data.guests + 2 || drinkCount > data.guests + 2) && !data.notes) {
      throw fail(400, 'Cuéntanos en las notas si este pedido es para compartir, para llevar o para alguien más.');
    }
    const [result] = await connection.execute(
      'INSERT INTO reservation_change_requests (reservation_id, requested_by, proposed_data) VALUES (?, ?, ?)',
      [existing.id, req.user.id, JSON.stringify(proposed)],
    );
    const [owners] = await connection.execute('SELECT owner_user_id FROM reservations WHERE id=?', [existing.id]);
    await notifyUser(connection, owners[0]?.owner_user_id, existing.id, 'Cambio de reserva pendiente',
      `${req.user.name} solicitó modificar su reserva. Revísala en Tareas.`);
    await connection.commit();
    res.status(201).json({ id: String(result.insertId), status: 'Pendiente' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'Ya hay una solicitud de cambio pendiente para esta reserva.');
    throw error;
  } finally {
    connection.release();
  }
}));
router.post('/reservation-change-requests/:id/review', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id) || typeof req.body?.approved !== 'boolean') throw fail(400, 'Revisión inválida.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [requests] = await connection.execute('SELECT * FROM reservation_change_requests WHERE id=? FOR UPDATE', [req.params.id]);
    const change = requests[0];
    if (!change) throw fail(404, 'Solicitud no encontrada.');
    if (change.status !== 'Pendiente') throw fail(409, 'Esta solicitud ya fue revisada.');
    const [rows] = await connection.execute('SELECT id, customer_user_id, space_id, status, reservation_date, reservation_time FROM reservations WHERE id=? FOR UPDATE', [change.reservation_id]);
    const existing = rows[0];
    if (!existing || !['Pendiente', 'Confirmada'].includes(existing.status)) throw fail(409, 'La reserva ya no admite cambios.');
    if (req.body.approved) {
      const proposed = typeof change.proposed_data === 'string' ? JSON.parse(change.proposed_data) : change.proposed_data;
      proposed.status = existing.status;
      const previousSchedule = { date: String(existing.reservation_date).slice(0, 10),
        time: String(existing.reservation_time).slice(0, 5), spaceId: String(existing.space_id), status: existing.status };
      const data = await reservationInput(proposed, connection, previousSchedule, existing.id);
      const priorMenu = await existingSelection(connection, existing.id);
      const selectedMenu = await validateSelection(connection, proposed.menuItems || [], proposed.date,
        existing.id, priorMenu, previousSchedule.date);
      const id = await saveReservationRecord(req, connection, true, existing, proposed, data);
      await recordMenuChanges(connection, id, priorMenu, selectedMenu, previousSchedule.date, proposed.date, change.requested_by);
      await replaceSelection(connection, id, selectedMenu);
      if (existing.status === 'Confirmada') await syncAutomaticTasks(connection, id, proposed.type, data.guests, data.decorationIds.length);
    }
    const status = req.body.approved ? 'Aprobada' : 'Rechazada';
    await connection.execute('UPDATE reservation_change_requests SET status=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?',
      [status, req.user.id, change.id]);
    await notifyUser(connection, existing.customer_user_id, existing.id,
      req.body.approved ? 'Cambio de reserva aprobado' : 'Cambio de reserva no aprobado',
      req.body.approved ? 'Actualizamos tu reserva con los cambios que solicitaste.' : 'Tu reserva mantiene los datos anteriores. Puedes consultar el detalle y contactar al gastrobar.');
    await connection.commit();
    res.json({ id: String(change.id), status });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));
router.patch('/reservations/:id/status', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const nextStatus = req.body?.status;
  if (!['Confirmada', 'Completada', 'No asistió'].includes(nextStatus)) throw fail(400, 'Selecciona un estado válido.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(`SELECT r.id, r.status, r.reservation_date, r.reservation_time,
      r.customer_user_id, r.guests, s.type FROM reservations r JOIN spaces s ON s.id=r.space_id
      WHERE r.id=? FOR UPDATE`, [req.params.id]);
    const existing = rows[0];
    if (!existing) throw fail(404, 'Reserva no encontrada.');
    validateReservationStatus(existing, nextStatus, req.user.role);
    if ((nextStatus === 'Confirmada' && existing.status !== 'Pendiente') ||
        (nextStatus === 'No asistió' && !['Pendiente', 'Confirmada'].includes(existing.status))) {
      throw fail(409, 'Este cambio de estado no corresponde al estado actual de la reserva.');
    }
    if (nextStatus === 'Completada') {
      const [unfinished] = await connection.execute(`SELECT COUNT(*) AS total FROM tasks WHERE reservation_id=?
        AND (status<>'Completada' OR (task_kind IS NOT NULL AND assigned_user_id IS NULL))`, [existing.id]);
      if (unfinished[0].total) throw fail(409, 'Confirma todas las tareas antes de completar la reserva.');
    }
    await connection.execute('UPDATE reservations SET status=? WHERE id=?', [nextStatus, existing.id]);
    if (['Completada', 'No asistió'].includes(nextStatus)) {
      await connection.execute("UPDATE reservation_change_requests SET status='Rechazada', reviewed_by=?, reviewed_at=NOW() WHERE reservation_id=? AND status='Pendiente'",
        [req.user.id, existing.id]);
    }
    if (nextStatus === 'Confirmada') {
      const [decorations] = await connection.execute('SELECT COUNT(*) AS total FROM reservation_decorations WHERE reservation_id=?', [existing.id]);
      await syncAutomaticTasks(connection, existing.id, existing.type, existing.guests, decorations[0].total);
    }
    if (nextStatus === 'No asistió') await recordMenuRelease(connection, existing.id, req.user.id);
    await notifyUser(connection, existing.customer_user_id, existing.id, 'Estado de tu reserva', `Tu reserva ahora está ${nextStatus.toLowerCase()}.`);
    await connection.commit();
    res.json({ id: String(existing.id), status: nextStatus });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));
router.delete(
  '/reservations/:id',
  requireRoles('administrador', 'superadmin'),
  wrap(async (req) => {
    if (!validId(req.params.id)) {
      throw fail(400, 'Identificador inválido.');
    }

    throw fail(
      409,
      'La reserva debe cancelarse mediante una solicitud y su aprobación.',
    );
  }),
);

async function taskInput(value, currentReservationId = null) {
  const input = value || {};
  const title = String(input.title || '').trim();
  const status = input.status || 'Pendiente';

  if (
    !validId(input.reservationId) ||
    !title ||
    title.length > 180 ||
    !validId(input.assignedUserId) ||
    !taskStatuses.includes(status)
  ) {
    throw fail(400, 'Indica una reserva, una tarea y un empleado responsable.');
  }

  const [employees] = await pool.execute(
    "SELECT id, name FROM users WHERE id=? AND role='empleado' AND active=1",
    [input.assignedUserId],
  );
  if (!employees.length) throw fail(400, 'Selecciona un empleado activo.');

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

  return { title, responsible: employees[0].name, assignedUserId: employees[0].id, status };
}

router.post('/tasks', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  const data = await taskInput(req.body);
  const [result] = await pool.execute('INSERT INTO tasks (reservation_id, title, responsible, assigned_user_id, status) VALUES (?, ?, ?, ?, ?)',
    [req.body.reservationId, data.title, data.responsible, data.assignedUserId, data.status]);
  res.status(201).json({ id: String(result.insertId) });
}));
router.patch('/tasks/:id/request-completion', requireRoles('empleado'), wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [tasks] = await pool.execute(`
    SELECT t.assigned_user_id, t.status, t.completion_requested_at, r.status AS reservation_status
    FROM tasks t JOIN reservations r ON r.id=t.reservation_id WHERE t.id=?
  `, [req.params.id]);
  const task = tasks[0];
  if (!task || String(task.assigned_user_id) !== req.user.id) throw fail(404, 'Tarea no encontrada.');
  if (task.reservation_status !== 'Confirmada' || task.status === 'Completada' || task.completion_requested_at) {
    throw fail(409, 'Esta tarea no admite otra solicitud de finalización.');
  }
  const [result] = await pool.execute(`
    UPDATE tasks SET completion_requested_at=NOW(), completion_requested_by=?
    WHERE id=? AND assigned_user_id=? AND completion_requested_at IS NULL AND status<>'Completada'
  `, [req.user.id, req.params.id, req.user.id]);
  if (!result.affectedRows) throw fail(409, 'La finalización ya fue solicitada.');
  res.json({ id: req.params.id, completionRequested: true });
}));
router.patch('/tasks/:id/review-completion', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id) || typeof req.body?.approved !== 'boolean') {
    throw fail(400, 'Indica la tarea y si apruebas la finalización.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(`
      SELECT t.completion_requested_at, t.status, r.status AS reservation_status
      FROM tasks t JOIN reservations r ON r.id=t.reservation_id
      WHERE t.id=? FOR UPDATE
    `, [req.params.id]);
    if (!rows.length) throw fail(404, 'Tarea no encontrada.');
    if (!rows[0].completion_requested_at || rows[0].status === 'Completada' ||
        rows[0].reservation_status !== 'Confirmada') {
      throw fail(409, 'No hay una solicitud pendiente para esta tarea.');
    }
    if (req.body.approved) {
      await connection.execute(`
        UPDATE tasks SET status='Completada', completion_reviewed_at=NOW(), completion_reviewed_by=?
        WHERE id=?
      `, [req.user.id, req.params.id]);
    } else {
      await connection.execute(`
        UPDATE tasks SET status='En proceso', completion_requested_at=NULL,
          completion_requested_by=NULL, completion_reviewed_at=NOW(), completion_reviewed_by=?
        WHERE id=?
      `, [req.user.id, req.params.id]);
    }
    await connection.commit();
    res.json({ id: req.params.id, status: req.body.approved ? 'Completada' : 'En proceso' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));
router.put('/tasks/:id', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [existing] = await pool.execute('SELECT reservation_id, title, responsible, assigned_user_id, task_kind FROM tasks WHERE id=?', [req.params.id]);
  if (!existing.length) throw fail(404, 'Tarea no encontrada.');
  if (existing[0].task_kind) {
    throw fail(403, 'Las tareas automáticas se completan mediante solicitud y revisión.');
  }
  const data = await taskInput(req.body, existing[0].reservation_id);
  const [result] = await pool.execute('UPDATE tasks SET reservation_id=?, title=?, responsible=?, assigned_user_id=?, status=? WHERE id=?',
    [req.body.reservationId, data.title, data.responsible, data.assignedUserId, data.status, req.params.id]);
  if (!result.affectedRows) throw fail(404, 'Tarea no encontrada.');
  res.json({ id: req.params.id });
}));
router.patch('/tasks/:id/assignee', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id) || !validId(req.body?.userId)) throw fail(400, 'Selecciona una tarea y empleado válidos.');
  const [users] = await pool.execute(
    "SELECT id, name, area FROM users WHERE id=? AND role='empleado' AND active=1",
    [req.body.userId],
  );
  if (!users.length) throw fail(400, 'Selecciona un empleado activo.');
  const [tasks] = await pool.execute(`
    SELECT t.task_kind, t.status AS task_status, t.completion_requested_at,
      s.type, r.guests, r.status AS reservation_status,
      (SELECT COUNT(*) FROM reservation_decorations rd WHERE rd.reservation_id=r.id) AS decoration_count
    FROM tasks t JOIN reservations r ON r.id=t.reservation_id
    JOIN spaces s ON s.id=r.space_id WHERE t.id=?
  `, [req.params.id]);
  if (!tasks.length) throw fail(404, 'Tarea no encontrada.');
  if (!['Pendiente', 'Confirmada'].includes(tasks[0].reservation_status)) {
    throw fail(409, 'La reserva ya no está activa.');
  }
  if (tasks[0].task_status === 'Completada' || tasks[0].completion_requested_at) {
    throw fail(409, 'Revisa la solicitud pendiente antes de reasignar la tarea.');
  }
  const areas = {
    cocina: ['Cocina'],
    servicio: tasks[0].type === 'Mesa' && tasks[0].guests <= 4 && !tasks[0].decoration_count
      ? ['General', 'Servicio de mesa'] : ['Servicio de mesa'],
    decoracion: ['Decoración'],
    coordinacion: ['General'],
  };
  if (!tasks[0].task_kind || !areas[tasks[0].task_kind]?.includes(users[0].area)) {
    throw fail(400, 'El área del empleado no corresponde a esta tarea.');
  }
  await pool.execute(
    'UPDATE tasks SET assigned_user_id=?, responsible=?, assigned_at=NOW() WHERE id=?',
    [users[0].id, users[0].name, req.params.id],
  );
  res.json({ id: req.params.id, assignedUserId: String(users[0].id), responsible: users[0].name });
}));
router.delete('/tasks/:id', requireRoles('administrador', 'superadmin'), wrap(async (req, res) => {
  if (!validId(req.params.id)) throw fail(400, 'Identificador inválido.');
  const [tasks] = await pool.execute('SELECT task_kind FROM tasks WHERE id=?', [req.params.id]);
  if (tasks[0]?.task_kind) throw fail(403, 'Las tareas automáticas no se eliminan manualmente.');
  const [result] = await pool.execute('DELETE FROM tasks WHERE id=?', [req.params.id]);
  if (!result.affectedRows) throw fail(404, 'Tarea no encontrada.');
  res.sendStatus(204);
}));

module.exports = router;
