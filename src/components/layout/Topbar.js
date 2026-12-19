import React from 'react';
import Icon from '../ui/Icon';
import { NAV_ITEMS } from './Sidebar';

function Topbar({ activePage, onOpenNav }) {
  const pageTitle = NAV_ITEMS.find((item) => item.id === activePage)?.label || 'Inicio';
  const today = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return <header className="topbar">
    <button className="mobile-menu-button" aria-label="Abrir navegación" onClick={onOpenNav}><Icon name="menu" /></button>
    <div className="breadcrumb"><span>GastroGest</span><Icon name="arrow" size={14} /><strong>{pageTitle}</strong></div>
    <div className="topbar-right"><span className="today-label"><Icon name="clock" size={16} />{today}</span><div className="avatar avatar-small">G</div></div>
  </header>;
}
export default Topbar;
