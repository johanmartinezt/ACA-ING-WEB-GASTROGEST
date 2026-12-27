import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { Modal, StatusBadge, formatDate } from '../../components/ui/Shared';

function ReservationDetail({ id, onClose }) {
  const [reservation, setReservation] = useState(null);
  const [error, setError] = useState('');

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
      {reservation.tasks && <div><h4>Tareas asociadas</h4>{reservation.tasks.length
        ? <ul>{reservation.tasks.map((task) => <li key={task.id}>{task.title} — {task.responsible} ({task.status})</li>)}</ul>
        : <p>No hay tareas asociadas.</p>}</div>}
    </div>}
  </Modal>;
}

export default ReservationDetail;
