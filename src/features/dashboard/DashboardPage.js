import React, { useState } from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, StatCard, EmptyState, StatusBadge } from '../../components/ui/Shared';
import { todayBusinessDate } from '../reservations/options';

function Dashboard({ reservations, tasks, users, user, onNavigate, onRefresh, onReservationDetail, onNewReservation }) {
  const [date, setDate] = useState(todayBusinessDate());
  const [refreshError, setRefreshError] = useState('');
  const staff = user.role !== 'cliente';
  const canCreateReservation = ['cliente', 'superadmin'].includes(user.role);
  const selectedReservations = reservations.filter((item) => item.date === date && item.status !== 'Cancelada' && item.status !== 'No asistió');
  const openTasks = tasks.filter((task) => task.status !== 'Completada' &&
    (user.role !== 'empleado' || task.assignedUserId === user.id) &&
    reservations.some((reservation) => reservation.id === task.reservationId && reservation.status === 'Confirmada'));
  const employeeCount = users.filter((item) => item.role === 'empleado' && item.active).length;
  const unattended = tasks.filter((task) => task.taskKind && !task.assignedUserId && task.status !== 'Completada' &&
    reservations.some((reservation) => reservation.id === task.reservationId && reservation.status === 'Confirmada'));
  const menuAlerts = reservations.filter((reservation) =>
    reservation.date >= todayBusinessDate() && ['Pendiente', 'Confirmada'].includes(reservation.status) &&
    reservation.menuItems?.some((item) => item.reviewReason));
  return <>
    <PageHeading eyebrow="RESUMEN" title={`Hola, ${user.name}`} description={staff ? 'Revisa las reservas y preparativos del gastrobar.' : 'Consulta tus reservas y planea tu próxima visita.'} action={canCreateReservation && <button className="button button-primary" onClick={onNewReservation}><Icon name="plus" size={18} />Nueva reserva</button>} />
    <div className="filter-row"><label className="dashboard-date">Fecha del panel <input aria-label="Fecha del panel" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><button type="button" className="button button-quiet" onClick={() => onRefresh().then(() => setRefreshError('')).catch((issue) => setRefreshError(issue.message))}>Actualizar datos</button></div>
    {refreshError && <p className="form-error" role="alert">{refreshError}</p>}
    <section className="stats-grid"><StatCard icon="calendar" label="Reservas en la fecha" value={selectedReservations.length} note="Mesa y salón de eventos" tone="gold" context="Fecha elegida" />{staff && <StatCard icon="check" label="Tareas pendientes" value={openTasks.length} note="Por preparar o completar" tone="sage" context="Equipo" />}<StatCard icon="chair" label="Eventos" value={selectedReservations.filter((item) => item.type === 'Salón de eventos').length} note="En el salón" tone="clay" context="Fecha elegida" />{['administrador', 'superadmin'].includes(user.role) && <StatCard icon="users" label="Empleados activos" value={employeeCount} note="Personal registrado" tone="sage" context="Equipo" />}</section>
    {['administrador', 'superadmin'].includes(user.role) && unattended.length > 0 && <section className="panel table-panel"><h2>Reservas que requieren atención</h2><p>{unattended.length} tareas obligatorias sin responsable. Estas reservas tienen un administrador responsable, pero necesitan personal operativo.</p><button className="button button-primary" onClick={() => onNavigate('tareas')}>Revisar asignaciones</button></section>}
    {['administrador', 'superadmin'].includes(user.role) && menuAlerts.length > 0 && <section className="panel table-panel">
      <h2>Productos que requieren revisión · {menuAlerts.length} reservas</h2>
      <p>Un producto solicitado cambió de disponibilidad. Revisa cada reserva y acuerda una alternativa con el cliente.</p>
      {menuAlerts.map((reservation) => <div className="filter-row" key={reservation.id}>
        <span><strong>{reservation.name}</strong> · {reservation.date} · {reservation.menuItems.filter((item) => item.reviewReason).map((item) => item.name).join(', ')}</span>
        <button type="button" className="button button-quiet" onClick={() => onReservationDetail(reservation.id)}>Ver reserva</button>
      </div>)}
    </section>}
    <section className="dashboard-grid">
      <article className="panel reservations-panel"><div className="panel-heading"><div><h2>Reservas de la fecha</h2><p>Agenda para el día seleccionado</p></div><button className="text-button" onClick={() => onNavigate('reservas')}>Ver reservas <Icon name="arrow" size={16} /></button></div>
        {selectedReservations.length === 0 ? <EmptyState icon="calendar" title="No hay reservas para esta fecha" description="Las reservas de esta fecha aparecerán en la agenda." action={canCreateReservation && <button className="button button-secondary" onClick={onNewReservation}><Icon name="plus" size={16} />Crear reserva</button>} /> : <div className="agenda-list">{selectedReservations.slice(0, 5).map((item) => <ReservationRow key={item.id} item={item} />)}</div>}
      </article>
      {staff && <article className="panel tasks-panel"><div className="panel-heading"><div><h2>Preparativos</h2><p>Tareas que requieren seguimiento</p></div><button className="icon-button" aria-label="Crear tarea" onClick={() => onNavigate('tareas')}><Icon name="arrow" size={18} /></button></div>
        {openTasks.length === 0 ? <EmptyState compact icon="check" title="Todo despejado" description="Las tareas asociadas a las reservas aparecerán aquí." /> : <div className="task-preview-list">{openTasks.slice(0, 5).map((task) => <div className="task-preview" key={task.id}><span className="task-check" /><div><strong>{task.title}</strong><span>{task.responsible || 'Sin responsable'}</span></div><StatusBadge status={task.status} /></div>)}</div>}
      </article>}
    </section>
    {staff && <div className="welcome-strip"><div className="welcome-icon"><Icon name="spark" size={24} /></div><div><strong>Preparativos de cada reserva</strong><p>Consulta las tareas asignadas automáticamente y revisa las que aún necesitan responsable.</p></div><button className="text-button" onClick={() => onNavigate('tareas')}>Ir a tareas <Icon name="arrow" size={16} /></button></div>}
  </>;
}

function ReservationRow({ item }) {
  return (
    <div className="agenda-row">
      <div className="agenda-time">{item.time}</div>
      <div className="agenda-marker" />
      <div className="agenda-main">
        <strong>{item.name}</strong>
        <span>{item.type} · {item.resource} · {item.guests} personas</span>
      </div>
      <StatusBadge status={item.status} />
    </div>
  );
}

export default Dashboard;
