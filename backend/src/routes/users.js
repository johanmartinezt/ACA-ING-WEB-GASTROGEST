const { Router } = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../database/pool');
const { requireUser, requireRoles } = require('../middleware/auth');

const router = Router();
const wrap = (handler) => (request, response, next) => Promise.resolve(handler(request, response)).catch(next);

router.use(requireUser, requireRoles('administrador', 'superadmin'));

router.get('/', wrap(async (request, response) => {
  const sql = 'SELECT id, name, email, phone, role, area, active FROM users';
  const [rows] = request.user.role === 'superadmin'
    ? await pool.query(`${sql} ORDER BY id DESC`)
    : await pool.query(`${sql} WHERE role='empleado' ORDER BY id DESC`);
  response.json(rows.map((row) => ({ ...row, id: String(row.id), active: Boolean(row.active) })));
}));

router.post('/', requireRoles('superadmin'), wrap(async (request, response) => {
  const input = request.body || {};
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim();
  const password = String(input.password || '');
  const role = input.role;
  const area = role === 'empleado' ? input.area : null;
  if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 255 ||
      phone.length > 30 || password.length < 8 || password.length > 72 ||
      !['empleado', 'administrador', 'superadmin'].includes(role) ||
      (role === 'empleado' && !['General', 'Servicio de mesa', 'Cocina', 'Decoración'].includes(area))) {
    return response.status(400).json({ error: 'Revisa los datos y el rol de la cuenta.' });
  }

  const hash = await bcrypt.hash(password, 12);
  const [result] = await pool.execute(
    'INSERT INTO users (name, email, phone, password_hash, role, area) VALUES (?, ?, ?, ?, ?, ?)',
    [name, email, phone, hash, role, area],
  );
  response.status(201).json({ id: String(result.insertId), name, email, phone, role, area, active: true });
}));

router.patch('/:id/active', requireRoles('superadmin'), wrap(async (request, response) => {
  const active = request.body?.active;
  if (!/^[1-9]\d*$/.test(request.params.id) || typeof active !== 'boolean') {
    return response.status(400).json({ error: 'Indica una cuenta y un estado válidos.' });
  }
  if (request.params.id === request.user.id && !active) {
    return response.status(400).json({ error: 'No puedes desactivar tu propia cuenta.' });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [target] = await connection.execute('SELECT role FROM users WHERE id=? FOR UPDATE', [request.params.id]);
    if (!target.length) return response.status(404).json({ error: 'Cuenta no encontrada.' });
    if (!active && target[0].role === 'superadmin') {
      const [activeAdmins] = await connection.query("SELECT id FROM users WHERE role='superadmin' AND active=1 FOR UPDATE");
      if (activeAdmins.length <= 1) return response.status(409).json({ error: 'Debe permanecer un superadministrador activo.' });
    }
    if (!active && target[0].role === 'empleado') {
      await connection.execute(`
        UPDATE tasks t JOIN reservations r ON r.id=t.reservation_id
        SET t.assigned_user_id=NULL, t.responsible='Sin asignar', t.assigned_at=NULL
        WHERE t.assigned_user_id=? AND t.task_kind IS NOT NULL
          AND t.status IN ('Pendiente', 'En proceso') AND r.status='Confirmada'
      `, [request.params.id]);
    }
    if (!active && ['administrador', 'superadmin'].includes(target[0].role)) {
      const [replacement] = await connection.execute(`
        SELECT id FROM users WHERE id<>? AND active=1
          AND role IN ('administrador', 'superadmin')
        ORDER BY (role='administrador') DESC, id LIMIT 1 FOR UPDATE
      `, [request.params.id]);
      if (!replacement.length) return response.status(409).json({ error: 'No hay un responsable operativo de reemplazo.' });
      await connection.execute(`
        UPDATE reservations SET owner_user_id=?
        WHERE owner_user_id=? AND status IN ('Pendiente', 'Confirmada')
      `, [replacement[0].id, request.params.id]);
    }
    await connection.execute('UPDATE users SET active=? WHERE id=?', [active, request.params.id]);
    await connection.commit();
    response.json({ id: request.params.id, active });
  } finally {
    await connection.rollback();
    connection.release();
  }
}));

router.patch('/:id/area', requireRoles('superadmin'), wrap(async (request, response) => {
  const area = request.body?.area;
  if (!/^[1-9]\d*$/.test(request.params.id) ||
      !['General', 'Servicio de mesa', 'Cocina', 'Decoración'].includes(area)) {
    return response.status(400).json({ error: 'Selecciona un área válida.' });
  }
  const [work] = await pool.execute(`
    SELECT COUNT(*) AS total FROM tasks t JOIN reservations r ON r.id=t.reservation_id
    WHERE t.assigned_user_id=? AND t.task_kind IS NOT NULL
      AND t.status IN ('Pendiente', 'En proceso') AND r.status='Confirmada'
  `, [request.params.id]);
  if (work[0].total) return response.status(409).json({ error: 'Reasigna sus tareas abiertas antes de cambiar el área.' });
  const [result] = await pool.execute("UPDATE users SET area=? WHERE id=? AND role='empleado'", [area, request.params.id]);
  if (!result.affectedRows) return response.status(404).json({ error: 'Empleado no encontrado.' });
  response.json({ id: request.params.id, area });
}));

module.exports = router;
