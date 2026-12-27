import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { PageHeading, EmptyState, Modal } from '../../components/ui/Shared';

const emptyItem = () => ({ category: 'Platos', name: '', description: '', price: '', available: true });

function MenuPage({ user }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canManage = user?.role === 'superadmin';

  const reload = async () => setItems(await api.catalog());

  useEffect(() => {
    reload().catch((issue) => setError(issue.message));
  }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.saveCatalogItem(editing);
      await reload();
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
    {!items && !error && <section className="panel"><EmptyState icon="menu" title="Cargando menú" description="Consultando los productos disponibles." /></section>}
    {items?.length === 0 && <section className="panel"><EmptyState icon="menu" title="El menú está vacío" description="Los productos aparecerán cuando se registren." /></section>}
    {categories.map((category) => <section className="catalog-section" key={category}>
      <h2>{category}</h2>
      <div className="catalog-grid">{items.filter((item) => item.category === category).map((item) => <article className="panel catalog-card" key={item.id}>
        <div>
          <h3>{item.name}</h3>
          <p>{item.description}</p>
          {item.price !== null && <strong className="catalog-price">{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(item.price)}</strong>}
        </div>
        <span className={`catalog-availability ${item.available ? 'available' : ''}`}>{item.available ? 'Disponible' : 'No disponible'}</span>
        {canManage && <div className="catalog-actions">
          <button className="button button-quiet" onClick={() => { setEditing({ ...item }); setError(''); }}>Editar</button>
          <button className="button button-quiet" onClick={() => remove(item)}>Eliminar</button>
        </div>}
      </article>)}</div>
    </section>)}
    {editing && <Modal title={editing.id ? 'Editar producto' : 'Nuevo producto'} subtitle="Actualiza el catálogo visible para clientes." onClose={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label className="field"><span className="field-label">Categoría</span><select value={editing.category} onChange={(event) => update('category', event.target.value)}><option>Platos</option><option>Bebidas</option><option>Cócteles</option></select></label>
        <label className="field"><span className="field-label">Nombre</span><input required maxLength="100" value={editing.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label className="field form-span"><span className="field-label">Descripción</span><textarea rows="3" maxLength="500" value={editing.description} onChange={(event) => update('description', event.target.value)} /></label>
        <label className="field"><span className="field-label">Precio opcional en COP</span><input type="number" min="0" step="0.01" value={editing.price ?? ''} onChange={(event) => update('price', event.target.value)} /></label>
        <label className="field catalog-check"><input type="checkbox" checked={editing.available} onChange={(event) => update('available', event.target.checked)} />Disponible</label>
        {error && <div className="form-error form-span" role="alert">{error}</div>}
        <div className="modal-actions form-span"><button type="button" className="button button-quiet" onClick={() => setEditing(null)}>Cancelar</button><button className="button button-primary" disabled={busy}>{busy ? 'Guardando...' : 'Guardar producto'}</button></div>
      </form>
    </Modal>}
  </>;
}

export default MenuPage;
