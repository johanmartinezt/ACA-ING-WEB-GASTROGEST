import React from 'react';
import Icon from '../ui/Icon';

const NAV_ITEMS = [
  { id: 'inicio', label: 'Inicio', icon: 'home' },
  { id: 'reservas', label: 'Reservas', icon: 'calendar' },
  { id: 'tareas', label: 'Tareas', icon: 'check' },
  { id: 'menu', label: 'Menú', icon: 'menu' },
];

function Sidebar({ activePage, tasks, mobileNavOpen, onNavigate, onClose }) {
  const openTaskCount = tasks.filter((task) => task.status !== 'Completada').length;
  return <>
    <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><div className="brand-mark"><Icon name="leaf" size={22} /></div><div><strong>GastroGest</strong><span>OPERACIÓN DEL GASTROBAR</span></div></div>
      <div className="nav-caption">GESTIÓN</div>
      <nav className="main-nav" aria-label="Navegación principal">
        {NAV_ITEMS.map((item) => <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => onNavigate(item.id)}><Icon name={item.icon} /><span>{item.label}</span>{item.id === 'tareas' && openTaskCount > 0 && <small>{openTaskCount}</small>}</button>)}
      </nav>
      <div className="sidebar-note"><span className="note-icon"><Icon name="spark" size={18} /></span><div><strong>Organización simple</strong><p>Reservas y preparativos en un solo lugar.</p></div></div>
      <div className="sidebar-bottom"><span className="avatar">G</span><div><strong>Equipo del gastrobar</strong><span>Espacio de trabajo</span></div></div>
    </aside>
    {mobileNavOpen && <button className="mobile-scrim" aria-label="Cerrar navegación" onClick={onClose} />}
  </>;
}

export { NAV_ITEMS };
export default Sidebar;
