import React, { useState } from 'react';
import { api } from '../../api';
import { PageHeading } from '../../components/ui/Shared';

const roleNames = {
  cliente: 'Cliente', empleado: 'Empleado',
  administrador: 'Administrador', superadmin: 'Superadministrador',
};

function AccountPage({ user }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function changePassword(event) {
    event.preventDefault();
    setMessage('');
    if (form.newPassword !== form.confirmation) {
      setMessage('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirmation: '' });
      setMessage('Contraseña actualizada. Úsala en tu próximo inicio de sesión.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading eyebrow="PERFIL" title="Mi cuenta" description="Consulta los datos asociados a tu acceso a GastroGest." />
    <section className="panel account-panel">
      <div className="account-panel-heading">
        <span className="account-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
        <div><h2>{user.name}</h2><p>{roleNames[user.role]}</p></div>
      </div>
      <dl className="detail-grid">
        <div><dt>Nombre</dt><dd>{user.name}</dd></div>
        <div><dt>Correo</dt><dd>{user.email}</dd></div>
        <div><dt>Rol</dt><dd>{roleNames[user.role]}</dd></div>
        <div><dt>Teléfono</dt><dd>{user.phone || 'No registrado'}</dd></div>
      </dl>
      <p className="account-help">{user.role === 'cliente'
        ? 'Esta cuenta te permite consultar tus reservas y solicitar nuevas mesas o eventos.'
        : 'Para actualizar los datos de una cuenta interna, contacta al superadministrador.'}</p>
      <details className="account-security">
        <summary>Seguridad de la cuenta</summary>
        <p>Cambia tu contraseña inicial o actual cuando lo necesites.</p>
        <form className="auth-form" onSubmit={changePassword}>
          <label>Contraseña actual<input required type="password" autoComplete="current-password" value={form.currentPassword} onChange={(event) => setForm((current) => ({ ...current, currentPassword: event.target.value }))} /></label>
          <label>Nueva contraseña<input required type="password" minLength="8" maxLength="72" autoComplete="new-password" value={form.newPassword} onChange={(event) => setForm((current) => ({ ...current, newPassword: event.target.value }))} /></label>
          <label>Confirmar nueva contraseña<input required type="password" minLength="8" maxLength="72" autoComplete="new-password" value={form.confirmation} onChange={(event) => setForm((current) => ({ ...current, confirmation: event.target.value }))} /></label>
          {message && <p role="status" className="account-security-message">{message}</p>}
          <button className="button button-primary" disabled={busy}>{busy ? 'Guardando...' : 'Actualizar contraseña'}</button>
        </form>
      </details>
    </section>
  </>;
}

export default AccountPage;
