const taskRules = (type, guests, decorationCount) => {
  const rules = [{ kind: 'cocina', title: 'Preparar cocina', areas: ['Cocina'] }];
  if (type === 'Salón de eventos') {
    rules.push({ kind: 'servicio', title: 'Preparar servicio del evento', areas: ['Servicio de mesa'] });
    rules.push({ kind: 'coordinacion', title: 'Coordinar evento', areas: ['General'] });
  } else {
    rules.push({
      kind: 'servicio', title: 'Atender mesa',
      areas: guests <= 4 && !decorationCount ? ['General', 'Servicio de mesa'] : ['Servicio de mesa'],
    });
  }
  if (decorationCount) rules.push({ kind: 'decoracion', title: 'Preparar decoración', areas: ['Decoración'] });
  return rules;
};

async function selectOwner(connection) {
  const [users] = await connection.query(`
    SELECT id, role FROM users
    WHERE active=1 AND role IN ('administrador', 'superadmin')
    ORDER BY id FOR UPDATE
  `);
  if (!users.length) return null;
  const administrators = users.filter((user) => user.role === 'administrador');
  const candidates = administrators.length ? administrators : users;
  const [loads] = await connection.query(`
    SELECT owner_user_id AS id, COUNT(*) AS total FROM reservations
    WHERE status IN ('Pendiente', 'Confirmada') AND owner_user_id IS NOT NULL
    GROUP BY owner_user_id
  `);
  const counts = new Map(loads.map((row) => [String(row.id), Number(row.total)]));
  candidates.sort((a, b) => (counts.get(String(a.id)) || 0) - (counts.get(String(b.id)) || 0) || a.id - b.id);
  return candidates[0].id;
}

async function selectAssignee(connection, areas) {
  const [users] = await connection.query(`
    SELECT id, name, area FROM users
    WHERE role='empleado' AND active=1 AND area IN (?)
    ORDER BY id FOR UPDATE
  `, [areas]);
  if (!users.length) return null;
  const [loads] = await connection.query(`
    SELECT assigned_user_id AS id,
      SUM(t.status IN ('Pendiente', 'En proceso') AND r.status='Confirmada') AS total,
      MAX(t.assigned_at) AS last_assigned
    FROM tasks t JOIN reservations r ON r.id=t.reservation_id
    WHERE t.assigned_user_id IS NOT NULL
    GROUP BY t.assigned_user_id
  `);
  const byId = new Map(loads.map((row) => [String(row.id), row]));
  users.sort((a, b) => {
    const aLoad = byId.get(String(a.id));
    const bLoad = byId.get(String(b.id));
    return Number(aLoad?.total || 0) - Number(bLoad?.total || 0) ||
      String(aLoad?.last_assigned || '').localeCompare(String(bLoad?.last_assigned || '')) || a.id - b.id;
  });
  return users[0];
}

async function syncAutomaticTasks(connection, reservationId, type, guests, decorationCount) {
  const rules = taskRules(type, guests, decorationCount);
  const [existing] = await connection.execute(
    'SELECT id, task_kind, assigned_user_id, status FROM tasks WHERE reservation_id=? AND task_kind IS NOT NULL',
    [reservationId],
  );
  const needed = new Set(rules.map((rule) => rule.kind));
  for (const task of existing) {
    if (!needed.has(task.task_kind) && task.status === 'Pendiente') {
      await connection.execute('DELETE FROM tasks WHERE id=?', [task.id]);
    }
  }
  for (const rule of rules) {
    const task = existing.find((item) => item.task_kind === rule.kind);
    if (task?.assigned_user_id) continue;
    const employee = await selectAssignee(connection, rule.areas);
    if (task) {
      await connection.execute(
        'UPDATE tasks SET assigned_user_id=?, responsible=?, assigned_at=? WHERE id=?',
        [employee?.id || null, employee?.name || 'Sin asignar', employee ? new Date() : null, task.id],
      );
    } else {
      await connection.execute(`
        INSERT INTO tasks (reservation_id, title, responsible, assigned_user_id, task_kind, assigned_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [reservationId, rule.title, employee?.name || 'Sin asignar', employee?.id || null, rule.kind, employee ? new Date() : null]);
    }
  }
}

module.exports = { selectOwner, syncAutomaticTasks };
