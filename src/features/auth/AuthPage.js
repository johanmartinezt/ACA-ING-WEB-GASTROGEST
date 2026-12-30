import React, { useState } from 'react';
import { api } from '../../api';
import MenuPage from '../menu/MenuPage';
import { todayBusinessDate } from '../reservations/options';

function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [showCatalog, setShowCatalog] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', documentType: '', documentNumber: '', birthDate: '', address: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (mode === 'register' && form.password !== form.confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const user = mode === 'register' ? await api.register(form) : await api.login(form);
      onAuthenticated(user);
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  if (showCatalog) {
    return <div className="public-page">
      <button className="button button-secondary" onClick={() => setShowCatalog(false)}>Volver al acceso</button>
      <MenuPage />
    </div>;
  }

  return <div className="auth-page">
    <section className={`auth-panel ${mode === 'register' ? 'auth-panel-register' : ''}`}>
      <div className="brand-lockup"><div className="brand-mark">G</div><div><strong>GastroGest</strong><span>RESERVAS DEL GASTROBAR</span></div></div>
      <h1>{mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido'}</h1>
      <p>{mode === 'register' ? 'Regístrate para solicitar mesas y eventos.' : 'Ingresa para consultar y gestionar tus reservas.'}</p>
      <form onSubmit={submit} className={`auth-form ${mode === 'register' ? 'auth-register-form' : ''}`}>
        {mode === 'register' && <>
          <div className="auth-section-label">Datos de contacto</div>
          <label>Nombre completo *<input required value={form.name} onChange={(event) => update('name', event.target.value)} maxLength="120" autoComplete="name" /></label>
        </>}
        <label>Correo electrónico *<input required type="email" value={form.email} onChange={(event) => update('email', event.target.value)} autoComplete="email" maxLength="255" /></label>
        {mode === 'register' && <>
          <label>Teléfono *<input required type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} maxLength="30" autoComplete="tel" /></label>
          <div className="auth-section-label">Identificación</div>
          <label>Tipo de documento *<select required value={form.documentType} onChange={(event) => update('documentType', event.target.value)}><option value="">Selecciona una opción</option><option value="CC">Cédula de ciudadanía</option><option value="CE">Cédula de extranjería</option><option value="TI">Tarjeta de identidad</option><option value="Pasaporte">Pasaporte</option><option value="PPT">Permiso por protección temporal</option></select></label>
          <label>Número de documento *<input required value={form.documentNumber} onChange={(event) => update('documentNumber', event.target.value)} minLength="5" maxLength="30" autoComplete="off" /></label>
          <label>Fecha de nacimiento <span className="auth-optional">Opcional</span><input type="date" max={todayBusinessDate()} value={form.birthDate} onChange={(event) => update('birthDate', event.target.value)} /></label>
          <label>Dirección <span className="auth-optional">Opcional</span><input value={form.address} onChange={(event) => update('address', event.target.value)} maxLength="255" autoComplete="street-address" /></label>
          <div className="auth-section-label">Acceso</div>
        </>}
        <label>Contraseña *<input required type="password" minLength={mode === 'register' ? 8 : undefined} maxLength={mode === 'register' ? 72 : undefined} value={form.password} onChange={(event) => update('password', event.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
        {mode === 'register' && <label>Confirmar contraseña *<input required type="password" minLength="8" maxLength="72" value={form.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} autoComplete="new-password" /></label>}
        {error && <div className="form-error auth-form-wide" role="alert">{error}</div>}
        <button className="button button-primary auth-form-wide" disabled={busy} type="submit">{busy ? 'Un momento...' : mode === 'register' ? 'Crear cuenta' : 'Ingresar'}</button>
      </form>
      <div className="auth-links">
        <button className="text-button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Crear cuenta de cliente' : 'Ya tengo cuenta'}</button>
        <button className="text-button" onClick={() => setShowCatalog(true)}>Consultar el menú</button>
      </div>
    </section>
  </div>;
}

export default AuthPage;
