import React, { useState } from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState, StatusBadge, formatDate, Field, Modal } from '../../components/ui/Shared';
import CancellationApproval from '../cancellations/CancellationApproval';
import { currentBusinessTime, todayBusinessDate } from '../reservations/options';

function TasksPage({ tasks, reservations, cancellationRequests = [], changeRequests = [], user, onRefresh, onNew, onNewReservation, onRequestCompletion, onReservationDetail, onConfirm, onMarkAbsent, onApproveCancellation, onReviewChange }) {
  const [filter, setFilter] = useState('Todas');
  const [responsible, setResponsible] = useState('');
  const [reservationQuery, setReservationQuery] = useState('');
  const [reservationStatus, setReservationStatus] = useState('Todos');
  const [refreshError, setRefreshError] = useState('');
  const manager = ['administrador', 'superadmin'].includes(user.role);
  const hasActiveReservation = reservations.some((reservation) =>
    reservation.status !== 'Cancelada' && reservation.status !== 'No asistió');
  const filtered = tasks.filter((task) =>
    (filter === 'Todas' || task.status === filter) &&
    task.responsible.toLowerCase().includes(responsible.trim().toLowerCase()));
  const visibleReservations = reservations.filter((reservation) =>
    `${reservation.name} ${reservation.resource}`.toLowerCase().includes(reservationQuery.trim().toLowerCase()) &&
    (reservationStatus === 'Todos' || reservation.status === reservationStatus));
  const pendingCancellations = cancellationRequests.filter((request) => request.status === 'Pendiente');
  const pendingChanges = changeRequests.filter((request) => request.status === 'Pendiente');
  const businessNow = { time: currentBusinessTime(), date: todayBusinessDate() };
  return <>
    <PageHeading eyebrow="OPERACIÓN" title={manager ? 'Reservas y tareas' : 'Mis tareas'} description={manager ? 'Revisa las solicitudes y coordina la atención de cada reserva.' : 'Consulta tus tareas y solicita la revisión cuando termines.'} action={manager && <div className="task-heading-actions">{user.role === 'superadmin' && <button className="button button-secondary" onClick={onNewReservation}><Icon name="plus" size={18} />Nueva reserva</button>}<button className="button button-primary" onClick={onNew} disabled={!hasActiveReservation}><Icon name="plus" size={18} />Nueva tarea</button></div>} />
    <div className="filter-row"><button type="button" className="button button-quiet" onClick={() => onRefresh().then(() => setRefreshError('')).catch((issue) => setRefreshError(issue.message))}>Actualizar datos</button></div>
    {refreshError && <p className="form-error" role="alert">{refreshError}</p>}
    {pendingCancellations.length > 0 && <section className="panel task-board"><div className="panel-heading-inline"><h2>Cancelaciones por revisar</h2><span>{pendingCancellations.length} pendientes</span></div><div className="request-card-list">{pendingCancellations.map((request) => <article className="request-card" key={request.id}><CancellationApproval request={request} onApprove={onApproveCancellation} /></article>)}</div></section>}
    {manager && pendingChanges.length > 0 && <section className="panel task-board"><div className="panel-heading-inline"><h2>Cambios solicitados</h2><span>{pendingChanges.length} pendientes</span></div><div className="request-card-list">{pendingChanges.map((request) => <ChangeReview key={request.id} request={request} onReview={onReviewChange} onReservationDetail={onReservationDetail} />)}</div></section>}
    {manager && !hasActiveReservation && <div className="inline-notice"><Icon name="calendar" size={18} />Las tareas necesitan una reserva activa.</div>}
    {manager && <section className="panel task-board">
      <div className="filter-row task-filter"><div className="panel-heading-inline"><h2>Reservas y preparación</h2><span>{visibleReservations.length} reservas</span></div><input aria-label="Buscar reserva" placeholder="Buscar cliente o espacio" value={reservationQuery} onChange={(event) => setReservationQuery(event.target.value)} /><select aria-label="Filtrar reservas por estado" value={reservationStatus} onChange={(event) => setReservationStatus(event.target.value)}>{['Todos', 'Pendiente', 'Confirmada', 'Completada', 'Cancelada', 'No asistió'].map((item) => <option key={item}>{item}</option>)}</select><button type="button" className="button button-quiet" onClick={() => { setReservationQuery(''); setReservationStatus('Todos'); }}>Limpiar filtros</button></div>
      {visibleReservations.length ? <div className="task-reservation-grid">{visibleReservations.map((reservation) =>
        <ReservationTaskCard
          key={reservation.id}
          reservation={reservation}
          tasks={tasks}
          businessNow={businessNow}
          onReservationDetail={onReservationDetail}
          onConfirm={onConfirm}
          onMarkAbsent={onMarkAbsent}
        />
      )}</div> : <EmptyState icon="calendar" title="No encontramos reservas" description="Prueba cambiar la búsqueda." />}
    </section>}
    {!manager && <section className="panel task-board"><div className="filter-row task-filter"><div className="panel-heading-inline"><h2>Mis tareas asignadas</h2><span>{filtered.length} en total</span></div><input aria-label="Filtrar por responsable" placeholder="Buscar responsable" value={responsible} onChange={(event) => setResponsible(event.target.value)} /><select aria-label="Filtrar tareas por estado" value={filter} onChange={(e) => setFilter(e.target.value)}><option>Todas</option><option>Pendiente</option><option>En proceso</option><option>Completada</option></select><button type="button" className="button button-quiet" onClick={() => { setFilter('Todas'); setResponsible(''); }}>Limpiar filtros</button></div>
      {filtered.length === 0 ? <EmptyState icon="check" title={tasks.length ? 'No hay tareas con ese estado' : 'Aún no hay tareas'} description={tasks.length ? 'Elige otro estado para ver más resultados.' : 'Tus tareas asignadas aparecerán aquí cuando se confirme una reserva.'} /> : <div className="task-list">{filtered.map((task) =>
        <EmployeeTaskCard
          key={task.id}
          task={task}
          reservation={reservations.find((item) => item.id === task.reservationId)}
          onReservationDetail={onReservationDetail}
          onRequestCompletion={onRequestCompletion}
        />
      )}</div>}
    </section>}
  </>;
}

