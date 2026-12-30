import React from 'react';
import Icon from './Icon';

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function StatCard({ icon, label, value, note, tone, context = 'Hoy' }) {
  return <article className={`stat-card ${tone}`}><div className="stat-card-top"><span className="stat-icon"><Icon name={icon} /></span><span className="stat-context">{context}</span></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-note">{note}</div></article>;
}

function EmptyState({ icon, title, description, action, compact = false }) {
  return <div className={`empty-state ${compact ? 'compact' : ''}`}><div className="empty-icon"><Icon name={icon} size={22} /></div><strong>{title}</strong><p>{description}</p>{action}</div>;
}

function StatusBadge({ status }) {
  const css = status?.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll(' ', '-') || 'pendiente';

  return <span className={`status-badge ${css}`}>{status}</span>;
}


function formatDate(value) { if (!value) return 'Sin fecha'; return new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00`)); }

function Field({ label, required, wide, children }) { return <label className={`field ${wide ? 'form-span' : ''}`}><span className="field-label">{label}{required && <i> *</i>}</span>{children}</label>; }
function Modal({ title, subtitle, onClose, children, className = '' }) { return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><h2 id="modal-title">{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><Icon name="close" /></button></div>{children}</section></div>; }

export { PageHeading, StatCard, EmptyState, StatusBadge, formatDate, Field, Modal };
