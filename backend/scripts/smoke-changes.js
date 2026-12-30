require('dotenv').config();
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const pool = require('../src/database/pool');
const { currentBusinessDateTime } = require('../src/config/business-time');

function futureDate(days) {
  const date = new Date(`${currentBusinessDateTime().date}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function main() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const database = process.env.DB_NAME || 'gastrogest';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) || database !== 'gastrogest') {
    throw new Error('El smoke de cambios solo puede ejecutarse en MySQL local gastrogest.');
  }
  const server = app.listen(0, '127.0.0.1');
  const userIds = [];
  let reservationId;
  let blockingId;
  try {
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const call = async (path, method = 'GET', body, cookie) => {
      const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: response.status === 204 ? null : await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    const expect = (result, status, label) => {
      if (result.status !== status) throw new Error(`${label}: HTTP ${result.status}, esperado ${status}. ${result.body?.error || ''}`);
    };
    const suffix = Date.now();
    const password = `Local${suffix}Az!`;
    const register = await call('/auth/register', 'POST', {
      name: 'Visita local', email: `visita-${suffix}@example.test`, phone: '3000000000',
      documentType: 'CC', documentNumber: String(suffix), password,
    });
    expect(register, 201, 'Registro de cliente');
    userIds.push(register.body.id);
    const client = await call('/auth/login', 'POST', { email: `visita-${suffix}@example.test`, password });
    expect(client, 200, 'Sesión de cliente');
    const hash = await bcrypt.hash(password, 10);
    const [adminRow] = await pool.execute("INSERT INTO users (name, email, password_hash, role) VALUES ('Gestión local', ?, ?, 'administrador')",
      [`gestion-${suffix}@example.test`, hash]);
    userIds.push(adminRow.insertId);
    const admin = await call('/auth/login', 'POST', { email: `gestion-${suffix}@example.test`, password });
    expect(admin, 200, 'Sesión de administrador');
    const date = futureDate(40);
    const reservation = { name: 'Visita local', phone: '3000000000', type: 'Mesa', resource: 'Mesa 2',
      date, time: '10:00', guests: 2, decorations: [], menuItems: [], notes: '', status: 'Pendiente' };
    const created = await call('/reservations', 'POST', reservation, client.cookie);
    expect(created, 201, 'Nueva reserva');
    reservationId = created.body.id;
    expect(await call(`/reservations/${reservationId}`, 'PUT', { ...reservation, time: '14:00' }, admin.cookie), 403, 'Edición administrativa bloqueada');
    expect(await call(`/reservations/${reservationId}`, 'PUT', { ...reservation, time: '14:00' }, client.cookie), 403, 'Edición directa del cliente bloqueada');
    const requested = await call(`/reservations/${reservationId}/change-requests`, 'POST', { ...reservation, time: '14:00' }, client.cookie);
    expect(requested, 201, 'Solicitud de cambio');
    expect(await call(`/reservations/${reservationId}/change-requests`, 'POST', { ...reservation, time: '15:00' }, client.cookie), 409, 'Solicitud duplicada');
    const before = await call(`/reservations/${reservationId}`, 'GET', undefined, client.cookie);
    if (before.body.time !== '10:00') throw new Error('La solicitud alteró la reserva antes de aprobarse.');
    const pending = await call('/reservation-change-requests', 'GET', undefined, admin.cookie);
    if (!pending.body.some((row) => row.id === requested.body.id)) throw new Error('Administración no ve la solicitud.');
    expect(await call(`/reservation-change-requests/${requested.body.id}/review`, 'POST', { approved: true }, admin.cookie), 200, 'Aprobación del cambio');
    const after = await call(`/reservations/${reservationId}`, 'GET', undefined, client.cookie);
    if (after.body.time !== '14:00') throw new Error('La aprobación no aplicó el horario solicitado.');
    expect(await call(`/reservation-change-requests/${requested.body.id}/review`, 'POST', { approved: true }, admin.cookie), 409, 'Revisión duplicada');
    expect(await call(`/reservations/${reservationId}/status`, 'PATCH', { status: 'Confirmada' }, admin.cookie), 200, 'Confirmación');
    const notices = await call('/notifications', 'GET', undefined, client.cookie);
    expect(notices, 200, 'Buzón del cliente');
    if (!notices.body.some((item) => item.title === 'Cambio de reserva aprobado') ||
        !notices.body.some((item) => item.title === 'Estado de tu reserva')) throw new Error('Faltan notificaciones del cambio o del estado.');
    const notice = notices.body[0];
    expect(await call(`/notifications/${notice.id}/read`, 'PATCH', undefined, admin.cookie), 404, 'Lectura ajena bloqueada');
    expect(await call(`/notifications/${notice.id}/read`, 'PATCH', undefined, client.cookie), 204, 'Lectura propia');
    const rejected = await call(`/reservations/${reservationId}/change-requests`, 'POST', { ...reservation, time: '17:00', status: 'Confirmada' }, client.cookie);
    expect(rejected, 201, 'Segunda solicitud');
    const blocking = await call('/reservations', 'POST', { ...reservation, time: '17:00' }, client.cookie);
    expect(blocking, 201, 'Reserva que ocupa el nuevo horario');
    blockingId = blocking.body.id;
    expect(await call(`/reservation-change-requests/${rejected.body.id}/review`, 'POST', { approved: true }, admin.cookie),
      409, 'Disponibilidad comprobada al aprobar');
    expect(await call(`/reservation-change-requests/${rejected.body.id}/review`, 'POST', { approved: false }, admin.cookie), 200, 'Rechazo del cambio');
    const final = await call(`/reservations/${reservationId}`, 'GET', undefined, client.cookie);
    if (final.body.time !== '14:00') throw new Error('El rechazo alteró la reserva.');
    console.log('Solicitudes, permisos, confirmación y notificaciones: OK.');
  } finally {
    try {
      for (const id of [reservationId, blockingId].filter(Boolean)) {
        await pool.execute('DELETE FROM tasks WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM reservation_change_requests WHERE reservation_id=?', [id]);
        await pool.execute('DELETE FROM reservations WHERE id=?', [id]);
      }
      for (const id of userIds) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    } finally {
      await pool.end();
      server.close();
    }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
