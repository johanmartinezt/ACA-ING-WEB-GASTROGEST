import React, { useState } from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState, StatusBadge, formatDate, Field, Modal } from '../../components/ui/Shared';

function TasksPage({ tasks, reservations, onNew, onEdit, onStatus, onDelete }) {
  const [filter, setFilter] = useState('Todas');
  const filtered = tasks.filter((task) => filter === 'Todas' || task.status === filter);
  return <>
    <PageHeading eyebrow="OPERACIÓN" title="Tareas" description="Coordina los preparativos vinculados a cada reserva." action={<button className="button button-primary" onClick={onNew} disabled={!reservations.some((item) => item.status !== 'Cancelada' && item.status !== 'No asistió')}><Icon name="plus" size={18} />Nueva tarea</button>} />
    {!reservations.some((item) =>
  item.status !== 'Cancelada' && item.status !== 'No asistió') &&  <div className="inline-notice"><Icon name="calendar" size={18} />Para crear una tarea, primero registra una reserva activa.</div>}
    <section className="panel task-board"><div className="filter-row task-filter"><div className="panel-heading-inline"><h2>Lista de tareas</h2><span>{filtered.length} en total</span></div><select aria-label="Filtrar tareas" value={filter} onChange={(e) => setFilter(e.target.value)}><option>Todas</option><option>Pendiente</option><option>En proceso</option><option>Completada</option></select></div>
      {filtered.length === 0 ? <EmptyState icon="check" title={tasks.length ? 'No hay tareas con ese estado' : 'Aún no hay tareas'} description={tasks.length ? 'Elige otro estado para ver más resultados.' : 'Crea tareas asociadas a una reserva para coordinar su preparación.'} /> : <div className="task-list">{filtered.map((task) => { const reservation = reservations.find((item) => item.id === task.reservationId); return <article className="task-card" key={task.id}><div className="task-card-title"><span className={`task-check ${task.status === 'Completada' ? 'checked' : ''}`} onClick={() => onStatus(task.id, task.status === 'Completada' ? 'Pendiente' : 'Completada')} role="button" tabIndex="0" aria-label="Cambiar estado de tarea" /> <div><h3>{task.title}</h3><p>{reservation ? `${reservation.name} · ${reservation.type}` : 'Reserva no disponible'}</p></div></div><div className="task-card-meta"><span><Icon name="users" size={15} />{task.responsible || 'Sin responsable'}</span><StatusBadge status={task.status} /><select aria-label={`Estado de ${task.title}`} value={task.status} onChange={(e) => onStatus(task.id, e.target.value)}><option>Pendiente</option><option>En proceso</option><option>Completada</option></select><button className="icon-button small" aria-label="Editar tarea" onClick={() => onEdit(task)}><Icon name="edit" size={16} /></button><button className="icon-button small danger" aria-label="Eliminar tarea" onClick={() => onDelete(task.id)}><Icon name="trash" size={16} /></button></div></article>; })}</div>}
    </section>
  </>;
}
function TaskModal({ value, reservations, onClose, onSave }) {
  const [form, setForm] = useState({ ...value }); const [error, setError] = useState(''); const update = (key, val) => setForm((current) => ({ ...current, [key]: val }));
  return <Modal title={form.id ? 'Editar tarea' : 'Nueva tarea'} subtitle="Asigna un preparativo a una reserva." onClose={onClose}><form className="form-grid" onSubmit={async (e) => { e.preventDefault(); setError(await onSave(form)); }}>
    <Field label="Reserva asociada" wide required><select required value={form.reservationId} onChange={(e) => update('reservationId', e.target.value)}><option value="">Selecciona una reserva</option>{reservations.map((item) => <option value={item.id} key={item.id}>{formatDate(item.date)} · {item.name} · {item.type}</option>)}</select></Field>
    <Field label="Tarea" wide required><input required value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="Ej. Preparar las mesas" /></Field>
    <Field label="Responsable" wide required><input required value={form.responsible} onChange={(e) => update('responsible', e.target.value)} placeholder="Nombre de quien la realizará" /></Field>
    {form.id && <Field label="Estado"><select value={form.status} onChange={(e) => update('status', e.target.value)}><option>Pendiente</option><option>En proceso</option><option>Completada</option></select></Field>}
    {error && <div className="form-error form-span" role="alert">{error}</div>}
    <div className="modal-actions form-span"><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button type="submit" className="button button-primary">Guardar tarea</button></div>
  </form></Modal>;
}

export default TasksPage;
export { TaskModal };
