import React, { useState } from 'react';
import { api } from '../../api';
import { PageHeading, EmptyState } from '../../components/ui/Shared';

const roleNames = {
  cliente: 'Cliente', empleado: 'Empleado',
  administrador: 'Administrador', superadmin: 'Superadministrador',
};

function UsersPage({ user, users, onRefresh }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'empleado' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isSuperAdmin = user.role === 'superadmin';
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.createUser(form);
      await onRefresh();
      setForm({ name: '', email: '', phone: '', password: '', role: 'empleado' });
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeActive(account) {
    try {
      await api.setUserActive(account.id, !account.active);
      await onRefresh();
    } catch (issue) {
      setError(issue.message);
    }
  }

  return <>
    <PageHeading eyebrow="PERSONAS" title={isSuperAdmin ? 'Usuarios y equipo' : 'Equipo'} description={isSuperAdmin ? 'Crea cuentas internas y consulta clientes y personal.' : 'Consulta el personal registrado.'} />
    {isSuperAdmin && <section className="panel user-form-panel">
      <h2>Nueva cuenta interna</h2>
      <form className="form-grid" onSubmit={create}>
        <label className="field"><span className="field-label">Nombre</span><input required value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label className="field"><span className="field-label">Correo</span><input required type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
        <label className="field"><span className="field-label">Teléfono</span><input value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
        <label className="field"><span className="field-label">Rol</span><select value={form.role} onChange={(event) => update('role', event.target.value)}><option value="empleado">Empleado</option><option value="administrador">Administrador</option><option value="superadmin">Superadministrador</option></select></label>
        <label className="field form-span"><span className="field-label">Contraseña temporal</span><input required type="password" minLength="8" value={form.password} onChange={(event) => update('password', event.target.value)} /></label>
        {error && <div className="form-error form-span" role="alert">{error}</div>}
        <div className="form-span"><button className="button button-primary" disabled={busy}>{busy ? 'Creando...' : 'Crear cuenta'}</button></div>
      </form>
    </section>}
    <section className="panel table-panel">
      <h2>{isSuperAdmin ? 'Cuentas registradas' : 'Empleados'}</h2>
      {!users.length ? <EmptyState icon="users" title="Aún no hay cuentas para mostrar" description="Las cuentas aparecerán aquí cuando se registren." />
        : <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th>{isSuperAdmin && <th>Acción</th>}</tr></thead><tbody>{users.map((account) => <tr key={account.id}>
          <td>{account.name}</td><td>{account.email}</td><td>{roleNames[account.role]}</td><td>{account.active ? 'Activo' : 'Inactivo'}</td>
          {isSuperAdmin && <td><button className="button button-quiet" disabled={account.id === user.id} onClick={() => changeActive(account)}>{account.active ? 'Desactivar' : 'Activar'}</button></td>}
        </tr>)}</tbody></table></div>}
    </section>
  </>;
}

export default UsersPage;
