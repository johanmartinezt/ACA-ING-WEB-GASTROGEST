require('dotenv').config();
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const pool = require('../src/database/pool');

function dateAfter(dateValue, days) {
  const date = new Date(`${dateValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function unusedFutureDate() {
  const today = require('../src/config/business-time').currentBusinessDateTime().date;
  for (let days = 30; days < 365; days += 1) {
    const date = dateAfter(today, days);
    const nextDate = dateAfter(date, 1);
    const [rows] = await pool.execute(
      'SELECT COUNT(*) AS total FROM reservations WHERE reservation_date IN (?, ?)',
      [date, nextDate],
    );
    if (rows[0].total === 0) return date;
  }
  throw new Error('No se encontró una fecha libre para el smoke test.');
}

async function main() {
  const server = app.listen(0, '127.0.0.1');
  const ids = [];
  const menuIds = [];
  const userIds = [];
  const catalogIds = [];
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const call = async (path, method = 'GET', body, cookie) => {
      const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body && JSON.stringify(body),
      });
      return {
        status: response.status,
        body: response.status === 204 ? null : await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0],
      };
    };
    const suffix = Date.now();
    const missingDocument = await call('/auth/register', 'POST', {
      name: 'Sin documento', email: `sin-documento-${suffix}@example.test`,
      phone: '0000002', password: 'PruebaSegura123',
    });
    if (missingDocument.status !== 400) throw new Error('El registro permitió omitir el documento.');
    const client = await call('/auth/register', 'POST', {
      name: 'Cliente de prueba', email: `cliente-${suffix}@example.test`,
      phone: '0000000', documentType: 'CC', documentNumber: String(suffix),
      address: 'Dirección de prueba', password: 'PruebaSegura123',
    });
    if (client.status !== 201) throw new Error(`Registro de cliente: ${JSON.stringify(client)}`);
    userIds.push(client.body.id);

    const other = await call('/auth/register', 'POST', {
      name: 'Otro cliente', email: `otro-${suffix}@example.test`,
      phone: '0000001', documentType: 'CE', documentNumber: String(suffix),
      password: 'PruebaSegura123',
    });
    if (other.status !== 201) throw new Error(`Segundo cliente: ${JSON.stringify(other)}`);
    userIds.push(other.body.id);
    const repeatedDocument = await call('/auth/register', 'POST', {
      name: 'Documento repetido', email: `repetido-${suffix}@example.test`,
      phone: '0000003', documentType: 'CC', documentNumber: String(suffix),
      password: 'PruebaSegura123',
    });
    if (repeatedDocument.status !== 409) throw new Error('Se aceptó un documento duplicado.');

    const hash = await bcrypt.hash('PruebaSegura123', 12);
    const [admin] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Administrador de prueba', ?, ?, 'superadmin')",
      [`admin-${suffix}@example.test`, hash],
    );
    userIds.push(String(admin.insertId));
    const adminLogin = await call('/auth/login', 'POST', {
      email: `admin-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    if (adminLogin.status !== 200) throw new Error('No se pudo iniciar sesión como superadministrador.');
    const [manager] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Administrador de catálogo', ?, ?, 'administrador')",
      [`manager-${suffix}@example.test`, hash],
    );
    userIds.push(String(manager.insertId));
    const managerLogin = await call('/auth/login', 'POST', {
      email: `manager-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    if (managerLogin.status !== 200) throw new Error('No se pudo iniciar sesión como administrador.');
    const approveClientChange = async (id, value) => {
      const requested = await call(`/reservations/${id}/change-requests`, 'POST', value, client.cookie);
      if (requested.status !== 201) return requested;
      const reviewed = await call(`/reservation-change-requests/${requested.body.id}/review`, 'POST',
        { approved: true }, managerLogin.cookie);
      if (reviewed.status !== 200) return reviewed;
      return call(`/reservations/${id}`, 'GET', null, client.cookie);
    };

    const staff = await call('/users', 'POST', {
      name: 'Empleado de prueba', email: `empleado-${suffix}@example.test`,
      password: 'PruebaSegura123', phone: '', role: 'empleado', area: 'General',
    }, adminLogin.cookie);
    if (staff.status !== 201) throw new Error('El superadministrador no pudo crear un empleado.');
    userIds.push(staff.body.id);
    const specialistIds = [];
    for (const [index, area] of ['Cocina', 'Cocina', 'Servicio de mesa'].entries()) {
      const specialist = await call('/users', 'POST', {
        name: `Empleado ${area} ${index}`, email: `especialista-${index}-${suffix}@example.test`,
        password: 'PruebaSegura123', phone: '', role: 'empleado', area,
      }, adminLogin.cookie);
      if (specialist.status !== 201) throw new Error(`No se pudo crear personal de ${area}.`);
      userIds.push(specialist.body.id);
      specialistIds.push(specialist.body.id);
    }
    const login = await call('/auth/login', 'POST', {
      email: `empleado-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    if (login.status !== 200) throw new Error(`Inicio del empleado: ${JSON.stringify(login)}`);
    const deniedEmployeeCatalog = await call('/catalog', 'POST', {
      category: 'Platos', name: 'Producto no permitido', available: true,
    }, login.cookie);
    if (deniedEmployeeCatalog.status !== 403) throw new Error('Un empleado pudo administrar el catálogo.');
    const users = await call('/users', 'GET', null, adminLogin.cookie);
    if (!users.body.some((item) => item.id === client.body.id)) throw new Error('El superadministrador no ve clientes.');

    const item = await call('/catalog', 'POST', {
      category: 'Platos', name: `Producto de prueba ${suffix}`,
      description: 'Solo para verificación', ingredients: 'Vegetales', flavorProfile: 'Suave',
      price: 10000, available: true, featured: true, dailyLimit: 5,
    }, managerLogin.cookie);
    if (item.status !== 201) throw new Error('No se pudo crear un producto.');
    catalogIds.push(item.body.id);
    const deniedCatalog = await call('/catalog', 'POST', {
      category: 'Platos', name: 'No permitido', description: '', available: true,
    }, client.cookie);
    if (deniedCatalog.status !== 403) throw new Error('Un cliente pudo editar el catálogo.');
    const changedItem = await call(`/catalog/${item.body.id}`, 'PUT', {
      ...item.body, available: false,
    }, adminLogin.cookie);
    if (changedItem.status !== 200) throw new Error('No se pudo actualizar el producto.');

    const testDate = await unusedFutureDate();
    const enabledItem = await call(`/catalog/${item.body.id}`, 'PUT', {
      ...item.body, available: true,
    }, managerLogin.cookie);
    if (enabledItem.status !== 200) throw new Error('El administrador no pudo activar el producto.');
    const dailyMenu = await call(`/catalog?date=${testDate}`);
    if (dailyMenu.body.find((entry) => entry.id === item.body.id)?.remaining !== 5) {
      throw new Error('El catálogo no muestra el cupo diario inicial.');
    }
    const reservation = {
      name: 'Prueba temporal', phone: '0000000', date: testDate,
      time: '13:00', guests: 2, type: 'Mesa', resource: 'Mesa 3',
      decorations: [], notes: '', status: 'Pendiente',
    };
    const menuReservation = { ...reservation, time: '10:00', menuItems: [{ itemId: item.body.id, quantity: 1 }] };
    for (const table of ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5']) {
      const booked = await call('/reservations', 'POST', { ...menuReservation, resource: table }, client.cookie);
      if (booked.status !== 201) throw new Error(`Reserva con menú en ${table}: ${JSON.stringify(booked)}`);
      menuIds.push(booked.body.id);
    }
    const extraPlates = {
      ...menuReservation, date: dateAfter(testDate, 1), resource: 'Mesa 6',
      menuItems: [{ itemId: item.body.id, quantity: 5 }],
    };
    const missingExplanation = await call('/reservations', 'POST', extraPlates, client.cookie);
    if (missingExplanation.status !== 400 || !missingExplanation.body.error.includes('notas')) {
      throw new Error('Se aceptaron platos adicionales sin explicación.');
    }
    const tooManyOfOneProduct = await call('/reservations', 'POST', {
      ...extraPlates, notes: 'Algunos platos son para llevar.',
      menuItems: [{ itemId: item.body.id, quantity: 6 }],
    }, client.cookie);
    if (tooManyOfOneProduct.status !== 400) {
      throw new Error('Se aceptaron más de cinco unidades de un producto.');
    }
    const explainedPlates = await call('/reservations', 'POST', {
      ...extraPlates, notes: 'Se solicitan porciones para invitados que llegarán después.',
    }, client.cookie);
    if (explainedPlates.status !== 201) throw new Error('Se rechazaron platos adicionales justificados.');
    menuIds.push(explainedPlates.body.id);
    const explainedDetail = await call(`/reservations/${explainedPlates.body.id}`, 'GET', null, client.cookie);
    if (!explainedDetail.body.notes || explainedDetail.body.menuItems[0]?.quantity !== 5) {
      throw new Error('La explicación o la cantidad de platos no quedaron guardadas.');
    }
    const extraCancellation = await call(
      `/reservations/${explainedPlates.body.id}/cancellation-request`, 'POST', null, client.cookie,
    );
    if (extraCancellation.status !== 201) throw new Error('No se pudo liberar la reserva de platos adicionales.');
    const extraReleased = await call(
      `/cancellation-requests/${extraCancellation.body.id}/approve`, 'POST',
      { penaltyAmount: 0, penaltyReason: 'Liberación de cupo tras verificar la justificación.' },
      managerLogin.cookie,
    );
    if (extraReleased.status !== 200) throw new Error('No se liberó el cupo de platos adicionales.');
    const drink = await call('/catalog', 'POST', {
      category: 'Bebidas', name: `Bebida temporal ${suffix}`, description: 'Bebida fría',
      ingredients: 'Fruta', flavorProfile: 'Fresco', price: 12000,
      available: true, featured: false, dailyLimit: 5,
    }, managerLogin.cookie);
    if (drink.status !== 201) throw new Error('No se pudo preparar la bebida del smoke.');
    catalogIds.push(drink.body.id);
    const extraDrinks = await call('/reservations', 'POST', {
      ...reservation, date: dateAfter(testDate, 1), resource: 'Mesa 6', time: '10:00',
      menuItems: [{ itemId: drink.body.id, quantity: 5 }],
    }, client.cookie);
    if (extraDrinks.status !== 400 || !extraDrinks.body.error.includes('notas')) {
      throw new Error('Se aceptaron bebidas adicionales sin explicación.');
    }
    const fullMenu = await call(`/catalog?date=${testDate}`);
    if (fullMenu.body.find((entry) => entry.id === item.body.id)?.remaining !== 0) {
      throw new Error('Las cinco reservas no agotaron el cupo diario.');
    }
    const soldOut = await call('/reservations', 'POST', { ...menuReservation, resource: 'Mesa 6' }, client.cookie);
    if (soldOut.status !== 409) throw new Error('Una sexta reserva superó el cupo diario.');
    const tooSmall = await call(`/catalog/${item.body.id}/daily-limit`, 'PUT', {
      date: testDate, limit: 4,
    }, managerLogin.cookie);
    if (tooSmall.status !== 409) throw new Error('Administración bajó el cupo por debajo de lo solicitado.');
    const increased = await call(`/catalog/${item.body.id}/daily-limit`, 'PUT', {
      date: testDate, limit: 6,
    }, managerLogin.cookie);
    if (increased.status !== 200) throw new Error('No se pudo ajustar el cupo para la fecha.');
    const contenders = await Promise.all([
      call('/reservations', 'POST', { ...menuReservation, resource: 'Mesa 6' }, client.cookie),
      call('/reservations', 'POST', { ...menuReservation, type: 'Salón de eventos', resource: 'Salón de eventos' }, other.cookie),
    ]);
    for (const contender of contenders) if (contender.status === 201) menuIds.push(contender.body.id);
    if (contenders.filter((result) => result.status === 201).length !== 1 ||
        contenders.filter((result) => result.status === 409).length !== 1) {
      throw new Error(`Concurrencia del último cupo: ${contenders.map((result) => result.status).join(', ')}`);
    }
    const menuDetail = await call(`/reservations/${menuIds[0]}`, 'GET', null, client.cookie);
    if (menuDetail.body.menuItems[0]?.quantity !== 1 ||
        menuDetail.body.menuHistory[0]?.action !== 'Agregado') {
      throw new Error('La reserva no conserva el producto y su alta en el historial.');
    }
    const linkedDeletion = await call(`/catalog/${item.body.id}`, 'DELETE', null, managerLogin.cookie);
    if (linkedDeletion.status !== 409) throw new Error('Se eliminó un producto con reservas asociadas.');
    const releaseRequest = await call(
      `/reservations/${menuIds[0]}/cancellation-request`,
      'POST',
      null,
      client.cookie,
    );

    if (releaseRequest.status !== 201) {
      throw new Error('No se pudo solicitar la cancelación de la reserva con menú.');
    }

    const released = await call(
      `/cancellation-requests/${releaseRequest.body.id}/approve`,
      'POST',
      { penaltyAmount: 0, penaltyReason: 'Prueba de liberación de cupo.' },
      managerLogin.cookie,
    );

    if (released.status !== 200) {
      throw new Error('No se pudo aprobar la cancelación para liberar el cupo.');
    }
    const releasedHistory = await call(`/reservations/${menuIds[0]}`, 'GET', null, client.cookie);
    if (releasedHistory.body.menuItems[0]?.quantity !== 1 ||
        releasedHistory.body.menuHistory.at(-1)?.action !== 'Liberado') {
      throw new Error('La cancelación no conservó la selección ni registró la liberación.');
    }
    const afterCancellation = await call(`/catalog?date=${testDate}`);
    if (afterCancellation.body.find((entry) => entry.id === item.body.id)?.remaining !== 1) {
      throw new Error('La cancelación no liberó una unidad del cupo.');
    }
    const movedMenu = await approveClientChange(menuIds[1], {
      ...menuReservation, resource: 'Mesa 2', date: dateAfter(testDate, 1),
    });
    if (movedMenu.status !== 200) throw new Error('No se pudo mover una solicitud de menú a otra fecha.');
    const afterMove = await call(`/catalog?date=${testDate}`);
    if (afterMove.body.find((entry) => entry.id === item.body.id)?.remaining !== 2) {
      throw new Error('Cambiar la fecha no liberó el cupo original.');
    }
    const restoredMenu = await approveClientChange(menuIds[1], {
      ...menuReservation, resource: 'Mesa 2',
    });
    if (restoredMenu.status !== 200) throw new Error('No se pudo restaurar la fecha de la solicitud.');
    const changedQuantity = await approveClientChange(menuIds[1], {
      ...menuReservation, resource: 'Mesa 2', menuItems: [{ itemId: item.body.id, quantity: 2 }],
    });
    if (changedQuantity.status !== 200) throw new Error('No se pudo aumentar la cantidad solicitada.');
    const quantityHistory = await call(`/reservations/${menuIds[1]}`, 'GET', null, client.cookie);
    const changes = quantityHistory.body.menuHistory;
    if (changes.filter((entry) => entry.action === 'Modificado').length < 3 ||
        changes.at(-1)?.previousQuantity !== 1 || changes.at(-1)?.newQuantity !== 2 ||
        changes[1]?.previousDate !== testDate || changes[1]?.newDate !== dateAfter(testDate, 1)) {
      throw new Error('El historial no conserva cambios de fecha y cantidad.');
    }
    const restoredQuantity = await approveClientChange(menuIds[1], {
      ...menuReservation, resource: 'Mesa 2',
    });
    if (restoredQuantity.status !== 200) throw new Error('No se pudo reducir la cantidad solicitada.');
    const created = await call('/reservations', 'POST', reservation, client.cookie);
    if (created.status !== 201) throw new Error(`Crear reserva: ${JSON.stringify(created)}`);
    ids.push(created.body.id);
    const invalidCases = [
      [{ ...reservation, guests: 1.5 }, client.cookie, 'personas no enteras'],
      [{ ...reservation, guests: 0 }, client.cookie, 'personas no positivas'],
      [{ ...reservation, date: dateAfter(testDate, -400) }, client.cookie, 'fecha pasada'],
      [{ ...reservation, resource: '' }, client.cookie, 'espacio vacío'],
      [{ ...reservation, name: '' }, adminLogin.cookie, 'nombre vacío'],
      [{ ...reservation, phone: '' }, adminLogin.cookie, 'teléfono vacío'],
    ];
    for (const [value, cookie, label] of invalidCases) {
      const result = await call('/reservations', 'POST', value, cookie);
      if (result.status !== 400 || !result.body?.error) {
        throw new Error(`Validación de ${label}: ${JSON.stringify(result)}`);
      }
    }

    const staffReservation = { ...reservation, resource: 'Mesa 2', time: '16:00' };
    const employeeCreate = await call('/reservations', 'POST', staffReservation, login.cookie);
    if (employeeCreate.status !== 403) throw new Error('Un empleado pudo crear una reserva.');
    const managerCreate = await call('/reservations', 'POST', staffReservation, managerLogin.cookie);
    if (managerCreate.status !== 403) throw new Error('Un administrador pudo crear una reserva.');
    const staffCreated = await call('/reservations', 'POST', staffReservation, adminLogin.cookie);
    if (staffCreated.status !== 201) throw new Error('El superadministrador no pudo crear una reserva.');
    ids.push(staffCreated.body.id);
    for (const status of ['Confirmada', 'Pendiente', 'Confirmada']) {
      const changed = await call(`/reservations/${staffCreated.body.id}`, 'PUT', {
        ...staffReservation, status,
      }, adminLogin.cookie);
      if (changed.status !== 200) throw new Error(`Cambio a ${status}: ${JSON.stringify(changed)}`);
    }
    const automaticTasks = await call('/tasks', 'GET', null, adminLogin.cookie);
    const assigned = automaticTasks.body.filter((task) => task.reservationId === staffCreated.body.id && task.taskKind);
    if (assigned.length !== 2 || assigned.some((task) => !task.assignedUserId)) {
      throw new Error('La reserva sencilla no asignó Cocina y atención.');
    }
    const secondSimple = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 4', time: '16:30', status: 'Confirmada',
    }, adminLogin.cookie);
    if (secondSimple.status !== 201) throw new Error('No se pudo crear la segunda reserva sencilla.');
    ids.push(secondSimple.body.id);
    const balancedTasks = await call('/tasks', 'GET', null, adminLogin.cookie);
    const secondKitchen = balancedTasks.body.find((task) => task.reservationId === secondSimple.body.id && task.taskKind === 'cocina');
    const firstKitchen = assigned.find((task) => task.taskKind === 'cocina');
    if (!secondKitchen?.assignedUserId || secondKitchen.assignedUserId === firstKitchen.assignedUserId) {
      throw new Error('Cocina no se distribuyó entre empleados con menor carga.');
    }
    const incompleteSimple = await call(`/reservations/${staffCreated.body.id}`, 'PUT', {
      ...staffReservation, status: 'Completada',
    }, adminLogin.cookie);
    if (incompleteSimple.status !== 409) throw new Error('Se completó una reserva con tareas sin confirmar.');
    const serviceTask = assigned.find((task) => task.taskKind === 'servicio');
    await call(`/tasks/${serviceTask.id}/assignee`, 'PATCH', { userId: staff.body.id }, adminLogin.cookie);
    await call(`/tasks/${firstKitchen.id}/assignee`, 'PATCH', { userId: specialistIds[0] }, adminLogin.cookie);
    const employeeTasks = await call('/tasks', 'GET', null, login.cookie);
    if (employeeTasks.body.some((task) => task.assignedUserId !== staff.body.id) ||
        !employeeTasks.body.some((task) => task.id === serviceTask.id)) {
      throw new Error('El empleado vio tareas ajenas o no vio su tarea.');
    }
    const employeeReservations = await call('/reservations', 'GET', null, login.cookie);
    if (!employeeReservations.body.some((item) => item.id === staffCreated.body.id) ||
        employeeReservations.body.some((item) => item.id === secondSimple.body.id)) {
      throw new Error('El empleado vio reservas no asignadas.');
    }
    const unauthorizedReservation = await call(`/reservations/${secondSimple.body.id}`, 'GET', null, login.cookie);
    if (unauthorizedReservation.status !== 404) throw new Error('El empleado consultó una reserva ajena.');
    const ownReservation = await call(`/reservations/${staffCreated.body.id}`, 'GET', null, login.cookie);
    if (ownReservation.status !== 200 || ownReservation.body.tasks.length !== 1 ||
        ownReservation.body.tasks[0].id !== serviceTask.id) {
      throw new Error('El detalle de reserva mostró tareas ajenas al empleado.');
    }
    const earlyNoShow = await call(`/reservations/${staffCreated.body.id}`, 'PUT', {
      ...staffReservation, status: 'No asistió',
    }, adminLogin.cookie);
    if (earlyNoShow.status !== 409) throw new Error('Se registró una inasistencia antes de la reserva.');
    const kitchenLogin = await call('/auth/login', 'POST', {
      email: `especialista-0-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    const directCompletion = await call(`/tasks/${serviceTask.id}`, 'PUT', {
      reservationId: staffCreated.body.id, title: serviceTask.title,
      responsible: serviceTask.responsible, status: 'Completada',
    }, adminLogin.cookie);
    if (directCompletion.status !== 403) throw new Error('Se completó una tarea automática sin revisión.');
    const deniedTaskRequest = await call(`/tasks/${firstKitchen.id}/request-completion`, 'PATCH', null, login.cookie);
    if (deniedTaskRequest.status !== 404) throw new Error('El empleado solicitó finalizar una tarea ajena.');
    for (const [task, cookie] of [[serviceTask, login.cookie], [firstKitchen, kitchenLogin.cookie]]) {
      const request = await call(`/tasks/${task.id}/request-completion`, 'PATCH', null, cookie);
      if (request.status !== 200) throw new Error(`Solicitud de tarea: ${JSON.stringify(request)}`);
      const repeated = await call(`/tasks/${task.id}/request-completion`, 'PATCH', null, cookie);
      if (repeated.status !== 409) throw new Error('Se aceptó una solicitud de tarea duplicada.');
    }
    const deniedReview = await call(`/tasks/${serviceTask.id}/review-completion`, 'PATCH', { approved: true }, login.cookie);
    if (deniedReview.status !== 403) throw new Error('El empleado confirmó su propia tarea.');
    const returned = await call(`/tasks/${serviceTask.id}/review-completion`, 'PATCH', { approved: false }, adminLogin.cookie);
    if (returned.status !== 200) throw new Error('No se pudo devolver la tarea.');
    const requestedAgain = await call(`/tasks/${serviceTask.id}/request-completion`, 'PATCH', null, login.cookie);
    if (requestedAgain.status !== 200) throw new Error('No se pudo reenviar una tarea devuelta.');
    for (const task of [serviceTask, firstKitchen]) {
      const reviewed = await call(`/tasks/${task.id}/review-completion`, 'PATCH', { approved: true }, adminLogin.cookie);
      if (reviewed.status !== 200) throw new Error('No se pudo confirmar una tarea solicitada.');
    }
    const completedSimple = await call(`/reservations/${staffCreated.body.id}`, 'PUT', {
      ...staffReservation, status: 'Completada',
    }, adminLogin.cookie);
    if (completedSimple.status !== 200) throw new Error('No se completó la reserva tras confirmar todas las tareas.');
    const terminalEdit = await call(`/reservations/${staffCreated.body.id}`, 'PUT', {
      ...staffReservation, status: 'Pendiente',
    }, adminLogin.cookie);
    if (terminalEdit.status !== 409) throw new Error('Se reactivó una reserva completada.');
    const terminalCancel = await call(`/reservations/${staffCreated.body.id}`, 'DELETE', null, adminLogin.cookie);
    if (terminalCancel.status !== 409) throw new Error('Se canceló una reserva completada.');
    const staffToCancel = { ...reservation, time: '16:30' };
    const anotherStaffReservation = await call('/reservations', 'POST', staffToCancel, adminLogin.cookie);
    if (anotherStaffReservation.status !== 201) throw new Error('No se pudo preparar la cancelación del personal.');
    ids.push(anotherStaffReservation.body.id);
    const cancelledByStaff = await call(`/reservations/${anotherStaffReservation.body.id}`, 'PUT', {
      ...staffToCancel,
      status: 'Cancelada',
    }, adminLogin.cookie);

    if (cancelledByStaff.status !== 409) {
      throw new Error('La API permitió cancelar una reserva por edición directa.');
    }

    const directDeleteByStaff = await call(
      `/reservations/${anotherStaffReservation.body.id}`,
      'DELETE',
      null,
      adminLogin.cookie,
    );

    if (directDeleteByStaff.status !== 409) {
      throw new Error('La API permitió cancelar una reserva mediante DELETE directo.');
    }
    const deniedManagerRequest = await call(
      `/reservations/${anotherStaffReservation.body.id}/cancellation-request`,
      'POST', null, managerLogin.cookie,
    );
    if (deniedManagerRequest.status !== 403) throw new Error('El administrador pudo solicitar una cancelación.');
    const superadminRequest = await call(
      `/reservations/${anotherStaffReservation.body.id}/cancellation-request`,
      'POST', null, adminLogin.cookie,
    );
    if (superadminRequest.status !== 201) throw new Error('El superadministrador no pudo solicitar la cancelación.');
    const superadminApproval = await call(
      `/cancellation-requests/${superadminRequest.body.id}/approve`,
      'POST', { penaltyAmount: 0, penaltyReason: 'Sin penalización' }, managerLogin.cookie,
    );
    if (superadminApproval.status !== 200) throw new Error('No se aprobó la cancelación solicitada por superadministración.');
    const duplicate = await call('/reservations', 'POST', reservation, client.cookie);
    if (duplicate.status !== 409) throw new Error(`Bloquear duplicado: ${JSON.stringify(duplicate)}`);
    const invisible = await call(`/reservations/${ids[0]}`, 'GET', null, other.cookie);
    if (invisible.status !== 404) throw new Error('Un cliente pudo consultar la reserva de otro.');
    const forbidden = await call('/tasks', 'GET', null, client.cookie);
    if (forbidden.status !== 403) throw new Error('Un cliente pudo consultar tareas internas.');

    const deniedTaskCreate = await call('/tasks', 'POST', {
      reservationId: ids[0], title: 'No permitido', responsible: 'Empleado', status: 'Pendiente',
    }, login.cookie);
    if (deniedTaskCreate.status !== 403) throw new Error('Un empleado pudo crear una tarea.');
    const task = await call('/tasks', 'POST', {
      reservationId: ids[0], title: 'Preparar mesa',
      assignedUserId: staff.body.id, status: 'Pendiente',
    }, adminLogin.cookie);
    if (task.status !== 201) throw new Error(`Crear tarea: ${JSON.stringify(task)}`);
    const visibleManualTask = await call('/tasks', 'GET', null, login.cookie);
    if (!visibleManualTask.body.some((entry) => entry.id === task.body.id)) {
      throw new Error('La tarea manual no aparece al empleado asignado.');
    }
    const updatedTask = await call(`/tasks/${task.body.id}`, 'PUT', {
      reservationId: ids[0], title: 'Preparar mesa',
      assignedUserId: staff.body.id, status: 'Completada',
    }, adminLogin.cookie);
    if (updatedTask.status !== 200) throw new Error('No se pudo actualizar la tarea.');
    const listed = await call('/reservations', 'GET', null, client.cookie);
    if (!listed.body.some((item) => item.id === ids[0])) throw new Error('La reserva no aparece en el listado.');
    if (listed.body.some((item) => item.id === staffCreated.body.id || item.id === anotherStaffReservation.body.id)) {
      throw new Error('El cliente vio reservas creadas por otra cuenta.');
    }
    const directCancellation = await call(`/reservations/${ids[0]}`, 'DELETE', null, client.cookie);
    if (directCancellation.status !== 403) throw new Error('El cliente pudo cancelar directamente.');
    const requested = await call(`/reservations/${ids[0]}/cancellation-request`, 'POST', null, client.cookie);
    if (requested.status !== 201) throw new Error(`Solicitud de cancelación: ${JSON.stringify(requested)}`);
    const duplicateRequest = await call(`/reservations/${ids[0]}/cancellation-request`, 'POST', null, client.cookie);
    if (duplicateRequest.status !== 409) throw new Error('Se duplicó una solicitud de cancelación.');
    const employeeRequests = await call('/cancellation-requests', 'GET', null, login.cookie);
    if (!employeeRequests.body.some((item) => item.id === requested.body.id)) {
      throw new Error('El empleado asignado no ve la solicitud de su reserva.');
    }
    const unrelatedRequests = await call('/cancellation-requests', 'GET', null, kitchenLogin.cookie);
    if (unrelatedRequests.body.some((item) => item.id === requested.body.id)) {
      throw new Error('Un empleado ajeno consultó la solicitud de cancelación.');
    }
    const pendingSlot = await call('/reservations', 'POST', reservation, client.cookie);
    if (pendingSlot.status !== 409) throw new Error('La solicitud pendiente liberó el horario.');
    const bypass = await call(`/reservations/${ids[0]}`, 'DELETE', null, login.cookie);
    if (bypass.status !== 403) throw new Error('El empleado canceló una reserva directamente.');
    const forbiddenApproval = await call(`/cancellation-requests/${requested.body.id}/approve`, 'POST', {
      penaltyAmount: 0, penaltyReason: 'Sin penalización',
    }, client.cookie);
    if (forbiddenApproval.status !== 403) throw new Error('El cliente aprobó su solicitud.');
    const approved = await call(`/cancellation-requests/${requested.body.id}/approve`, 'POST', {
      penaltyAmount: 15000, penaltyReason: 'Anticipación y preparativos registrados.',
    }, adminLogin.cookie);
    if (approved.status !== 200) throw new Error(`Aprobación de cancelación: ${JSON.stringify(approved)}`);
    const repeatedApproval = await call(`/cancellation-requests/${requested.body.id}/approve`, 'POST', {
      penaltyAmount: 15000, penaltyReason: 'Intento repetido',
    }, adminLogin.cookie);
    if (repeatedApproval.status !== 409) throw new Error('La solicitud fue aprobada dos veces.');
    const requests = await call('/cancellation-requests', 'GET', null, client.cookie);
    const savedRequest = requests.body.find((item) => item.id === requested.body.id);
    if (savedRequest?.status !== 'Aprobada' || savedRequest.penaltyAmount !== 15000) {
      throw new Error('No se conservó la penalización aprobada.');
    }
    const clientHistory = await call('/reservations', 'GET', null, client.cookie);
    if (!clientHistory.body.some((item) => item.id === ids[0] && item.status === 'Cancelada')) {
      throw new Error('El cliente no ve su reserva cancelada en el historial.');
    }
    const replacement = await call('/reservations', 'POST', reservation, client.cookie);
    if (replacement.status !== 201) throw new Error('No se liberó el horario después de cancelar.');
    ids.push(replacement.body.id);
    const event = {
      ...reservation, type: 'Salón de eventos', resource: 'Salón de eventos',
      time: '14:00', decorations: ['Globos', 'Flores'],
    };
    const eventCreated = await call('/reservations', 'POST', event, client.cookie);
    if (eventCreated.status !== 201) throw new Error(`Crear evento: ${JSON.stringify(eventCreated)}`);
    ids.push(eventCreated.body.id);
    const eventListed = await call('/reservations', 'GET', null, client.cookie);
    const savedEvent = eventListed.body.find((item) => item.id === eventCreated.body.id);
    if (!savedEvent || savedEvent.decorations.length !== 2) throw new Error('Las decoraciones no se guardaron.');
    const confirmedEvent = await call(`/reservations/${eventCreated.body.id}`, 'PUT', {
      ...event, status: 'Confirmada',
    }, adminLogin.cookie);
    if (confirmedEvent.status !== 200) throw new Error('No se pudo confirmar el evento.');
    const eventTasks = await call('/tasks', 'GET', null, adminLogin.cookie);
    const required = eventTasks.body.filter((task) => task.reservationId === eventCreated.body.id && task.taskKind);
    if (required.length !== 4) {
      throw new Error('El evento no generó sus cuatro tareas obligatorias.');
    }
    const incompleteEvent = await call(`/reservations/${eventCreated.body.id}`, 'PUT', {
      ...event, status: 'Completada',
    }, adminLogin.cookie);
    if (incompleteEvent.status !== 409) throw new Error('Se completó un evento con tareas sin asignar.');
    const decorationTask = required.find((task) => task.taskKind === 'decoracion');
    const deniedReassignment = await call(`/tasks/${decorationTask.id}/assignee`, 'PATCH', { userId: staff.body.id }, login.cookie);
    if (deniedReassignment.status !== 403) throw new Error('Un empleado pudo reasignar tareas.');
    const decorator = await call('/users', 'POST', {
      name: 'Decorador de prueba', email: `decorador-${suffix}@example.test`,
      password: 'PruebaSegura123', phone: '', role: 'empleado', area: 'Decoración',
    }, adminLogin.cookie);
    if (decorator.status !== 201) throw new Error('No se pudo crear personal de Decoración.');
    userIds.push(decorator.body.id);
    const reassigned = await call(`/tasks/${decorationTask.id}/assignee`, 'PATCH', {
      userId: decorator.body.id,
    }, adminLogin.cookie);
    if (reassigned.status !== 200) throw new Error('El superadmin no pudo resolver la tarea sin asignar.');
    const eventRequest = await call(`/reservations/${eventCreated.body.id}/cancellation-request`, 'POST', null, client.cookie);
    if (eventRequest.status !== 201) throw new Error('No se pudo solicitar la cancelación del evento.');
    const eventRequests = await call('/cancellation-requests', 'GET', null, client.cookie);
    const savedEventRequest = eventRequests.body.find((item) => item.id === eventRequest.body.id);
    if (savedEventRequest?.decorationCount !== 2 || savedEventRequest.daysNotice < 0) {
      throw new Error('La solicitud no guardó los datos de anticipación y decoración.');
    }

    const tableOne = { ...reservation, resource: 'Mesa 1', time: '10:55' };
    const firstSlot = await call('/reservations', 'POST', tableOne, client.cookie);
    if (firstSlot.status !== 201) throw new Error(`Inicio de Mesa 1: ${JSON.stringify(firstSlot)}`);
    ids.push(firstSlot.body.id);
    for (const time of ['11:00', '13:54']) {
      const overlapping = await call('/reservations', 'POST', { ...tableOne, time }, client.cookie);
      if (overlapping.status !== 409) throw new Error(`Mesa 1 ${time}: se esperaba 409 y se obtuvo ${overlapping.status}.`);
    }
    const afterSlot = await call('/reservations', 'POST', { ...tableOne, time: '13:55' }, client.cookie);
    if (afterSlot.status !== 201) throw new Error(`Mesa 1 a las 13:55: ${JSON.stringify(afterSlot)}`);
    ids.push(afterSlot.body.id);

    for (const time of ['09:59', '18:01', '21:00', '23:00']) {
      const closed = await call('/reservations', 'POST', {
        ...reservation, resource: 'Mesa 4', time,
      }, client.cookie);
      if (closed.status !== 400) throw new Error(`Se aceptó una mesa fuera de jornada a las ${time}.`);
      const availability = await call(`/reservations/availability?date=${testDate}&time=${time}`, 'GET', null, client.cookie);
      if (availability.status !== 400) throw new Error(`Se consultó disponibilidad fuera de jornada a las ${time}.`);
    }
    const boundaryDate = dateAfter(testDate, 1);
    const opening = await call('/reservations', 'POST', {
      ...reservation, date: boundaryDate, resource: 'Mesa 4', time: '10:00',
    }, client.cookie);
    if (opening.status !== 201) throw new Error('Se rechazó la hora de apertura.');
    ids.push(opening.body.id);
    const closingTable = await call('/reservations', 'POST', {
      ...reservation, date: boundaryDate, resource: 'Mesa 5', time: '18:00',
    }, client.cookie);
    if (closingTable.status !== 201) throw new Error('Se rechazó la última hora de mesa.');
    ids.push(closingTable.body.id);
    const closingEvent = await call('/reservations', 'POST', {
      ...reservation, date: boundaryDate, type: 'Salón de eventos', resource: 'Salón de eventos', time: '20:45',
    }, client.cookie);
    if (closingEvent.status !== 201) throw new Error('Se rechazó el último inicio del salón.');
    ids.push(closingEvent.body.id);
    const lateEvent = await call('/reservations', 'POST', {
      ...reservation, type: 'Salón de eventos', resource: 'Salón de eventos', time: '21:00',
    }, client.cookie);
    if (lateEvent.status !== 400) throw new Error('Se aceptó un evento a la hora de cierre.');

    const overCapacity = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 2', guests: 5,
    }, client.cookie);
    if (overCapacity.status !== 400) throw new Error('Mesa 2 aceptó más de 4 personas.');
    const forbiddenDecoration = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 5', decorations: ['Globos'],
    }, client.cookie);
    if (forbiddenDecoration.status !== 400) throw new Error('Mesa 5 aceptó decoración adicional.');

    const simultaneous = await Promise.all(['16:00', '16:05'].map((time) => call(
      '/reservations', 'POST', { ...reservation, resource: 'Mesa 6', time }, client.cookie,
    )));
    for (const result of simultaneous) {
      if (result.status === 201) ids.push(result.body.id);
    }
    if (simultaneous.filter((result) => result.status === 201).length !== 1 ||
        simultaneous.filter((result) => result.status === 409).length !== 1) {
      throw new Error(`Peticiones simultáneas: ${simultaneous.map((result) => result.status).join(', ')}.`);
    }

    const cancelledMenuByEdit = await call(`/reservations/${menuIds[2]}`, 'PUT', {
      ...menuReservation, resource: 'Mesa 3', status: 'Cancelada',
    }, adminLogin.cookie);
    if (cancelledMenuByEdit.status !== 409) {
      throw new Error('La edición directa permitió cancelar una reserva con menú.');
    }
    const menuCancelRequest = await call(`/reservations/${menuIds[2]}/cancellation-request`, 'POST', null, client.cookie);
    if (menuCancelRequest.status !== 201) throw new Error('No se pudo solicitar la cancelación de la reserva con menú.');
    const menuCancelApproval = await call(`/cancellation-requests/${menuCancelRequest.body.id}/approve`, 'POST', {
      penaltyAmount: 0, penaltyReason: 'Sin preparativos cobrables',
    }, managerLogin.cookie);
    if (menuCancelApproval.status !== 200) throw new Error('No se pudo aprobar la cancelación de la reserva con menú.');
    const editedCancelHistory = await call(`/reservations/${menuIds[2]}`, 'GET', null, managerLogin.cookie);
    if (editedCancelHistory.body.menuHistory.at(-1)?.action !== 'Liberado') {
      throw new Error('La aprobación no registró la liberación del menú.');
    }
    const cancelMenuRequest = await call(`/reservations/${menuIds[4]}/cancellation-request`, 'POST', null, client.cookie);
    if (cancelMenuRequest.status !== 201) throw new Error('No se pudo pedir cancelar la reserva con menú.');
    const approvedMenuCancel = await call(`/cancellation-requests/${cancelMenuRequest.body.id}/approve`, 'POST', {
      penaltyAmount: 0, penaltyReason: 'Sin preparativos cobrables',
    }, managerLogin.cookie);
    if (approvedMenuCancel.status !== 200) throw new Error('No se pudo aprobar la cancelación con menú.');
    const approvedCancelHistory = await call(`/reservations/${menuIds[4]}`, 'GET', null, managerLogin.cookie);
    if (approvedCancelHistory.body.menuHistory.at(-1)?.action !== 'Liberado') {
      throw new Error('La aprobación no registró la liberación de productos.');
    }

    const confirmedMenu = await call(`/reservations/${menuIds[1]}/status`, 'PATCH',
      { status: 'Confirmada' }, managerLogin.cookie);
    if (confirmedMenu.status !== 200) throw new Error('No se pudo confirmar una reserva con menú.');
    const menuTasks = await call('/tasks', 'GET', null, managerLogin.cookie);
    const kitchenTask = menuTasks.body.find((task) => task.reservationId === menuIds[1] && task.taskKind === 'cocina');
    const assignedKitchen = await call(`/tasks/${kitchenTask.id}/assignee`, 'PATCH', {
      userId: specialistIds[0],
    }, managerLogin.cookie);
    if (assignedKitchen.status !== 200) throw new Error('No se pudo asignar Cocina a la reserva con menú.');
    const kitchenReservation = await call(`/reservations/${menuIds[1]}`, 'GET', null, kitchenLogin.cookie);
    if (kitchenReservation.body.menuItems[0]?.quantity !== 1 ||
        kitchenReservation.body.tasks.length !== 1 || kitchenReservation.body.tasks[0].id !== kitchenTask.id) {
      throw new Error('Cocina no ve el producto solicitado o ve tareas ajenas.');
    }
    const disabledItem = await call(`/catalog/${item.body.id}`, 'PUT', {
      ...item.body, available: false,
    }, managerLogin.cookie);
    if (disabledItem.status !== 200) throw new Error('No se pudo desactivar un producto con historial.');
    const affectedKitchen = await call(`/reservations/${menuIds[1]}`, 'GET', null, kitchenLogin.cookie);
    if (affectedKitchen.body.menuItems[0]?.reviewReason !== 'Producto desactivado') {
      throw new Error('Cocina no recibió el aviso del producto desactivado.');
    }
    const affectedClient = await call(`/reservations/${menuIds[1]}`, 'GET', null, client.cookie);
    if (affectedClient.body.menuItems[0]?.reviewReason !== 'Producto desactivado') {
      throw new Error('El cliente no recibió el aviso del producto desactivado.');
    }
    const affectedManager = await call('/reservations', 'GET', null, managerLogin.cookie);
    if (!affectedManager.body.find((entry) => entry.id === menuIds[1])?.menuItems[0]?.reviewReason) {
      throw new Error('Administración no ve la reserva que necesita revisión.');
    }
    const unavailableRequest = await call('/reservations', 'POST', {
      ...menuReservation, date: dateAfter(testDate, 1), resource: 'Mesa 1',
    }, client.cookie);
    if (unavailableRequest.status !== 409 || !unavailableRequest.body.error.includes('no está disponible')) {
      throw new Error('Un producto desactivado permitió una nueva solicitud.');
    }
    const resolvedMenu = await approveClientChange(menuIds[1], {
      ...menuReservation, resource: 'Mesa 2', status: 'Confirmada', menuItems: [],
    });
    if (resolvedMenu.status !== 200) throw new Error('No se pudo resolver la solicitud afectada.');
    const afterResolution = await call(`/reservations/${menuIds[1]}`, 'GET', null, managerLogin.cookie);
    if (afterResolution.body.menuItems.length !== 0 ||
        afterResolution.body.menuHistory.at(-1)?.action !== 'Retirado') {
      throw new Error('La reserva conserva el producto retirado o no registra su historial.');
    }
    const disabledPasswordChange = await call('/auth/password', 'PATCH', {
      currentPassword: 'PruebaSegura123', newPassword: 'PruebaSegura456',
    }, login.cookie);
    if (disabledPasswordChange.status !== 410) throw new Error('El cambio de contraseña sigue disponible.');
    const currentPasswordLogin = await call('/auth/login', 'POST', {
      email: `empleado-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    if (currentPasswordLogin.status !== 200) throw new Error('El intento de cambio alteró la contraseña vigente.');
    const unusedPasswordLogin = await call('/auth/login', 'POST', {
      email: `empleado-${suffix}@example.test`, password: 'PruebaSegura456',
    });
    if (unusedPasswordLogin.status !== 401) throw new Error('Se activó una contraseña no autorizada.');
    const updatedProfile = {
      name: 'Cliente actualizado', email: `nuevo-${suffix}@example.test`, phone: '0000010',
      documentType: 'CC', documentNumber: String(suffix), birthDate: '1995-08-12',
      address: 'Nueva dirección', confirmEmail: `nuevo-${suffix}@example.test`,
      currentPassword: 'PruebaSegura123',
    };
    const wrongPasswordProfile = await call('/auth/profile', 'PATCH', {
      ...updatedProfile, currentPassword: 'ClaveIncorrecta123',
    }, client.cookie);
    if (wrongPasswordProfile.status !== 403) throw new Error('Se cambió el correo sin contraseña válida.');
    const duplicateDocumentProfile = await call('/auth/profile', 'PATCH', {
      ...updatedProfile, documentType: 'CE',
    }, client.cookie);
    if (duplicateDocumentProfile.status !== 409) throw new Error('Se permitió asignar un documento duplicado.');
    const savedProfile = await call('/auth/profile', 'PATCH', updatedProfile, client.cookie);
    if (savedProfile.status !== 200 || savedProfile.body.name !== updatedProfile.name) {
      throw new Error('No se pudieron actualizar los datos personales.');
    }
    const profileFromSession = await call('/auth/me', 'GET', null, client.cookie);
    if (profileFromSession.body.address !== updatedProfile.address ||
        profileFromSession.body.birthDate !== updatedProfile.birthDate) {
      throw new Error('La sesión no refleja el perfil actualizado.');
    }
    const oldEmailLogin = await call('/auth/login', 'POST', {
      email: `cliente-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    const newEmailLogin = await call('/auth/login', 'POST', {
      email: updatedProfile.email, password: 'PruebaSegura123',
    });
    if (oldEmailLogin.status !== 401 || newEmailLogin.status !== 200) {
      throw new Error('El correo actualizado no se usa correctamente para iniciar sesión.');
    }
    console.log('API y MySQL: cuentas, permisos, reservas, tareas y catálogo OK.');
  } finally {
    try {
      for (const id of [...ids, ...menuIds]) {
        await pool.execute('DELETE FROM tasks WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM cancellation_requests WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM reservation_change_requests WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM reservations WHERE id=?', [id]);
      }
      if (ids.length || menuIds.length) {
        const [remaining] = await pool.query('SELECT COUNT(*) AS total FROM reservations WHERE id IN (?)', [[...ids, ...menuIds]]);
        if (remaining[0].total !== 0) throw new Error('La prueba dejó reservas temporales.');
        const [history] = await pool.query('SELECT COUNT(*) AS total FROM reservation_menu_history WHERE reservation_id IN (?)', [[...ids, ...menuIds]]);
        if (history[0].total !== 0) throw new Error('La prueba dejó historial temporal.');
      }
      for (const id of catalogIds) await pool.execute('DELETE FROM menu_items WHERE id=?', [id]);
      for (const id of userIds) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    } finally {
      try {
        await pool.end();
      } finally {
        server.close();
      }
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
