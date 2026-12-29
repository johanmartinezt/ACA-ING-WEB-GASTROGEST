import React from 'react';
import Icon from '../ui/Icon';

const baseItems = [
  { id: 'inicio', label: 'Inicio', icon: 'home' },
  { id: 'reservas', label: 'Reservas', icon: 'calendar' },
  { id: 'menu', label: 'Menú', icon: 'menu' },
  { id: 'cuenta', label: 'Mi cuenta', icon: 'users' },
];

const navigationFor = (role) => {
  const items = baseItems.filter((item) => role === 'cliente' ? item.id !== 'inicio' : item.id !== 'reservas');
  if (role !== 'cliente') items.splice(1, 0, { id: 'tareas', label: 'Tareas', icon: 'check' });
  if (['administrador', 'superadmin'].includes(role)) items.push({ id: 'usuarios', label: 'Usuarios', icon: 'users' });
  return items;
};

function Sidebar({ activePage, tasks, user, mobileNavOpen, onNavigate, onClose, onLogout }) {
  const openTaskCount = tasks.filter((task) => task.status !== 'Completada').length;
  const items = navigationFor(user.role);
  return <>
    <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><div className="brand-mark"><Icon name="leaf" size={22} /></div><div><strong>GastroGest</strong><span>OPERACIÓN DEL GASTROBAR</span></div></div>
      <div className="nav-caption">GESTIÓN</div>
      <nav className="main-nav" aria-label="Navegación principal">
        {items.map((item) => <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => onNavigate(item.id)}><Icon name={item.icon} /><span>{item.label}</span>{item.id === 'tareas' && openTaskCount > 0 && <small>{openTaskCount}</small>}</button>)}
      </nav>
      <div className="sidebar-note"><span className="note-icon"><Icon name="spark" size={18} /></span><div><strong>Organización simple</strong><p>Reservas y preparativos en un solo lugar.</p></div></div>
      <div className="sidebar-bottom"><span className="avatar">{user.name[0]}</span><div><strong>{user.name}</strong>{user.role !== 'cliente' && <span>{user.role}</span>}</div></div>
      <button className="sidebar-logout" onClick={onLogout}>Cerrar sesión</button>
    </aside>
    {mobileNavOpen && <button className="mobile-scrim" aria-label="Cerrar navegación" onClick={onClose} />}
  </>;
}

export { navigationFor };
export default Sidebar;
