import React, { useState } from 'react';
import { api } from '../../api';
import { PageHeading, EmptyState } from '../../components/ui/Shared';

const roleNames = {
  cliente: 'Cliente', empleado: 'Empleado',
  administrador: 'Administrador', superadmin: 'Superadministrador',
};
const areas = ['General', 'Servicio de mesa', 'Cocina', 'Decoración'];

function UsersPage({ user, users, tasks, onRefresh }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'empleado', area: 'General' });
  const [error, setError] = useState('');
  const [createdName, setCreatedName] = useState('');
  const [busy, setBusy] = useState(false);
  const isSuperAdmin = user.role === 'superadmin';
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setCreatedName('');
    try {
      await api.createUser(form);
      await onRefresh();
      setCreatedName(form.name.trim());
      setForm({ name: '', email: '', phone: '', password: '', role: 'empleado', area: 'General' });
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

  async function changeArea(account, area) {
    try {
      await api.setUserArea(account.id, area);
      await onRefresh();
    } catch (issue) {
      setError(issue.message);
    }
  }

  return <>
    <PageHeading eyebrow="PERSONAS" title={isSuperAdmin ? 'Usuarios y equipo' : 'Equipo'} description={isSuperAdmin ? 'Crea cuentas internas y consulta clientes y personal.' : 'Consulta el personal registrado.'} />
    {isSuperAdmin && <section className="panel user-form-panel">
      <div className="user-form-heading"><div><span className="eyebrow">ACCESO INTERNO</span><h2>Nueva cuenta</h2><p>Registra al personal que operará las reservas y tareas del gastrobar.</p></div><span className="user-form-count">{users.filter((account) => account.role !== 'cliente' && account.active).length} cuentas internas activas</span></div>
      <div className="user-create-layout">
        <form className="form-grid" onSubmit={create}>
          <label className="field"><span className="field-label">Nombre completo *</span><input required maxLength="120" autoComplete="name" value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label className="field"><span className="field-label">Correo de acceso *</span><input required type="email" maxLength="255" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
          <label className="field"><span className="field-label">Teléfono de contacto *</span><input required type="tel" maxLength="30" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="field"><span className="field-label">Rol *</span><select value={form.role} onChange={(event) => update('role', event.target.value)}><option value="empleado">Empleado</option><option value="administrador">Administrador</option><option value="superadmin">Superadministrador</option></select></label>
          {form.role === 'empleado' && <label className="field form-span"><span className="field-label">Área de trabajo *</span><select value={form.area} onChange={(event) => update('area', event.target.value)}>{areas.map((area) => <option key={area}>{area}</option>)}</select></label>}
          <label className="field form-span"><span className="field-label">Contraseña inicial *</span><input required type="password" minLength="8" maxLength="72" autoComplete="new-password" value={form.password} onChange={(event) => update('password', event.target.value)} /><span className="field-hint">Entre 8 y 72 caracteres. Compártela directamente con la persona autorizada.</span></label>
          {error && <div className="form-error form-span" role="alert">{error}</div>}
          {createdName && <div className="form-success form-span" role="status">Cuenta de {createdName} creada correctamente.</div>}
          <div className="user-form-actions form-span"><button className="button button-primary" disabled={busy}>{busy ? 'Creando...' : 'Crear cuenta interna'}</button></div>
        </form>
        <aside className="user-create-guide"><span className="eyebrow">PERMISOS</span><h3>{roleNames[form.role]}</h3><p>{form.role === 'empleado' ? `Trabajará en el área de ${form.area}. Verá únicamente sus tareas y las reservas vinculadas.` : form.role === 'administrador' ? 'Supervisará reservas, tareas y catálogo. Podrá reasignar trabajo y aprobar solicitudes.' : 'Administrará la aplicación y podrá crear o desactivar cuentas internas.'}</p><div className="user-create-guide-note">Los clientes crean su propia cuenta desde la pantalla de acceso.</div></aside>
      </div>
    </section>}
    <section className="panel table-panel">
      <h2>{isSuperAdmin ? 'Cuentas registradas' : 'Empleados'}</h2>
      {!users.length ? <EmptyState icon="users" title="Aún no hay cuentas para mostrar" description="Las cuentas aparecerán aquí cuando se registren." />
        : <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Área</th><th>Abiertas</th><th>Completadas</th><th>Estado</th>{isSuperAdmin && <th>Acción</th>}</tr></thead><tbody>{users.map((account) => <tr key={account.id}>
          <td>{account.name}</td><td>{account.email}</td><td>{roleNames[account.role]}</td><td>{account.role === 'empleado' && isSuperAdmin ? <select aria-label={`Área de ${account.name}`} value={account.area || ''} onChange={(event) => changeArea(account, event.target.value)}><option value="" disabled>Sin área</option>{areas.map((area) => <option key={area}>{area}</option>)}</select> : account.area || '—'}</td><td>{tasks.filter((task) => task.assignedUserId === account.id && task.status !== 'Completada' && task.reservationStatus === 'Confirmada').length}</td><td>{tasks.filter((task) => task.assignedUserId === account.id && task.status === 'Completada').length}</td><td>{account.active ? 'Activo' : 'Inactivo'}</td>
          {isSuperAdmin && <td><button className="button button-quiet" disabled={account.id === user.id} onClick={() => changeActive(account)}>{account.active ? 'Desactivar' : 'Activar'}</button></td>}
        </tr>)}</tbody></table></div>}
    </section>
  </>;
}

export default UsersPage;
