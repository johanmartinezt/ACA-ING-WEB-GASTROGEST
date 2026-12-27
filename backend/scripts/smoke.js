require('dotenv').config();
const app = require('../src/app');
const pool = require('../src/database/pool');

function dateInThirtyDays() {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function main() {
  const server = app.listen(0, '127.0.0.1');
  const ids = [];
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const call = async (path, method = 'GET', body) => {
      const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
      return {
        status: response.status,
        body: response.status === 204 ? null : await response.json(),
      };
    };
    const reservation = {
      name: 'Prueba temporal', phone: '0000000', date: dateInThirtyDays(),
      time: '12:00', guests: 2, type: 'Mesa', resource: 'Mesa 1',
      decorations: [], notes: '', status: 'Pendiente',
    };
    const created = await call('/reservations', 'POST', reservation);
    if (created.status !== 201) throw new Error(`Crear reserva: ${JSON.stringify(created)}`);
    ids.push(created.body.id);
    const duplicate = await call('/reservations', 'POST', reservation);
    if (duplicate.status !== 409) throw new Error(`Bloquear duplicado: ${JSON.stringify(duplicate)}`);
    const task = await call('/tasks', 'POST', {
      reservationId: ids[0], title: 'Preparar mesa',
      responsible: 'Equipo', status: 'Pendiente',
    });
    if (task.status !== 201) throw new Error(`Crear tarea: ${JSON.stringify(task)}`);
    const updatedTask = await call(`/tasks/${task.body.id}`, 'PUT', {
      reservationId: ids[0], title: 'Preparar mesa',
      responsible: 'Equipo', status: 'Completada',
    });
    if (updatedTask.status !== 200) throw new Error('No se pudo actualizar la tarea.');
    const listed = await call('/reservations');
    if (!listed.body.some((item) => item.id === ids[0])) throw new Error('La reserva no aparece en el listado.');
    const cancelled = await call(`/reservations/${ids[0]}`, 'DELETE');
    if (cancelled.status !== 204) throw new Error('No se pudo cancelar la reserva.');
    const replacement = await call('/reservations', 'POST', reservation);
    if (replacement.status !== 201) throw new Error('No se liberó el horario después de cancelar.');
    ids.push(replacement.body.id);
    const event = {
      ...reservation, type: 'Salón de eventos', resource: 'Salón de eventos',
      time: '14:00', decorations: ['Globos', 'Flores'],
    };
    const eventCreated = await call('/reservations', 'POST', event);
    if (eventCreated.status !== 201) throw new Error(`Crear evento: ${JSON.stringify(eventCreated)}`);
    ids.push(eventCreated.body.id);
    const eventListed = await call('/reservations');
    const savedEvent = eventListed.body.find((item) => item.id === eventCreated.body.id);
    if (!savedEvent || savedEvent.decorations.length !== 2) throw new Error('Las decoraciones no se guardaron.');
    console.log('API y MySQL: reservas, tareas, duplicados, cancelación y decoraciones OK.');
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
