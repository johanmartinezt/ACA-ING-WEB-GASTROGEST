import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { Modal, StatusBadge, formatDate } from '../../components/ui/Shared';

function ReservationDetail({ id, user, users = [], onComplete, onReviewTask, onReassignTask, onEditTask, onDeleteTask, onClose }) {
  const [reservation, setReservation] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.reservation(id).then(setReservation).catch((issue) => setError(issue.message));
  }, [id]);

  const tasks = reservation?.tasks || [];
  const completedTasks = tasks.filter((task) => task.status === 'Completada').length;
  const canComplete = tasks.length > 0 && tasks.every((task) =>
    task.status === 'Completada' && (!task.taskKind || task.assignedUserId));
  const manager = ['administrador', 'superadmin'].includes(user.role);
  const areasByKind = { cocina: ['Cocina'], servicio: ['General', 'Servicio de mesa'], decoracion: ['Decoración'], coordinacion: ['General'] };

  async function updateTask(action) {
    setSaving(true);
    try {
      const issue = await action();
      if (issue) setError(issue);
      else setReservation(await api.reservation(id));
    } catch (issue) {
      setError(issue.message);
    } finally {
      setSaving(false);
    }
  }

  return <Modal title="Detalle de reserva" subtitle="Información registrada para esta visita." onClose={onClose} className="reservation-detail-modal">
    {error && <div className="form-error" role="alert">{error}</div>}
    {!reservation && !error && <p>Cargando reserva...</p>}
    {reservation && <div className="reservation-detail">
      <section className="reservation-detail-section detail-summary">
        <div className="detail-heading"><h3>{reservation.name}</h3><StatusBadge status={reservation.status} /></div>
        <dl className="detail-grid">
          <div><dt>Teléfono</dt><dd>{reservation.phone}</dd></div>
          <div><dt>Fecha y hora</dt><dd>{formatDate(reservation.date)} · {reservation.time}</dd></div>
          <div><dt>Espacio</dt><dd>{reservation.resource}</dd></div>
          <div><dt>Personas</dt><dd>{reservation.guests}</dd></div>
        </dl>
      </section>

      {(reservation.type === 'Salón de eventos' || reservation.notes) && <section className="reservation-detail-section">
        <h4>Indicaciones de la reserva</h4>
        {reservation.type === 'Salón de eventos' && <p><strong>Decoración:</strong> {reservation.decorations.length ? reservation.decorations.join(', ') : 'Sin decoración solicitada'}</p>}
        {reservation.notes && <p><strong>Nota del cliente:</strong> {reservation.notes}</p>}
      </section>}

      <section className="reservation-detail-section">
        <div className="detail-section-heading"><h4>Productos solicitados</h4><span>{reservation.menuItems?.length || 0} productos</span></div>
        {reservation.menuItems?.length ? <div className="detail-item-list">{reservation.menuItems.map((item) => <div className="detail-item" key={item.itemId}>
          <span className="detail-quantity">{item.quantity} ×</span><span>{item.name}{item.reviewReason && <small className="detail-warning">{item.reviewReason}: requiere revisión</small>}</span>
        </div>)}</div> : <p>El pedido se puede definir en el establecimiento.</p>}
      </section>

      {reservation.tasks && <section className="reservation-detail-section">
        <div className="detail-section-heading"><h4>{user.role === 'empleado' ? 'Mis tareas' : 'Distribución de tareas'}</h4><span>{completedTasks} de {tasks.length} completadas</span></div>
        {tasks.length ? <div className="detail-task-list">{tasks.map((task) => <div className="detail-task" key={task.id}>
          <div><strong>{task.title}</strong><span>{task.assignedUserId ? task.responsible : 'Sin empleado asignado'}</span></div>
          <StatusBadge status={task.completionRequested && task.status !== 'Completada' ? 'En revisión' : task.status} />
          {manager && task.completionRequested && task.status !== 'Completada' && <div className="detail-task-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={() => updateTask(() => onReviewTask(task.id, true))}>Confirmar</button><button type="button" className="button button-quiet" disabled={saving} onClick={() => updateTask(() => onReviewTask(task.id, false))}>Devolver</button></div>}
          {manager && task.taskKind && !task.assignedUserId && task.status !== 'Completada' && <select aria-label={`Asignar ${task.title}`} disabled={saving} defaultValue="" onChange={(event) => updateTask(() => onReassignTask(task.id, event.target.value))}><option value="">Asignar empleado</option>{users.filter((person) => person.role === 'empleado' && person.active && areasByKind[task.taskKind]?.includes(person.area)).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>}
          {manager && !task.taskKind && <div className="detail-task-actions"><button type="button" className="button button-quiet" onClick={() => onEditTask({ ...task, reservationId: id })}>Editar</button><button type="button" className="button button-quiet" disabled={saving} onClick={() => updateTask(() => onDeleteTask(task.id))}>Eliminar</button></div>}
        </div>)}</div> : <p>{user.role === 'empleado' ? 'No tienes tareas asignadas en esta reserva.' : 'No hay tareas asociadas.'}</p>}
      </section>}

      {manager && reservation.status === 'Confirmada' && <section className="reservation-detail-section detail-completion">
        <p>{canComplete ? 'Todas las tareas están confirmadas. Ya puedes cerrar la reserva.' : 'Confirma todas las tareas para cerrar la reserva.'}</p>
        <button type="button" className="button button-primary" disabled={saving || !canComplete} onClick={async () => {
          setSaving(true);
          setError(await onComplete(id));
          setSaving(false);
        }}>Confirmar reserva como completada</button>
      </section>}
    </div>}
  </Modal>;
}

export default ReservationDetail;
