import React from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, StatCard, EmptyState, StatusBadge } from '../../components/ui/Shared';

function Dashboard({ reservations, tasks, onNavigate, onNewReservation }) {
  const today = new Date().toISOString().slice(0, 10);
  const todayReservations = reservations.filter((item) => item.date === today && item.status !== 'Cancelada');
  const openTasks = tasks.filter((task) => task.status !== 'Completada');
  return <>
    <PageHeading eyebrow="RESUMEN DEL DÍA" title="Buenos días" description="Aquí puedes revisar las reservas y preparativos del gastrobar." action={<button className="button button-primary" onClick={onNewReservation}><Icon name="plus" size={18} />Nueva reserva</button>} />
    <section className="stats-grid"><StatCard icon="calendar" label="Reservas de hoy" value={todayReservations.length} note="Mesa y salón de eventos" tone="gold" /><StatCard icon="check" label="Tareas pendientes" value={openTasks.length} note="Por preparar o completar" tone="sage" /><StatCard icon="chair" label="Eventos" value={todayReservations.filter((item) => item.type === 'Salón de eventos').length} note="En el salón hoy" tone="clay" /></section>
    <section className="dashboard-grid">
      <article className="panel reservations-panel"><div className="panel-heading"><div><h2>Próximas reservas</h2><p>Agenda de atención del día</p></div><button className="text-button" onClick={() => onNavigate('reservas')}>Ver reservas <Icon name="arrow" size={16} /></button></div>
        {todayReservations.length === 0 ? <EmptyState icon="calendar" title="No hay reservas para hoy" description="Cuando registres una reserva, aparecerá en esta agenda." action={<button className="button button-secondary" onClick={onNewReservation}><Icon name="plus" size={16} />Crear reserva</button>} /> : <div className="agenda-list">{todayReservations.slice(0, 5).map((item) => <ReservationRow key={item.id} item={item} />)}</div>}
      </article>
      <article className="panel tasks-panel"><div className="panel-heading"><div><h2>Preparativos</h2><p>Tareas que requieren seguimiento</p></div><button className="icon-button" aria-label="Crear tarea" onClick={() => onNavigate('tareas')}><Icon name="arrow" size={18} /></button></div>
        {openTasks.length === 0 ? <EmptyState compact icon="check" title="Todo despejado" description="Las tareas asociadas a las reservas aparecerán aquí." /> : <div className="task-preview-list">{openTasks.slice(0, 5).map((task) => <div className="task-preview" key={task.id}><span className="task-check" /><div><strong>{task.title}</strong><span>{task.responsible || 'Sin responsable'}</span></div><StatusBadge status={task.status} /></div>)}</div>}
      </article>
    </section>
    <div className="welcome-strip"><div className="welcome-icon"><Icon name="spark" size={24} /></div><div><strong>Una operación más ordenada empieza aquí</strong><p>Registra las reservas y asigna a cada una los preparativos que necesite.</p></div><button className="text-button" onClick={() => onNavigate('tareas')}>Ir a tareas <Icon name="arrow" size={16} /></button></div>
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
