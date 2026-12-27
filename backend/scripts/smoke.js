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
    const client = await call('/auth/register', 'POST', {
      name: 'Cliente de prueba', email: `cliente-${suffix}@example.test`,
      phone: '0000000', password: 'PruebaSegura123',
    });
    if (client.status !== 201) throw new Error(`Registro de cliente: ${JSON.stringify(client)}`);
    userIds.push(client.body.id);

    const other = await call('/auth/register', 'POST', {
      name: 'Otro cliente', email: `otro-${suffix}@example.test`,
      phone: '0000001', password: 'PruebaSegura123',
    });
    if (other.status !== 201) throw new Error(`Segundo cliente: ${JSON.stringify(other)}`);
    userIds.push(other.body.id);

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

    const staff = await call('/users', 'POST', {
      name: 'Empleado de prueba', email: `empleado-${suffix}@example.test`,
      password: 'PruebaSegura123', phone: '', role: 'empleado',
    }, adminLogin.cookie);
    if (staff.status !== 201) throw new Error('El superadministrador no pudo crear un empleado.');
    userIds.push(staff.body.id);
    const login = await call('/auth/login', 'POST', {
      email: `empleado-${suffix}@example.test`, password: 'PruebaSegura123',
    });
    if (login.status !== 200) throw new Error(`Inicio del empleado: ${JSON.stringify(login)}`);
    const users = await call('/users', 'GET', null, adminLogin.cookie);
    if (!users.body.some((item) => item.id === client.body.id)) throw new Error('El superadministrador no ve clientes.');

    const item = await call('/catalog', 'POST', {
      category: 'Platos', name: `Producto de prueba ${suffix}`,
      description: 'Solo para verificación', price: 10000, available: true,
    }, adminLogin.cookie);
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
    const reservation = {
      name: 'Prueba temporal', phone: '0000000', date: testDate,
      time: '12:00', guests: 2, type: 'Mesa', resource: 'Mesa 3',
      decorations: [], notes: '', status: 'Pendiente',
    };
    const created = await call('/reservations', 'POST', reservation, client.cookie);
    if (created.status !== 201) throw new Error(`Crear reserva: ${JSON.stringify(created)}`);
    ids.push(created.body.id);
    const duplicate = await call('/reservations', 'POST', reservation, client.cookie);
    if (duplicate.status !== 409) throw new Error(`Bloquear duplicado: ${JSON.stringify(duplicate)}`);
    const invisible = await call(`/reservations/${ids[0]}`, 'GET', null, other.cookie);
    if (invisible.status !== 404) throw new Error('Un cliente pudo consultar la reserva de otro.');
    const forbidden = await call('/tasks', 'GET', null, client.cookie);
    if (forbidden.status !== 403) throw new Error('Un cliente pudo consultar tareas internas.');

    const task = await call('/tasks', 'POST', {
      reservationId: ids[0], title: 'Preparar mesa',
      responsible: 'Equipo', status: 'Pendiente',
    }, login.cookie);
    if (task.status !== 201) throw new Error(`Crear tarea: ${JSON.stringify(task)}`);
    const updatedTask = await call(`/tasks/${task.body.id}`, 'PUT', {
      reservationId: ids[0], title: 'Preparar mesa',
      responsible: 'Equipo', status: 'Completada',
    }, login.cookie);
    if (updatedTask.status !== 200) throw new Error('No se pudo actualizar la tarea.');
    const listed = await call('/reservations', 'GET', null, client.cookie);
    if (!listed.body.some((item) => item.id === ids[0])) throw new Error('La reserva no aparece en el listado.');
    const cancelled = await call(`/reservations/${ids[0]}`, 'DELETE', null, client.cookie);
    if (cancelled.status !== 204) throw new Error('No se pudo cancelar la reserva.');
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

    const lateSlot = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 4', time: '23:00',
    }, client.cookie);
    if (lateSlot.status !== 201) throw new Error(`Reserva nocturna: ${JSON.stringify(lateSlot)}`);
    ids.push(lateSlot.body.id);
    const midnightOverlap = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 4', date: dateAfter(testDate, 1), time: '00:30',
    }, client.cookie);
    if (midnightOverlap.status !== 409) throw new Error('No se bloqueó el solapamiento después de medianoche.');

    const overCapacity = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 2', guests: 5,
    }, client.cookie);
    if (overCapacity.status !== 400) throw new Error('Mesa 2 aceptó más de 4 personas.');
    const forbiddenDecoration = await call('/reservations', 'POST', {
      ...reservation, resource: 'Mesa 5', decorations: ['Globos'],
    }, client.cookie);
    if (forbiddenDecoration.status !== 400) throw new Error('Mesa 5 aceptó decoración adicional.');

    const simultaneous = await Promise.all(['17:00', '17:05'].map((time) => call(
      '/reservations', 'POST', { ...reservation, resource: 'Mesa 6', time }, client.cookie,
    )));
    for (const result of simultaneous) {
      if (result.status === 201) ids.push(result.body.id);
    }
    if (simultaneous.filter((result) => result.status === 201).length !== 1 ||
        simultaneous.filter((result) => result.status === 409).length !== 1) {
      throw new Error(`Peticiones simultáneas: ${simultaneous.map((result) => result.status).join(', ')}.`);
    }

    const deletedItem = await call(`/catalog/${item.body.id}`, 'DELETE', null, adminLogin.cookie);
    if (deletedItem.status !== 204) throw new Error('No se pudo eliminar el producto.');
    catalogIds.length = 0;
    console.log('API y MySQL: cuentas, permisos, reservas, tareas y catálogo OK.');
  } finally {
    try {
      for (const id of ids) {
        await pool.execute('DELETE FROM tasks WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM reservations WHERE id=?', [id]);
      }
      if (ids.length) {
        const [remaining] = await pool.query('SELECT COUNT(*) AS total FROM reservations WHERE id IN (?)', [ids]);
        if (remaining[0].total !== 0) throw new Error('La prueba dejó reservas temporales.');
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