function ReservationTaskCard({ reservation, tasks, businessNow, onReservationDetail, onConfirm, onMarkAbsent }) {
  const related = tasks.filter((task) => task.reservationId === reservation.id);
  const done = related.filter((task) => task.status === 'Completada').length;
  const missing = related.filter((task) => !task.assignedUserId && task.status !== 'Completada').length;
  const review = related.filter((task) => task.completionRequested && task.status !== 'Completada').length;
  const visitStarted = reservation.date < businessNow.date ||
    (reservation.date === businessNow.date && reservation.time <= businessNow.time);

  return <article className="task-reservation-card">
    <div className="detail-heading"><h3>{reservation.name}</h3><StatusBadge status={reservation.status} /></div>
    <p>{formatDate(reservation.date)} · {reservation.time} · {reservation.resource}</p>
    <div className="task-reservation-summary">
      <span>{done} de {related.length} tareas completadas</span>
      {missing > 0 && <strong>{missing} sin asignar</strong>}
      {review > 0 && <strong>{review} por revisar</strong>}
    </div>
    <div className="task-heading-actions">
      <button type="button" className="button button-secondary" onClick={() => onReservationDetail(reservation.id)}>Ver tareas y responsables</button>
      {reservation.status === 'Pendiente' && <button type="button" className="button button-primary" onClick={() => onConfirm(reservation)}>Confirmar reserva</button>}
      {reservation.status === 'Confirmada' && visitStarted && <button type="button" className="button button-quiet" onClick={() => onMarkAbsent(reservation)}>Registrar inasistencia</button>}
    </div>
  </article>;
}

function EmployeeTaskCard({ task, reservation, onReservationDetail, onRequestCompletion }) {
  return <article className="task-card">
    <div className="task-card-title"><div>
      <h3>{task.title}</h3>
      <p>{reservation ? `${reservation.name} · ${reservation.type} · ${formatDate(reservation.date)} ${reservation.time}` : 'Reserva no disponible'}</p>
      {reservation && ['cocina', 'servicio'].includes(task.taskKind) && <p>Productos anticipados: {reservation.menuItems?.length ? reservation.menuItems.map((item) => `${item.quantity} × ${item.name}`).join(', ') : 'Se definen en el establecimiento'}</p>}
      {reservation?.menuItems?.some((item) => item.reviewReason) && <p className="form-error" role="alert">Producto no disponible: avisa a administración antes de prepararlo.</p>}
      {reservation && <button type="button" className="button button-quiet" onClick={() => onReservationDetail(reservation.id)}>Ver reserva</button>}
    </div></div>
    <div className="task-card-meta">
      <span><Icon name="users" size={15} />{task.responsible}</span>
      <StatusBadge status={task.status} />
      {task.completionRequested && task.status !== 'Completada' && <span>En revisión</span>}
      {task.status !== 'Completada' && !task.completionRequested && task.reservationStatus === 'Confirmada' && <label><input type="checkbox" checked={false} onChange={() => onRequestCompletion(task.id)} /> Solicitar finalización</label>}
      {task.status === 'Completada' && <label><input type="checkbox" checked readOnly disabled /> Confirmada por administración</label>}
    </div>
  </article>;
}

function ChangeReview({ request, onReview, onReservationDetail }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const proposed = request.proposedData;
  const review = async (approved) => {
    setBusy(true);
    setError(await onReview(request.id, approved));
    setBusy(false);
  };
  return <article className="request-card">
    <div className="detail-heading"><h3>{request.customerName}</h3><StatusBadge status={request.status} /></div>
    <p>Actual: {formatDate(request.currentDate)} · {request.currentTime}</p>
    <p>Solicitado: {formatDate(proposed.date)} · {proposed.time} · {proposed.resource} · {proposed.guests} personas</p>
    <p>Productos: {proposed.menuItems?.length ? proposed.menuItems.map((item) => `${item.quantity} × ${item.name}`).join(', ') : 'Sin pedido anticipado'}</p>
    <p>Decoración: {proposed.decorations?.length ? proposed.decorations.join(', ') : 'Sin decoración adicional'}</p>
    {proposed.notes && <p>Nota: {proposed.notes}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="task-heading-actions"><button type="button" className="button button-quiet" onClick={() => onReservationDetail(request.reservationId)}>Ver reserva actual</button><button type="button" className="button button-secondary" disabled={busy} onClick={() => review(false)}>Rechazar</button><button type="button" className="button button-primary" disabled={busy} onClick={() => review(true)}>Aprobar cambio</button></div>
  </article>;
}
function TaskModal({ value, reservations, users, onClose, onSave }) {
  const [form, setForm] = useState({ ...value });
  const [error, setError] = useState('');
  const update = (field, nextValue) => setForm((current) => ({ ...current, [field]: nextValue }));

  const submit = async (event) => {
    event.preventDefault();
    setError(await onSave(form));
  };

  return <Modal title={form.id ? 'Editar tarea' : 'Nueva tarea'} subtitle="Asigna un preparativo a una reserva." onClose={onClose}><form className="form-grid" onSubmit={submit}>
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
