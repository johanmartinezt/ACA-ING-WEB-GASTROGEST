import React, { useState } from 'react';
import { api } from '../../api';
import MenuPage from '../menu/MenuPage';

function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [showCatalog, setShowCatalog] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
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
    <section className="auth-panel">
      <div className="brand-lockup"><div className="brand-mark">G</div><div><strong>GastroGest</strong><span>RESERVAS DEL GASTROBAR</span></div></div>
      <h1>{mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido'}</h1>
      <p>{mode === 'register' ? 'Regístrate para solicitar mesas y eventos.' : 'Ingresa para consultar y gestionar tus reservas.'}</p>
      <form onSubmit={submit} className="auth-form">
        {mode === 'register' && <label>Nombre completo<input required value={form.name} onChange={(event) => update('name', event.target.value)} maxLength="120" /></label>}
        <label>Correo electrónico<input required type="email" value={form.email} onChange={(event) => update('email', event.target.value)} autoComplete="email" /></label>
        {mode === 'register' && <label>Teléfono<input required type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} maxLength="30" /></label>}
        <label>Contraseña<input required type="password" minLength={mode === 'register' ? 8 : undefined} value={form.password} onChange={(event) => update('password', event.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Un momento...' : mode === 'register' ? 'Crear cuenta' : 'Ingresar'}</button>
      </form>
      <div className="auth-links">
        <button className="text-button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Crear cuenta de cliente' : 'Ya tengo cuenta'}</button>
        <button className="text-button" onClick={() => setShowCatalog(true)}>Consultar el menú</button>
      </div>
    </section>
  </div>;
}

export default AuthPage;
