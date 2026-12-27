import React, { useState } from 'react';
import { api } from '../../api';
import { PageHeading } from '../../components/ui/Shared';

const roleNames = {
  cliente: 'Cliente', empleado: 'Empleado',
  administrador: 'Administrador', superadmin: 'Superadministrador',
};

function AccountPage({ user }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await api.changePassword(form);
      setForm({ currentPassword: '', newPassword: '' });
      setMessage('Contraseña actualizada.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading eyebrow="PERFIL" title="Mi cuenta" description="Consulta tu información y cambia tu contraseña." />
    <section className="panel account-panel">
      <dl className="detail-grid">
        <div><dt>Nombre</dt><dd>{user.name}</dd></div>
        <div><dt>Correo</dt><dd>{user.email}</dd></div>
        <div><dt>Rol</dt><dd>{roleNames[user.role]}</dd></div>
        <div><dt>Teléfono</dt><dd>{user.phone || 'No registrado'}</dd></div>
      </dl>
      <h2>Cambiar contraseña</h2>
      <form className="auth-form" onSubmit={submit}>
        <label>Contraseña actual<input required type="password" value={form.currentPassword} onChange={(event) => setForm((current) => ({ ...current, currentPassword: event.target.value }))} autoComplete="current-password" /></label>
        <label>Nueva contraseña<input required type="password" minLength="8" value={form.newPassword} onChange={(event) => setForm((current) => ({ ...current, newPassword: event.target.value }))} autoComplete="new-password" /></label>
        {message && <p role="status">{message}</p>}
        <button className="button button-primary" disabled={busy}>Guardar contraseña</button>
      </form>
    </section>
  </>;
}

export default AccountPage;
