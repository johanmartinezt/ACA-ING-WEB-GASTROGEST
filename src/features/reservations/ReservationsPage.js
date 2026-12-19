import React, { useMemo, useState } from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState, StatusBadge, formatDate, Field, Modal } from '../../components/ui/Shared';
import { DECOR_OPTIONS, TABLES } from './options';

function ReservationsPage({ reservations, onNew, onEdit, onCancel }) {
  const [query, setQuery] = useState(''); const [type, setType] = useState('Todos'); const [status, setStatus] = useState('Todos');
  const filtered = useMemo(() => reservations.filter((item) => `${item.name} ${item.resource}`.toLowerCase().includes(query.toLowerCase()) && (type === 'Todos' || item.type === type) && (status === 'Todos' || item.status === status)), [reservations, query, type, status]);
  return <>
    <PageHeading eyebrow="GESTIÓN" title="Reservas" description="Consulta y organiza las reservas de mesas y eventos." action={<button className="button button-primary" onClick={onNew}><Icon name="plus" size={18} />Nueva reserva</button>} />
    <section className="panel table-panel"><div className="filter-row"><label className="search-field"><Icon name="search" size={18} /><input aria-label="Buscar reserva" placeholder="Buscar por cliente o espacio" value={query} onChange={(e) => setQuery(e.target.value)} /></label><select aria-label="Filtrar por tipo" value={type} onChange={(e) => setType(e.target.value)}><option>Todos</option><option>Mesa</option><option>Salón de eventos</option></select><select aria-label="Filtrar por estado" value={status} onChange={(e) => setStatus(e.target.value)}><option>Todos</option><option>Pendiente</option><option>Confirmada</option><option>Cancelada</option><option>Completada</option></select></div>
      {filtered.length === 0 ? <EmptyState icon="calendar" title={reservations.length ? 'No encontramos reservas' : 'Aún no hay reservas'} description={reservations.length ? 'Prueba cambiar los filtros de búsqueda.' : 'Crea la primera reserva para empezar a organizar la agenda.'} action={!reservations.length && <button className="button button-secondary" onClick={onNew}><Icon name="plus" size={16} />Crear reserva</button>} /> : <div className="table-scroll"><table><thead><tr><th>Cliente</th><th>Fecha y hora</th><th>Tipo / espacio</th><th>Personas</th><th>Estado</th><th aria-label="Acciones" /></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><span className="cell-subtext">{item.phone}</span></td><td>{formatDate(item.date)}<span className="cell-subtext">{item.time}</span></td><td>{item.type}<span className="cell-subtext">{item.resource}</span></td><td>{item.guests}</td><td><StatusBadge status={item.status} /></td><td><div className="row-actions"><button className="icon-button small" aria-label="Editar reserva" onClick={() => onEdit(item)}><Icon name="edit" size={16} /></button>{item.status !== 'Cancelada' && <button className="icon-button small danger" aria-label="Cancelar reserva" onClick={() => onCancel(item.id)}><Icon name="close" size={16} /></button>}</div></td></tr>)}</tbody></table></div>}
      <div className="table-footnote">{filtered.length} {filtered.length === 1 ? 'reserva' : 'reservas'}</div>
    </section>
  </>;
}
function ReservationRow({ item }) { return <div className="agenda-row"><div className="agenda-time">{item.time}</div><div className="agenda-marker" /><div className="agenda-main"><strong>{item.name}</strong><span>{item.type} · {item.resource} · {item.guests} personas</span></div><StatusBadge status={item.status} /></div>; }

export default ReservationsPage;

function ReservationModal({ value, onClose, onSave }) {
  const [form, setForm] = useState({ ...value }); const [error, setError] = useState('');
  const update = (key, val) => setForm((current) => ({ ...current, [key]: val }));
  const changeType = (next) => setForm((current) => ({ ...current, type: next, resource: next === 'Mesa' ? TABLES[0] : 'Salón de eventos', decorations: next === 'Mesa' ? [] : current.decorations }));
  const toggleDecoration = (option) => update('decorations', form.decorations.includes(option) ? form.decorations.filter((item) => item !== option) : [...form.decorations, option]);
  const submit = async (event) => { event.preventDefault(); const issue = await onSave(form); setError(issue); };
  return <Modal title={form.id ? 'Editar reserva' : 'Nueva reserva'} subtitle="Completa los datos para organizar la atención." onClose={onClose}>
    <form onSubmit={submit} className="form-grid">
      <Field label="Nombre del cliente" required><input required value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Nombre y apellido" /></Field>
      <Field label="Teléfono de contacto" required><input required type="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="Número de contacto" /></Field>
      <Field label="Tipo de reserva" required><select value={form.type} onChange={(e) => changeType(e.target.value)}><option>Mesa</option><option>Salón de eventos</option></select></Field>
      <Field label={form.type === 'Mesa' ? 'Mesa' : 'Espacio'} required><select value={form.resource} onChange={(e) => update('resource', e.target.value)}>{(form.type === 'Mesa' ? TABLES : ['Salón de eventos']).map((resource) => <option key={resource}>{resource}</option>)}</select></Field>
      <Field label="Fecha" required><input required type="date" min={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(e) => update('date', e.target.value)} /></Field>
      <Field label="Hora" required><input required type="time" value={form.time} onChange={(e) => update('time', e.target.value)} /></Field>
      <Field label="Número de personas" required><input required type="number" min="1" step="1" value={form.guests} onChange={(e) => update('guests', e.target.value)} placeholder="Ej. 4" /></Field>
      <Field label="Estado"><select value={form.status} onChange={(e) => update('status', e.target.value)}><option>Pendiente</option><option>Confirmada</option><option>Cancelada</option><option>Completada</option></select></Field>
      {form.type === 'Salón de eventos' && <div className="form-span"><span className="field-label">Decoración solicitada</span><div className="check-options">{DECOR_OPTIONS.map((option) => <label className="check-option" key={option}><input type="checkbox" checked={form.decorations.includes(option)} onChange={() => toggleDecoration(option)} />{option}</label>)}</div></div>}
      <Field label="Notas adicionales" wide><textarea rows="3" value={form.notes} onChange={(e) => update('notes', e.target.value)} placeholder="Detalles útiles para el equipo (opcional)" /></Field>
      {error && <div className="form-error form-span" role="alert">{error}</div>}
      <div className="modal-actions form-span"><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button type="submit" className="button button-primary">Guardar reserva</button></div>
    </form>
  </Modal>;
}

export { ReservationModal };
