import React, { useState } from 'react';
import { api } from '../../api';
import Icon from '../../components/ui/Icon';
import { PageHeading } from '../../components/ui/Shared';
import { todayBusinessDate } from '../reservations/options';

const roleNames = {
  empleado: 'Empleado', administrador: 'Administrador', superadmin: 'Superadministrador',
};

const profileForm = (user) => ({
  name: user.name || '', email: user.email || '', phone: user.phone || '',
  documentType: user.documentType || '', documentNumber: user.documentNumber || '',
  birthDate: user.birthDate || '', address: user.address || '',
  confirmEmail: '', currentPassword: '',
});

function AccountPage({ user, onUpdated }) {
  const [form, setForm] = useState(() => profileForm(user));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const isClient = user.role === 'cliente';
  const emailChanged = form.email.trim().toLowerCase() !== user.email;
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const updated = await api.updateProfile(form);
      onUpdated(updated);
      setForm(profileForm(updated));
      setMessage('Datos personales actualizados.');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading eyebrow="PERFIL" title="Mi cuenta" description="Revisa tus datos de contacto y mantén actualizada tu información." />
    <div className="account-layout">
      <section className="panel account-panel" aria-labelledby="account-profile-title">
        <div className="account-panel-heading">
          <span className="account-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
          <div><span className="account-eyebrow">TU PERFIL</span><h2 id="account-profile-title">{user.name}</h2><p>{user.email}</p></div>
        </div>
        <div className="account-form-heading"><div><h3>Datos personales</h3><p>Estos datos identifican tu cuenta y facilitan el contacto sobre tus reservas.</p></div><span className="account-ready-badge">Editable</span></div>
        <form className="account-form" onSubmit={save}>
          <label>Nombre completo *<input required maxLength="120" autoComplete="name" value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label>Teléfono *<input required type="tel" maxLength="30" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="account-form-wide">Correo de acceso *<input required type="email" maxLength="255" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
          {emailChanged && <div className="account-email-check account-form-wide">
            <p>El correo nuevo será tu usuario de acceso. Confírmalo e ingresa tu contraseña actual antes de guardar.</p>
            <label>Confirmar correo nuevo *<input required type="email" maxLength="255" autoComplete="off" value={form.confirmEmail} onChange={(event) => update('confirmEmail', event.target.value)} /></label>
            <label>Contraseña actual *<input required type="password" autoComplete="current-password" value={form.currentPassword} onChange={(event) => update('currentPassword', event.target.value)} /></label>
          </div>}
          {isClient ? <>
            <div className="account-form-divider account-form-wide">Identificación y contacto</div>
            <label>Tipo de documento *<select required value={form.documentType} onChange={(event) => update('documentType', event.target.value)}><option value="">Selecciona una opción</option><option value="CC">Cédula de ciudadanía</option><option value="CE">Cédula de extranjería</option><option value="TI">Tarjeta de identidad</option><option value="Pasaporte">Pasaporte</option><option value="PPT">Permiso por protección temporal</option></select></label>
            <label>Número de documento *<input required minLength="5" maxLength="30" value={form.documentNumber} onChange={(event) => update('documentNumber', event.target.value)} /></label>
            <label>Fecha de nacimiento <span className="auth-optional">Opcional</span><input type="date" max={todayBusinessDate()} value={form.birthDate} onChange={(event) => update('birthDate', event.target.value)} /></label>
            <label>Dirección <span className="auth-optional">Opcional</span><input maxLength="255" autoComplete="street-address" value={form.address} onChange={(event) => update('address', event.target.value)} /></label>
          </> : <div className="account-form-divider account-form-wide">{roleNames[user.role]}</div>}
          {error && <p className="form-error account-form-wide" role="alert">{error}</p>}
          {message && <p className="form-success account-form-wide" role="status">{message}</p>}
          <div className="account-form-actions account-form-wide"><button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Guardando...' : 'Guardar cambios'}</button></div>
        </form>
        {isClient && <p className="account-help">Las reservas existentes conservan los datos de contacto con que se registraron. Las nuevas reservas usarán tu perfil actualizado.</p>}
      </section>

      <aside className="account-services" aria-labelledby="account-services-title">
        <div className="account-services-heading"><span className="account-eyebrow">CONFIGURACIÓN</span><h2 id="account-services-title">Más opciones para tu cuenta</h2><p>La gestión de acceso y pagos está prevista para una versión posterior.</p></div>
        <div className="account-services-grid">
          <article className="panel account-service"><span className="account-service-icon"><Icon name="check" size={20} /></span><div><h3>Seguridad de la cuenta</h3><p>El cambio y la recuperación de contraseña requerirán verificación por correo.</p></div><span className="account-service-status">No disponible</span></article>
          {isClient && <article className="panel account-service"><span className="account-service-icon"><Icon name="menu" size={20} /></span><div><h3>Métodos de pago</h3><p>Gestionar opciones de pago para futuras reservas y consumos.</p></div><span className="account-service-status">No disponible</span></article>}
        </div>
        <p className="account-scope-note">En esta versión no se cambian contraseñas, no se envían correos de verificación y no se almacenan métodos de pago.</p>
      </aside>
    </div>
  </>;
}

export default AccountPage;
