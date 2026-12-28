import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { PageHeading, EmptyState, Modal } from '../../components/ui/Shared';
import { todayBusinessDate } from '../reservations/options';

const emptyItem = () => ({ category: 'Platos', name: '', description: '', ingredients: '', flavorProfile: '', price: '', available: true, featured: false, dailyLimit: '' });

function MenuPage({ user, reservations = [], onNavigate, onCatalogChanged }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayBusinessDate());
  const [limits, setLimits] = useState({});
  const canManage = ['administrador', 'superadmin'].includes(user?.role);

  const reload = async (selectedDate = date) => {
    const next = await api.catalog(selectedDate);
    setItems(next);
    setLimits(Object.fromEntries(next.map((item) => [item.id, item.effectiveLimit ?? ''])));
  };

  useEffect(() => {
    reload(date).catch((issue) => setError(issue.message));
  }, [date]);

  async function save(event) {
    event.preventDefault();
    const affected = reservations.filter((reservation) =>
      reservation.date >= todayBusinessDate() && ['Pendiente', 'Confirmada'].includes(reservation.status) &&
      reservation.menuItems?.some((item) => item.itemId === editing.id)).length;
    if (editing.id && !editing.available && affected > 0 &&
        !window.confirm(`${affected} reservas vigentes solicitaron este producto. Deberás revisar una alternativa con cada cliente. ¿Continuar?`)) return;
    setBusy(true);
    setError('');
    try {
      await api.saveCatalogItem(editing);
      await reload();
      await onCatalogChanged();
      setEditing(null);
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item) {
    if (!window.confirm(`¿Eliminar ${item.name} del catálogo?`)) return;
    setError('');
    try {
      await api.deleteCatalogItem(item.id);
      await reload();
      await onCatalogChanged();
    } catch (issue) {
      setError(issue.message);
    }
  }

  async function saveLimit(item) {
    setError('');
    try {
      await api.saveDailyLimit(item.id, date, Number(limits[item.id]));
      await reload();
      await onCatalogChanged();
    } catch (issue) {
      setError(issue.message);
    }
  }

  const categories = [...new Set((items || []).map((item) => item.category))];
  const update = (key, value) => setEditing((current) => ({ ...current, [key]: value }));

  return <>
    <PageHeading
      eyebrow="CATÁLOGO" title="Menú"
      description="Consulta los platos y bebidas del gastrobar."
      action={canManage && <button className="button button-primary" onClick={() => { setEditing(emptyItem()); setError(''); }}>Nuevo producto</button>}
    />
    {error && !editing && <div className="form-error" role="alert">{error}</div>}
    <div className="filter-row"><label className="field"><span className="field-label">Disponibilidad para el día</span><input type="date" min={todayBusinessDate()} value={date} onChange={(event) => setDate(event.target.value)} /></label><button type="button" className="button button-quiet" onClick={() => reload().catch((issue) => setError(issue.message))}>Actualizar disponibilidad</button></div>
    {!items && !error && <section className="panel"><EmptyState icon="menu" title="Cargando menú" description="Consultando los productos disponibles." /></section>}
    {items?.length === 0 && <section className="panel"><EmptyState icon="menu" title="El menú está vacío" description="Los productos aparecerán cuando se registren." /></section>}
    {categories.map((category) => <section className="catalog-section" key={category}>
      <h2>{category}</h2>
      <div className="catalog-grid">{items.filter((item) => item.category === category).map((item) => {
        const affected = reservations.filter((reservation) =>
          reservation.date >= todayBusinessDate() && ['Pendiente', 'Confirmada'].includes(reservation.status) &&
          reservation.menuItems?.some((selected) => selected.itemId === item.id)).length;
        return <article className="panel catalog-card" key={item.id}>
        <div>
          <h3>{item.name}</h3>
          {item.featured && <strong>Destacado</strong>}
          <p>{item.description}</p>
          {item.ingredients && <p>Ingredientes: {item.ingredients}</p>}
          {item.flavorProfile && <p>Sabor: {item.flavorProfile}</p>}
          {item.price !== null && <strong className="catalog-price">{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(item.price)}</strong>}
        </div>
        <span className={`catalog-availability ${item.available ? 'available' : ''}`}>{!item.available ? 'No disponible' : item.effectiveLimit === null ? 'Sin pedido anticipado' : `${item.remaining} de ${item.effectiveLimit} disponibles`}</span>
        {canManage && (!item.available || item.effectiveLimit === null) && affected > 0 && <div className="form-error" role="alert">{affected} reservas vigentes solicitaron este producto. <button type="button" className="text-button" onClick={() => onNavigate('reservas')}>Revisar reservas</button></div>}
        {item.available && item.effectiveLimit !== null && item.remaining === 0 && <p>Agotado para la fecha seleccionada.</p>}
        {canManage && <div className="catalog-actions">
          <button className="button button-quiet" onClick={() => { setEditing({ ...item }); setError(''); }}>Editar</button>
          <button className="button button-quiet" onClick={() => remove(item)}>Eliminar</button>
          <label className="field"><span className="field-label">Cupo para {date}</span><input type="number" min="1" max="65535" value={limits[item.id] ?? ''} onChange={(event) => setLimits((current) => ({ ...current, [item.id]: event.target.value }))} /></label>
          <button className="button button-quiet" disabled={!limits[item.id]} onClick={() => saveLimit(item)}>Guardar cupo del día</button>
        </div>}
      </article>})}</div>
    </section>)}
    {editing && <Modal title={editing.id ? 'Editar producto' : 'Nuevo producto'} subtitle="Actualiza el catálogo visible para clientes." onClose={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label className="field"><span className="field-label">Categoría</span><select value={editing.category} onChange={(event) => update('category', event.target.value)}><option>Entradas</option><option>Platos</option><option>Bebidas</option><option>Cócteles</option></select></label>
        <label className="field"><span className="field-label">Nombre</span><input required maxLength="100" value={editing.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label className="field form-span"><span className="field-label">Descripción</span><textarea rows="3" maxLength="500" value={editing.description} onChange={(event) => update('description', event.target.value)} /></label>
        <label className="field form-span"><span className="field-label">Ingredientes principales</span><textarea rows="2" maxLength="500" value={editing.ingredients || ''} onChange={(event) => update('ingredients', event.target.value)} /></label>
        <label className="field form-span"><span className="field-label">Perfil de sabor</span><input maxLength="200" value={editing.flavorProfile || ''} onChange={(event) => update('flavorProfile', event.target.value)} /></label>
        <label className="field"><span className="field-label">Precio opcional en COP</span><input type="number" min="0" step="0.01" value={editing.price ?? ''} onChange={(event) => update('price', event.target.value)} /></label>
        <label className="field"><span className="field-label">Cupo diario predeterminado</span><input type="number" min="1" max="65535" value={editing.dailyLimit ?? ''} onChange={(event) => update('dailyLimit', event.target.value)} /></label>
        <label className="field catalog-check"><input type="checkbox" checked={editing.available} onChange={(event) => update('available', event.target.checked)} />Disponible</label>
        <label className="field catalog-check"><input type="checkbox" checked={Boolean(editing.featured)} onChange={(event) => update('featured', event.target.checked)} />Destacado</label>
        {error && <div className="form-error form-span" role="alert">{error}</div>}
        <div className="modal-actions form-span"><button type="button" className="button button-quiet" onClick={() => setEditing(null)}>Cancelar</button><button className="button button-primary" disabled={busy}>{busy ? 'Guardando...' : 'Guardar producto'}</button></div>
      </form>
    </Modal>}
  </>;
}

export default MenuPage;
