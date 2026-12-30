import React, { useState } from 'react';
import Icon from '../ui/Icon';
import { navigationFor } from './Sidebar';

function Topbar({ activePage, user, onOpenNav, notifications = [], onReadNotification }) {
  const [open, setOpen] = useState(false);
  const pageTitle = navigationFor(user.role).find((item) => item.id === activePage)?.label || 'Inicio';
  const today = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  const openNotification = (notification) => {
    setOpen(false);
    onReadNotification(notification);
  };

  return <header className="topbar">
    <button className="mobile-menu-button" aria-label="Abrir navegación" onClick={onOpenNav}><Icon name="menu" /></button>
    <div className="breadcrumb"><span>GastroGest</span><Icon name="arrow" size={14} /><strong>{pageTitle}</strong></div>
    <div className="topbar-right">
      <span className="today-label"><Icon name="clock" size={16} />{today}</span>
      <div className="notification-anchor">
        <button type="button" className="icon-button notification-bell" aria-label="Notificaciones" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="bell" size={19} />
          {notifications.some((item) => !item.readAt) && <span className="notification-dot" />}
        </button>
        {open && <div className="notification-popover">
          <strong>Notificaciones</strong>
          {notifications.length ? notifications.map((item) => <button
            type="button"
            className={`notification-entry ${item.readAt ? '' : 'unread'}`}
            key={item.id}
            onClick={() => openNotification(item)}
          >
            <b>{item.title}</b><span>{item.message}</span>
          </button>) : <p>No tienes novedades por ahora.</p>}
        </div>}
      </div>
      <div className="avatar avatar-small">{user.name[0]}</div>
    </div>
  </header>;
}
export default Topbar;
