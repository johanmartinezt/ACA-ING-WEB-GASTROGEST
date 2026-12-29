import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState, StatusBadge, formatDate, Field, Modal } from '../../components/ui/Shared';
import { DECOR_OPTIONS, reservationTimeOptions, todayBusinessDate } from './options';

function ReservationsPage({ reservations, cancellationRequests, changeRequests = [], onRefresh, onNew, onDetail, onEdit, onCancel }) {
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('');
  const [type, setType] = useState('Todos');
  const [status, setStatus] = useState('Todos');
  const [refreshError, setRefreshError] = useState('');

  const clearFilters = () => {
  setQuery('');
  setDate('');
  setType('Todos');
  setStatus('Todos');
};

  const filtered = useMemo(() => reservations.filter((item) => {
    const matchesText = `${item.name} ${item.resource}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (!date || item.date === date) &&
      (type === 'Todos' || item.type === type) &&
      (status === 'Todos' || item.status === status);
  }), [reservations, query, date, type, status]);

  const canEdit = (item) => ['Pendiente', 'Confirmada'].includes(item.status) &&
    item.clientCanEdit && !changeRequests.some((request) => request.reservationId === item.id && request.status === 'Pendiente');
  const canCancel = (item) => ['Pendiente', 'Confirmada'].includes(item.status) &&
    !cancellationRequests.some((request) => request.reservationId === item.id);

  return <>
    <PageHeading
      eyebrow="GESTIÓN"
      title="Mis reservas"
      description="Consulta y organiza las reservas de mesas y eventos."
      action={<button className="button button-primary" onClick={onNew}><Icon name="plus" size={18} />Nueva reserva</button>}
    />
    <section className="panel table-panel">
      <div className="filter-row">
        <label className="search-field">
          <Icon name="search" size={18} />
          <input aria-label="Buscar reserva" placeholder="Buscar por cliente o espacio" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <input aria-label="Filtrar por fecha" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        <select aria-label="Filtrar por tipo" value={type} onChange={(event) => setType(event.target.value)}>
          <option>Todos</option><option>Mesa</option><option>Salón de eventos</option>
        </select>
        <select aria-label="Filtrar por estado" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option>Todos</option><option>Pendiente</option><option>Confirmada</option><option>Cancelada</option><option>Completada</option><option>No asistió</option>
        </select>
        <button type="button" className="button button-quiet" onClick={clearFilters}> Limpiar filtros </button>
        <button type="button" className="button button-quiet" onClick={() => onRefresh().then(() => setRefreshError('')).catch((issue) => setRefreshError(issue.message))}>Actualizar datos</button>
      </div>
      {refreshError && <p className="form-error" role="alert">{refreshError}</p>}


      {filtered.length === 0 ? <EmptyState
        icon="calendar"
        title={reservations.length ? 'No encontramos reservas' : 'Aún no hay reservas'}
        description={reservations.length ? 'Prueba cambiar los filtros de búsqueda.' : 'Las reservas aparecerán aquí cuando se registren.'}
        action={!reservations.length && <button className="button button-secondary" onClick={onNew}><Icon name="plus" size={16} />Crear reserva</button>}
      /> : <div className="table-scroll">
        <table>
          <thead><tr><th>Cliente</th><th>Fecha y hora</th><th>Tipo / espacio</th><th>Personas</th><th>Estado</th><th aria-label="Acciones" /></tr></thead>
          <tbody>{filtered.map((item) => <tr key={item.id}>
            <td><strong>{item.name}</strong><span className="cell-subtext">{item.phone}</span></td>
            <td>{formatDate(item.date)}<span className="cell-subtext">{item.time}</span>{item.clientEditUntil && (<span className="cell-subtext">{item.clientCanEdit ? 'Editable hasta' : 'Plazo vencido'}{' '}{formatDate(item.clientEditUntil)}</span>)}</td>
            <td>{item.type}<span className="cell-subtext">{item.resource}</span></td>
            <td>{item.guests}</td>
            <td><StatusBadge status={item.status} />{item.menuItems?.some((product) => product.reviewReason) && ['Pendiente', 'Confirmada'].includes(item.status) && <span className="cell-subtext form-error">Producto por revisar</span>}</td>
            <td><div className="row-actions">
              <button type="button" className="icon-button small" aria-label="Ver detalle de reserva" title="Ver detalle" onClick={() => onDetail(item.id)}><Icon name="search" size={16} /></button>
              {canEdit(item) && <button className="icon-button small" aria-label="Solicitar cambio de reserva" title="Solicitar cambio" onClick={() => onEdit(item)}><Icon name="edit" size={16} /></button>}
              {changeRequests.some((request) => request.reservationId === item.id && request.status === 'Pendiente') && <span className="cell-subtext">Cambio en revisión</span>}
              {canCancel(item) && <button className="icon-button small danger" aria-label="Solicitar cancelación" title="Solicitar cancelación" onClick={() => onCancel(item.id)}><Icon name="close" size={16} /></button>}
              {cancellationRequests.some((request) => request.reservationId === item.id && request.status === 'Pendiente') && <span className="cell-subtext">Cancelación solicitada</span>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="table-footnote">{filtered.length} {filtered.length === 1 ? 'reserva' : 'reservas'}</div>
    </section>
  </>;
}

function CancellationApproval({ request, onApprove }) {
  const [amount, setAmount] = useState('0');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    const issue = await onApprove(request.id, { penaltyAmount: Number(amount), penaltyReason: reason });
    setError(issue);
    setBusy(false);
  }

  return <form className="form-grid" onSubmit={submit}>
    <div className="form-span"><strong>{request.customerName}</strong> · {request.spaceName} · {formatDate(request.reservationDate)} {request.reservationTime}<br />Anticipación: {request.daysNotice} días · Decoraciones: {request.decorationCount}</div>
    <Field label="Penalización (COP)" required><input required type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
    <Field label="Motivo del importe" required><input required maxLength="500" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Justifica el importe, incluso si es cero" /></Field>
    {error && <div className="form-error form-span" role="alert">{error}</div>}
    <div className="form-span"><button className="button button-primary" disabled={busy}>{busy ? 'Aprobando...' : 'Aprobar cancelación'}</button></div>
  </form>;
}

function ReservationModal({ value, user, onClose, onSave }) {
  const [form, setForm] = useState({ ...value });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [availableTables, setAvailableTables] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [menu, setMenu] = useState([]);
  const [menuError, setMenuError] = useState('');
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const [menuExpanded, setMenuExpanded] = useState(Boolean(value.id && value.menuItems?.length) );
  const [menuCategory, setMenuCategory] = useState('Todos');
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [guestError, setGuestError] = useState('');

  const isStaff = ['administrador', 'superadmin'].includes(user.role);
  const lockedStaffMenu = Boolean(
    value.id && isStaff && (value.menuItems || []).length
  );

  useEffect(() => {
    if (!form.date) { setMenu([]); setMenuError(''); setMenuLoading(false); return; }
    let active = true;
    setMenuLoading(true);
    setMenuError('');
    api.catalog(form.date).then((items) => { if (active) { setMenu(items); setMenuError(''); } })
      .catch((issue) => { if (active) setMenuError(issue.message); })
      .finally(() => { if (active) setMenuLoading(false); });
    return () => { active = false; };
  }, [form.date]);

  const selectedTable = availableTables.find(
    (table) => table.name === form.resource,
  );
  const tableCapacity = form.type === 'Mesa' ? Number(selectedTable?.capacity) : null;
  const timeOptions = reservationTimeOptions(form.type);
  const currentTimeIsOpen = /^\d{2}:\d{2}$/.test(form.time) &&
    form.time >= '10:00' &&
    (form.type === 'Mesa' ? form.time <= '18:00' : form.time < '21:00');
  const selectedTime = currentTimeIsOpen ? form.time : '';
  const visibleMenu = menu.filter((item) =>
  (!lockedStaffMenu ||
    (value.menuItems || []).some(
      (entry) => String(entry.itemId) === String(item.id)
    )) &&
  (menuCategory === 'Todos' || item.category === menuCategory) &&
  `${item.name} ${item.category} ${item.ingredients}`
    .toLocaleLowerCase('es')
    .includes(menuQuery.trim().toLocaleLowerCase('es')),
);
  const plateIds = new Set(menu.filter((item) => item.category === 'Platos').map((item) => item.id));
  const drinkIds = new Set(menu.filter((item) => ['Bebidas', 'Cócteles'].includes(item.category)).map((item) => item.id));
  const plateCount = (form.menuItems || []).reduce((total, item) =>
    total + (plateIds.has(item.itemId) ? Number(item.quantity) : 0), 0);
  const drinkCount = (form.menuItems || []).reduce((total, item) =>
    total + (drinkIds.has(item.itemId) ? Number(item.quantity) : 0), 0);
  const needsOrderNote = Number(form.guests) > 0 &&
    (plateCount > Number(form.guests) + 2 || drinkCount > Number(form.guests) + 2);

  useEffect(() => {
    if (tableCapacity && Number(form.guests) > tableCapacity) {
      setForm((current) => ({ ...current, guests: '' }));
      setGuestError(`Esta mesa admite máximo ${tableCapacity} personas. Elige una cantidad válida.`);
    }
  }, [tableCapacity, form.guests]);



  useEffect(() => {
  let ignoreResponse = false;

  if (form.type !== 'Mesa') {
    setAvailableTables([]);
    setAvailabilityError('');
    setAvailabilityLoading(false);
    return () => {
      ignoreResponse = true;
    };
  }

  if (!form.date || !selectedTime) {
    setAvailableTables([]);
    setAvailabilityError('');
    setAvailabilityLoading(false);
    setForm((current) => current.resource || current.decorations.length
      ? { ...current, resource: '', decorations: [] }
      : current);
    return () => {
      ignoreResponse = true;
    };
  }

  setAvailableTables([]);
  setAvailabilityError('');
  setAvailabilityLoading(true);

  api.reservationAvailability(form.date, form.time, form.id)
    .then((tables) => {
      if (ignoreResponse) return;

      setAvailableTables(tables);
      setForm((current) => {
        const selected = tables.find((table) => table.name === current.resource) ||
          tables[0];

        return {
          ...current,
          resource: selected?.name || '',
          decorations: selected?.allowsAdditionalDecor
            ? current.decorations
            : [],
        };
      });
    })
    .catch((error) => {
      if (ignoreResponse) return;

      setAvailableTables([]);
      setAvailabilityError(error.message);
      setForm((current) => ({
        ...current,
        resource: '',
        decorations: [],
      }));
    })
    .finally(() => {
      if (!ignoreResponse) setAvailabilityLoading(false);
    });

  return () => {
    ignoreResponse = true;
  };
}, [form.date, selectedTime, form.type, form.id]);

  const isClient = user.role === 'cliente';
  const businessToday = todayBusinessDate();
  const minReservationDate =
  form.id && form.date < businessToday ? form.date : businessToday;
  const update = (key, next) => setForm((current) => ({ ...current, [key]: next }));

  const changeType = (next) => {
    setGuestError('');
    setForm((current) => ({
      ...current,
      type: next,
      time: next === 'Mesa' && current.time > '18:00' ? '' : current.time,
      resource: next === 'Mesa' ? '' : 'Salón de eventos',
      decorations: next === 'Mesa' ? [] : current.decorations,
    }));
  };

  const changeGuests = (value) => {
    if (tableCapacity && Number(value) > tableCapacity) {
      setForm((current) => ({ ...current, guests: '' }));
      setGuestError(`Esta mesa admite máximo ${tableCapacity} personas. Elige una cantidad válida.`);
      return;
    }
    setGuestError('');
    update('guests', value);
  };

  const toggleDecoration = (option) => update('decorations', form.decorations.includes(option)
    ? form.decorations.filter((item) => item !== option)
    : [...form.decorations, option]);

  const changeMenuQuantity = (itemId, quantity) => setForm((current) => ({
    ...current,
    menuItems: [
      ...(current.menuItems || []).filter((item) => item.itemId !== itemId),
      ...(quantity > 0 ? [{ itemId, quantity }] : []),
    ],
  }));

  async function submit(event) {
    event.preventDefault();
    if (needsOrderNote && !form.notes.trim()) {
      setError('Cuéntanos en las notas si este pedido es para compartir, para llevar o para alguien más.');
      return;
    }
    setBusy(true);
    setError(await onSave(form));
    setBusy(false);
  }

  let availabilityMessage = 'No hay mesas disponibles para esa fecha y hora.';

if (!form.date || !form.time) {
  availabilityMessage = 'Selecciona fecha y hora para consultar las mesas.';
} else if (availabilityLoading) {
  availabilityMessage = 'Consultando disponibilidad...';
} else if (selectedTable) {
  availabilityMessage =
    `Capacidad: ${selectedTable.capacity} personas. ` +
    `Ubicación: ${selectedTable.locationDescription}.`;
}

  return <Modal title={form.id && user.role === 'cliente' ? 'Solicitar cambio' : form.id ? 'Editar reserva' : 'Nueva reserva'} subtitle={form.id && user.role === 'cliente' ? 'Los datos actuales se mantendrán hasta que administración revise tu solicitud.' : 'Completa los datos para organizar la atención.'} onClose={onClose} className="reservation-modal">
    {error && <div className="form-error reservation-save-alert" role="alert">{error}</div>}
    <form onSubmit={submit} className="form-grid">

      <Field label="Nombre del cliente" required><input required readOnly={isClient} value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Nombre y apellido" /></Field>
      <Field label="Teléfono de contacto" required><input required readOnly={isClient} type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="Número de contacto" /></Field>
      <Field label="Tipo de reserva" required><select value={form.type} onChange={(event) => changeType(event.target.value)}><option>Mesa</option><option>Salón de eventos</option></select></Field>
     <Field label={form.type === 'Mesa' ? 'Mesa disponible' : 'Espacio'} required>
        <select
          required
          value={form.resource}
          disabled={form.type === 'Mesa' && (
            availabilityLoading ||
            !form.date ||
            !form.time ||
            Boolean(availabilityError) ||
            availableTables.length === 0
          )}
          onChange={(event) => {
            const resource = event.target.value;
            const table = availableTables.find((item) => item.name === resource);
            setGuestError('');

            setForm((current) => ({
              ...current,
              resource,
              guests: table && Number(current.guests) > Number(table.capacity) ? '' : current.guests,
              decorations: table?.allowsAdditionalDecor
                ? current.decorations
                : [],
            }));
          }}
        >
          {form.type === 'Mesa' ? (
            <>
              <option value="">Selecciona una mesa</option>
              {availableTables.map((table) => (
                <option key={table.id} value={table.name}>
                  {table.name} · máximo {table.capacity}
                </option>
              ))}
            </>
          ) : (
            <option value="Salón de eventos">Salón de eventos</option>
          )}
        </select>

        {form.type === 'Mesa' && (
          availabilityError ? (
            <span className="form-error" role="alert">{availabilityError}</span>
          ) : (
            <span className="cell-subtext">{availabilityMessage}</span>
          )
        )}
      </Field>
      <Field label="Fecha" required><input required type="date" min={minReservationDate} value={form.date} onChange={(event) => update('date', event.target.value)} /></Field>
      <Field label="Hora" required>
        <select required value={selectedTime} onChange={(event) => update('time', event.target.value)}>
          <option value="">Selecciona una hora</option>
          {currentTimeIsOpen && !timeOptions.includes(form.time) && <option value={form.time}>{form.time}</option>}
          {timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}
        </select>
        <span className="cell-subtext">Abierto todos los días de 10:00 a 21:00. {form.type === 'Mesa' ? 'Última reserva de mesa: 18:00.' : 'Último inicio: 20:45.'}</span>
        {form.time && !currentTimeIsOpen && <span className="form-error" role="alert">El horario anterior está fuera de jornada. Selecciona una hora válida.</span>}
      </Field>
      <Field label="Número de personas" required><input required type="number" min="1" max={form.type === 'Mesa' ? selectedTable?.capacity : undefined} step="1" value={form.guests} onChange={(event) => changeGuests(event.target.value)} aria-describedby={guestError ? 'guest-capacity-error' : undefined} placeholder="Ej. 4"/>
        {guestError && <span id="guest-capacity-error" className="form-error" role="alert">{guestError}</span>}
      </Field>
      {!isClient && (
        <Field label="Estado">
          <select
            value={form.status}
            onChange={(event) => update('status', event.target.value)}
          >
            {form.status !== 'No asistió' && (
              <>
                <option>Pendiente</option>
                <option>Confirmada</option>
              </>
            )}
            <option>Completada</option>
            {form.id && <option>No asistió</option>}
          </select>
        </Field>
      )}
      {(
        form.type === 'Salón de eventos' ||
        selectedTable?.allowsAdditionalDecor
      ) && (
        <div className="form-span">
          <span className="field-label">Decoración solicitada</span>
          <div className="check-options">
            {DECOR_OPTIONS.map((option) => (
              <label className="check-option" key={option}>
                <input
                  type="checkbox"
                  checked={form.decorations.includes(option)}
                  onChange={() => toggleDecoration(option)}
                />
                {option}
              </label>
            ))}
          </div>
        </div>
      )}
      <details
        className="form-span reservation-menu"
        open={menuExpanded}
        onToggle={(event) => setMenuExpanded(event.currentTarget.open)}
      >
        <summary className="reservation-menu-summary">
          {lockedStaffMenu
            ? 'Pedido anticipado registrado · Solo lectura'
            : 'Agregar pedido anticipado (opcional)'}
        </summary>
        <div className="reservation-menu-heading">
          <div><span className="field-label">MENÚ ANTICIPADO · OPCIONAL</span><h3>{lockedStaffMenu ? 'Pedido registrado' : 'Elige tus productos'}</h3><p>{lockedStaffMenu? 'La selección fue definida por el cliente y solo puede consultarse.': `Disponibilidad para ${form.date || 'la fecha elegida'}. Puedes añadir hasta 5 unidades de cada producto y pagar en el establecimiento.`}</p></div>
          <label className="search-field reservation-menu-search"><Icon name="search" size={17} /><input type="search" aria-label="Buscar productos" placeholder="Buscar platos o bebidas" value={menuQuery} disabled={!form.date || menuLoading} onChange={(event) => setMenuQuery(event.target.value)} /></label>
          <div className="reservation-menu-tags" role="group" aria-label="Filtrar productos por categoría">
            {['Todos', 'Entradas', 'Platos', 'Bebidas', 'Cócteles'].map((category) => <button key={category} type="button" className={menuCategory === category ? 'active' : ''} aria-pressed={menuCategory === category} onClick={() => setMenuCategory(category)}>{category}</button>)}
          </div>
        </div>
        {(plateCount > 0 || drinkCount > 0) && <p className="reservation-plate-count">Platos elegidos: {plateCount} · Bebidas y cócteles: {drinkCount}</p>}
        {needsOrderNote && <p className="form-error" role="alert">¿Vas a pedir para alguien más o para llevar? Cuéntanos en las notas para preparar todo como lo necesitas.</p>}
        <Field label={needsOrderNote ? 'Cuéntanos sobre tu pedido' : 'Notas adicionales'} required={needsOrderNote} wide>
          <textarea rows="3" required={needsOrderNote} value={form.notes} onChange={(event) => update('notes', event.target.value)} placeholder={needsOrderNote ? 'Por ejemplo, vendrán invitados adicionales o parte del pedido es para llevar' : 'Detalles útiles para el equipo (opcional)'} />
        </Field>
        {menuLoading && <p>Actualizando disponibilidad del menú...</p>}
        {menuError && <p className="form-error" role="alert">{menuError}</p>}
        {!form.date && <p className="reservation-menu-empty">Elige una fecha para consultar los productos disponibles.</p>}
        {form.date && !menuLoading && !menuError && visibleMenu.length === 0 && <p className="reservation-menu-empty">No encontramos productos en esta selección.</p>}
        {form.date && !menuLoading && !menuError && <div className="reservation-menu-grid">{visibleMenu.map((item) => {
          const quantity = Number((form.menuItems || []).find((entry) => entry.itemId === item.id)?.quantity || 0);
          const ownQuantity = value.date === form.date
            ? Number((value.menuItems || []).find((entry) => entry.itemId === item.id)?.quantity || 0) : 0;
          const maximum = Math.min(5, item.available ? (item.remaining ?? 0) + ownQuantity : ownQuantity);
          const availability = !item.available ? 'No disponible' : item.effectiveLimit === null ? 'Sin cupo anticipado' : item.remaining === 0 ? 'Agotado para este día' : `${item.remaining} disponibles`;
          const expanded = expandedProductId === item.id;
          return <article className={`reservation-product ${expanded ? 'expanded' : ''}`} key={item.id}>
            <button type="button" className="reservation-product-summary" aria-expanded={expanded} aria-controls={`product-detail-${item.id}`} onClick={() => setExpandedProductId(expanded ? null : item.id)}>
              <strong>{item.name}</strong>
              <span className={`catalog-availability ${item.available && maximum > 0 ? 'available' : ''}`}>{availability}</span>
              {quantity > 0 && <span className="reservation-product-count">{quantity} solicitado{quantity === 1 ? '' : 's'}</span>}
            </button>
            <div id={`product-detail-${item.id}`} className="reservation-product-detail">
              <span className="reservation-product-category">{item.category}{item.featured ? ' · Destacado' : ''}</span>
              {item.description && <p>{item.description}</p>}
              {item.ingredients && <p><strong>Ingredientes:</strong> {item.ingredients}</p>}
              {item.flavorProfile && <p><strong>Sabor:</strong> {item.flavorProfile}</p>}
              {item.price !== null && <p><strong>Precio:</strong> {new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(item.price)}</p>}
              {quantity > 0 && (!item.available || item.effectiveLimit === null) && <p className="form-error">Contacta con administración para revisar este producto.</p>}
              <div className="reservation-product-quantity">
                <span>Cantidad</span>
                <div className="reservation-quantity-stepper">
                  <button type="button" aria-label={`Quitar una unidad de ${item.name}`} disabled={lockedStaffMenu || quantity === 0} onClick={() => changeMenuQuantity(item.id, quantity - 1)}>−</button>
                  <output aria-label={`Cantidad de ${item.name}`} aria-live="polite">{quantity}</output>
                  <button type="button" aria-label={`Agregar una unidad de ${item.name}`} disabled={lockedStaffMenu || quantity >= maximum} onClick={() => changeMenuQuantity(item.id, quantity + 1)}>+</button>
                </div>
              </div>
            </div>
          </article>;
        })}</div>}
      </details>
      <div className="modal-actions form-span">
        <button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button>
        <button
            type="submit"
            className="button button-primary"
            disabled={busy || menuLoading || Boolean(menuError) || Boolean(guestError) || (
              form.type === 'Mesa' &&
              (availabilityLoading || Boolean(availabilityError) || !selectedTable)
            )}
        >
            {busy ? 'Guardando...' : form.id && user.role === 'cliente' ? 'Enviar solicitud' : 'Guardar reserva'}
        </button>
      </div>
    </form>
  </Modal>;
}

export default ReservationsPage;
export { ReservationModal, CancellationApproval };
