import React, { useState } from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState, StatusBadge, formatDate, Field, Modal } from '../../components/ui/Shared';

function TasksPage({ tasks, reservations, user, users, onRefresh, onNew, onEdit, onStatus, onDelete, onReassign, onRequestCompletion, onReviewCompletion, onReservationDetail }) {
  const [filter, setFilter] = useState('Todas');
  const [responsible, setResponsible] = useState('');
  const [assignmentError, setAssignmentError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const manager = ['administrador', 'superadmin'].includes(user.role);
  const filtered = tasks.filter((task) =>
    (filter === 'Todas' || task.status === filter) &&
    task.responsible.toLowerCase().includes(responsible.trim().toLowerCase()));
  const awaitingReview = tasks.filter((task) => task.completionRequested && task.status !== 'Completada');
  const operationalTasks = tasks.filter((task) =>
    ['cocina', 'servicio'].includes(task.taskKind) && task.reservationStatus === 'Confirmada')
    .sort((first, second) => {
      const a = reservations.find((item) => item.id === first.reservationId);
      const b = reservations.find((item) => item.id === second.reservationId);
      return `${a?.date || ''} ${a?.time || ''}`.localeCompare(`${b?.date || ''} ${b?.time || ''}`);
    });
  const unassigned = tasks.filter((task) => task.taskKind && !task.assignedUserId && task.status !== 'Completada' &&
    reservations.some((reservation) => reservation.id === task.reservationId && reservation.status === 'Confirmada'));
  const unassignedManual = tasks.filter((task) => !task.taskKind && !task.assignedUserId && task.status !== 'Completada' &&
    reservations.some((reservation) => reservation.id === task.reservationId && ['Pendiente', 'Confirmada'].includes(reservation.status)));
  const areasByKind = {
    cocina: ['Cocina'], servicio: ['General', 'Servicio de mesa'],
    decoracion: ['Decoración'], coordinacion: ['General'],
  };

  async function reassign(task, userId) {
    if (!userId) return;
    setAssignmentError(await onReassign(task.id, userId));
  }
  return <>
    <PageHeading eyebrow="OPERACIÓN" title={manager ? 'Tareas' : 'Mis tareas'} description={manager ? 'Coordina los preparativos vinculados a cada reserva.' : 'Consulta tus tareas y solicita la revisión cuando termines.'} action={manager && <button className="button button-primary" onClick={onNew} disabled={!reservations.some((item) => item.status !== 'Cancelada' && item.status !== 'No asistió')}><Icon name="plus" size={18} />Nueva tarea</button>} />
    <div className="filter-row"><button type="button" className="button button-quiet" onClick={() => onRefresh().then(() => setRefreshError('')).catch((issue) => setRefreshError(issue.message))}>Actualizar datos</button></div>
    {refreshError && <p className="form-error" role="alert">{refreshError}</p>}
    {!manager && operationalTasks.length > 0 && <section className="panel table-panel">
      <h2>Pedidos anticipados de mis reservas</h2>
      {operationalTasks.map((task) => {
        const reservation = reservations.find((item) => item.id === task.reservationId);
        return <div className="filter-row" key={task.id}>
          <span><strong>{formatDate(reservation?.date)} {reservation?.time} · {reservation?.name}</strong><br />{task.title}: {reservation?.menuItems?.length ? reservation.menuItems.map((item) => `${item.quantity} × ${item.name}`).join(', ') : 'El pedido se define en el establecimiento'}{reservation?.menuItems?.some((item) => item.reviewReason) && <strong className="form-error"> · Producto por revisar con administración</strong>}</span>
          <button type="button" className="button button-quiet" onClick={() => onReservationDetail(task.reservationId)}>Ver reserva</button>
        </div>;
      })}
    </section>}
    {manager && awaitingReview.length > 0 && <section className="panel table-panel">
      <h2>Finalizaciones por revisar · {awaitingReview.length}</h2>
      {awaitingReview.map((task) => {
        const reservation = reservations.find((item) => item.id === task.reservationId);
        return <div className="filter-row" key={task.id}>
          <span><strong>{task.title}</strong> · {reservation?.name || 'Reserva'} · {formatDate(reservation?.date)}</span>
          <button type="button" className="button button-primary" onClick={() => onReviewCompletion(task.id, true)}>Confirmar tarea</button>
          <button type="button" className="button button-quiet" onClick={() => onReviewCompletion(task.id, false)}>Devolver</button>
        </div>;
      })}
    </section>}
    {manager && unassigned.length > 0 && <section className="panel table-panel">
      <h2>Reservas que requieren atención · {unassigned.length} tareas sin asignar</h2>
      <p>Estas reservas tienen responsable operativo, pero les falta personal de un área obligatoria.</p>
      {assignmentError && <p className="form-error" role="alert">{assignmentError}</p>}
      {unassigned.map((task) => {
        const reservation = reservations.find((item) => item.id === task.reservationId);
        return <div className="filter-row" key={task.id}>
          <strong>{reservation?.name || 'Reserva'} · {task.title} · Responsable operativo: {reservation?.ownerName || 'Sin asignar'}</strong>
          <select aria-label={`Asignar ${task.title}`} value="" onChange={(event) => reassign(task, event.target.value)}>
            <option value="">Asignar empleado</option>
            {users.filter((employee) => employee.role === 'empleado' && employee.active && areasByKind[task.taskKind]?.includes(employee.area)).map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.area}</option>)}
          </select>
        </div>;
      })}
    </section>}
    {manager && unassignedManual.length > 0 && <section className="panel table-panel">
      <h2>Tareas manuales sin empleado · {unassignedManual.length}</h2>
      <p>Estas tareas anteriores guardaron un nombre, pero no una cuenta asignada. Asígnalas para que el empleado pueda verlas.</p>
      {unassignedManual.map((task) => <div className="filter-row" key={task.id}>
        <span><strong>{task.title}</strong> · {task.responsible}</span>
        <button type="button" className="button button-quiet" onClick={() => onEdit(task)}>Asignar empleado</button>
      </div>)}
    </section>}
    {manager && !reservations.some((item) =>
  item.status !== 'Cancelada' && item.status !== 'No asistió') &&  <div className="inline-notice"><Icon name="calendar" size={18} />Para crear una tarea, primero registra una reserva activa.</div>}
    <section className="panel task-board"><div className="filter-row task-filter"><div className="panel-heading-inline"><h2>Lista de tareas</h2><span>{filtered.length} en total</span></div><input aria-label="Filtrar por responsable" placeholder="Buscar responsable" value={responsible} onChange={(event) => setResponsible(event.target.value)} /><select aria-label="Filtrar tareas por estado" value={filter} onChange={(e) => setFilter(e.target.value)}><option>Todas</option><option>Pendiente</option><option>En proceso</option><option>Completada</option></select><button type="button" className="button button-quiet" onClick={() => { setFilter('Todas'); setResponsible(''); }}>Limpiar filtros</button></div>
      {filtered.length === 0 ? <EmptyState icon="check" title={tasks.length ? 'No hay tareas con ese estado' : 'Aún no hay tareas'} description={tasks.length ? 'Elige otro estado para ver más resultados.' : 'Crea tareas asociadas a una reserva para coordinar su preparación.'} /> : <div className="task-list">{filtered.map((task) => {
        const reservation = reservations.find((item) => item.id === task.reservationId);
        return <article className="task-card" key={task.id}>
          <div className="task-card-title"><div><h3>{task.title}</h3><p>{reservation ? `${reservation.name} · ${reservation.type} · ${formatDate(reservation.date)} ${reservation.time}` : 'Reserva no disponible'}</p>{reservation && ['cocina', 'servicio'].includes(task.taskKind) && <p>Productos anticipados: {reservation.menuItems?.length ? reservation.menuItems.map((item) => `${item.quantity} × ${item.name}`).join(', ') : 'Se definen en el establecimiento'}</p>}{reservation?.menuItems?.some((item) => item.reviewReason) && <p className="form-error" role="alert">Producto no disponible: avisa a administración antes de prepararlo.</p>}{reservation && <button type="button" className="button button-quiet" onClick={() => onReservationDetail(reservation.id)}>Ver reserva</button>}</div></div>
          <div className="task-card-meta"><span><Icon name="users" size={15} />{task.responsible}</span><StatusBadge status={task.status} />
            {task.completionRequested && task.status !== 'Completada' && <span>En revisión</span>}
            {!manager && task.status !== 'Completada' && !task.completionRequested && task.reservationStatus === 'Confirmada' && <label><input type="checkbox" checked={false} onChange={() => onRequestCompletion(task.id)} /> Solicitar finalización</label>}
            {!manager && task.status === 'Completada' && <label><input type="checkbox" checked readOnly disabled /> Confirmada por administración</label>}
            {manager && !task.taskKind && <select aria-label={`Estado de ${task.title}`} value={task.status} onChange={(event) => onStatus(task.id, event.target.value)}><option>Pendiente</option><option>En proceso</option><option>Completada</option></select>}
            {manager && !task.taskKind && <><button className="icon-button small" aria-label="Editar tarea" onClick={() => onEdit(task)}><Icon name="edit" size={16} /></button><button className="icon-button small danger" aria-label="Eliminar tarea" onClick={() => onDelete(task.id)}><Icon name="trash" size={16} /></button></>}
            {manager && task.taskKind && <select aria-label={`Reasignar ${task.title}`} value="" onChange={(event) => reassign(task, event.target.value)}><option value="">Reasignar</option>{users.filter((employee) => employee.role === 'empleado' && employee.active && areasByKind[task.taskKind]?.includes(employee.area)).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>}
          </div>
        </article>;
      })}</div>}
    </section>
  </>;
}
function TaskModal({ value, reservations, users, onClose, onSave }) {
  const [form, setForm] = useState({ ...value }); const [error, setError] = useState(''); const update = (key, val) => setForm((current) => ({ ...current, [key]: val }));
  return <Modal title={form.id ? 'Editar tarea' : 'Nueva tarea'} subtitle="Asigna un preparativo a una reserva." onClose={onClose}><form className="form-grid" onSubmit={async (e) => { e.preventDefault(); setError(await onSave(form)); }}>
    <Field label="Reserva asociada" wide required><select required value={form.reservationId} onChange={(e) => update('reservationId', e.target.value)}><option value="">Selecciona una reserva</option>{reservations.map((item) => <option value={item.id} key={item.id}>{formatDate(item.date)} · {item.name} · {item.type}</option>)}</select></Field>
    <Field label="Tarea" wide required><input required value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="Ej. Preparar las mesas" /></Field>
    <Field label="Empleado responsable" wide required><select required value={form.assignedUserId || ''} onChange={(e) => update('assignedUserId', e.target.value)}><option value="">Selecciona un empleado activo</option>{users.filter((person) => person.role === 'empleado' && person.active).map((person) => <option key={person.id} value={person.id}>{person.name} · {person.area}</option>)}</select></Field>
    {form.id && <Field label="Estado"><select value={form.status} onChange={(e) => update('status', e.target.value)}><option>Pendiente</option><option>En proceso</option><option>Completada</option></select></Field>}
    {error && <div className="form-error form-span" role="alert">{error}</div>}
    <div className="modal-actions form-span"><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button type="submit" className="button button-primary">Guardar tarea</button></div>
  </form></Modal>;
}

export default TasksPage;
export { TaskModal };
