import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { Modal, StatusBadge, formatDate } from '../../components/ui/Shared';

function ReservationDetail({ id, user, onComplete, onClose }) {
  const [reservation, setReservation] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.reservation(id).then(setReservation).catch((issue) => setError(issue.message));
  }, [id]);

  return <Modal title="Detalle de reserva" subtitle="Información registrada para esta visita." onClose={onClose}>
    {error && <div className="form-error" role="alert">{error}</div>}
    {!reservation && !error && <p>Cargando reserva...</p>}
    {reservation && <div className="reservation-detail">
      <div className="detail-heading"><h3>{reservation.name}</h3><StatusBadge status={reservation.status} /></div>
      <dl className="detail-grid">
        <div><dt>Teléfono</dt><dd>{reservation.phone}</dd></div>
        <div><dt>Fecha y hora</dt><dd>{formatDate(reservation.date)} a las {reservation.time}</dd></div>
        <div><dt>Espacio</dt><dd>{reservation.resource}</dd></div>
        <div><dt>Personas</dt><dd>{reservation.guests}</dd></div>
      </dl>
      {reservation.type === 'Salón de eventos' && <div><h4>Decoración</h4><p>{reservation.decorations.length ? reservation.decorations.join(', ') : 'Sin decoración solicitada'}</p></div>}
      <div><h4>Notas</h4><p>{reservation.notes || 'Sin notas adicionales'}</p></div>
      <div><h4>Productos solicitados</h4>{reservation.menuItems?.length
        ? <ul>{reservation.menuItems.map((item) => <li key={item.itemId}>{item.quantity} × {item.name}{item.reviewReason && <strong className="form-error"> · {item.reviewReason}: requiere revisión</strong>}</li>)}</ul>
        : <p>Sin productos anticipados. El cliente puede pedir en el establecimiento.</p>}</div>
      {reservation.menuHistory?.length > 0 && <div><h4>Historial de productos</h4>
        <ul>{reservation.menuHistory.map((entry) => <li key={entry.id}>
          {entry.action}: {entry.name} ({entry.previousQuantity} → {entry.newQuantity})
          {entry.previousDate && ` · desde ${formatDate(entry.previousDate)}`}
          {entry.newDate && ` · hacia ${formatDate(entry.newDate)}`}
          {' · '}{entry.changedBy}{' · '}{entry.changedAt}
        </li>)}</ul>
      </div>}
      {reservation.tasks && <div><h4>Tareas asociadas</h4>{reservation.tasks.length
        ? <ul>{reservation.tasks.map((task) => <li key={task.id}>{task.title} — {task.responsible} ({task.completionRequested && task.status !== 'Completada' ? 'En revisión' : task.status})</li>)}</ul>
        : <p>No hay tareas asociadas.</p>}</div>}
      {['administrador', 'superadmin'].includes(user.role) && reservation.status === 'Confirmada' && <div>
        <p>{reservation.tasks.length && reservation.tasks.every((task) => task.status === 'Completada' && (!task.taskKind || task.assignedUserId))
          ? 'Todas las tareas están confirmadas. Puedes cerrar la reserva.'
          : 'Completa y confirma todas las tareas antes de cerrar la reserva.'}</p>
        <button type="button" className="button button-primary" disabled={saving || !reservation.tasks.length || reservation.tasks.some((task) => task.status !== 'Completada' || (task.taskKind && !task.assignedUserId))} onClick={async () => {
          setSaving(true);
          setError(await onComplete(id));
          setSaving(false);
        }}>Confirmar reserva como completada</button>
      </div>}
    </div>}
  </Modal>;
}

export default ReservationDetail;
