import React, { useState } from 'react';
import { Field, formatDate } from '../../components/ui/Shared';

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

export default CancellationApproval;
