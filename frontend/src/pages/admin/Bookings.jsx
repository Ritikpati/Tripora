import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, Field, Modal, PaymentBadge, Spinner, StatusBadge, useAsync } from '../../components/ui';
import { fmtDate, money } from '../../lib/format';
import { RefundBreakdown } from '../../components/CancelDialog';

const STATUSES = ['Pending Payment', 'Confirmed', 'Cancelled', 'Refund Processing', 'Refunded'];

function ConfirmDialog({ booking, onClose, onDone }) {
  const [ref, setRef] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/admin/bookings/${encodeURIComponent(booking.BookingID)}/confirm`, { method: 'POST', auth: 'admin', body: { paymentReference: ref } }); onDone('Booking confirmed.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Confirm ${booking.BookingID}`} onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <p className="text-sm text-slate-600">A booking can be confirmed only with a verified payment. Enter the reference of the payment you received ({money(booking.TotalAmount)}), e.g. a bank transfer or receipt number.</p>
        <Field label="Payment reference"><input className="input" required minLength={4} maxLength={64} value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={onClose}>Close</button><button className="btn-primary" disabled={busy}>{busy ? 'Confirming…' : 'Confirm booking'}</button></div>
      </form>
    </Modal>
  );
}

function CancelAdmin({ booking, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const go = async () => {
    setBusy(true); setErr('');
    try { setResult(await api(`/admin/bookings/${encodeURIComponent(booking.BookingID)}/cancel`, { method: 'POST', auth: 'admin', body: { reason } })); onDone('Booking cancelled.', true); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Cancel ${booking.BookingID}`} onClose={onClose}>
      {result ? (
        <div className="space-y-4"><Alert kind="success">Cancelled. {result.refund ? 'A refund request was created for review in Refund Management.' : 'No refund applies.'}</Alert><RefundBreakdown c={result.cancellation} /><div className="flex justify-end"><button className="btn-primary" onClick={onClose}>Close</button></div></div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">The standard refund policy is applied automatically. Seats are released.</p>
          <Field label="Reason"><textarea className="input" rows="2" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Alert>{err}</Alert>
          <div className="flex justify-end gap-3"><button className="btn-ghost" onClick={onClose}>Close</button><button className="btn-danger" disabled={busy} onClick={go}>{busy ? 'Cancelling…' : 'Cancel booking'}</button></div>
        </div>
      )}
    </Modal>
  );
}

export default function Bookings() {
  const [f, setF] = useState({ bookingId: '', destination: '', status: '', dateFrom: '', dateTo: '' });
  const [applied, setApplied] = useState(f);
  const { data, error, loading, reload } = useAsync(() => api('/admin/bookings', { auth: 'admin', query: applied }), [JSON.stringify(applied)]);
  const [dlg, setDlg] = useState(null);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const done = (text, keepOpen) => { setMsg(text); if (!keepOpen) setDlg(null); reload(); };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Booking management</h1>
      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <input className="input lg:col-span-2" placeholder="Search Booking ID" aria-label="Booking ID" value={f.bookingId} onChange={set('bookingId')} />
        <input className="input" placeholder="Destination" aria-label="Destination" value={f.destination} onChange={set('destination')} />
        <select className="input" aria-label="Status" value={f.status} onChange={set('status')}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <input className="input" type="date" aria-label="Travel date from" value={f.dateFrom} onChange={set('dateFrom')} title="Travel date from" />
        <input className="input" type="date" aria-label="Travel date to" value={f.dateTo} onChange={set('dateTo')} title="Travel date to" />
        <div className="flex gap-2 sm:col-span-2 lg:col-span-6"><button className="btn-primary btn-sm">Apply filters</button><button type="button" className="btn-ghost btn-sm" onClick={() => { const c = { bookingId: '', destination: '', status: '', dateFrom: '', dateTo: '' }; setF(c); setApplied(c); }}>Clear</button></div>
      </form>
      {msg ? <Alert kind="success">{msg}</Alert> : null}
      {loading ? <Spinner /> : null}
      <Alert>{error}</Alert>
      {data ? (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead><tr>{['Booking ID', 'Customer', 'Package', 'Travel', 'Travellers', 'Amount', 'Payment', 'Status', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.bookings.map((b) => (
                <tr key={b.BookingID} className="hover:bg-slate-50">
                  <td className="td font-mono text-xs">{b.BookingID}</td>
                  <td className="td"><p className="font-medium">{b.CustomerName}</p><p className="text-xs text-slate-400">{b.Email}</p></td>
                  <td className="td">{b.PackageName}<p className="text-xs text-slate-400">{b.Destination}</p></td>
                  <td className="td whitespace-nowrap">{fmtDate(b.TravelDate)}</td><td className="td">{b.Travellers}</td>
                  <td className="td whitespace-nowrap">{money(b.TotalAmount)}</td>
                  <td className="td"><PaymentBadge status={b.PaymentStatus} /></td><td className="td"><StatusBadge status={b.BookingStatus} /></td>
                  <td className="td"><div className="flex gap-2">
                    {b.BookingStatus === 'Pending Payment' ? <button className="btn-outline btn-sm" onClick={() => setDlg({ type: 'confirm', b })}>Confirm</button> : null}
                    {['Pending Payment', 'Confirmed'].includes(b.BookingStatus) ? <button className="btn-ghost btn-sm text-red-600" onClick={() => setDlg({ type: 'cancel', b })}>Cancel</button> : null}
                  </div></td>
                </tr>
              ))}
              {!data.bookings.length ? <tr><td className="td text-slate-500" colSpan="9">No bookings match these filters.</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}
      {dlg && dlg.type === 'confirm' ? <ConfirmDialog booking={dlg.b} onClose={() => setDlg(null)} onDone={done} /> : null}
      {dlg && dlg.type === 'cancel' ? <CancelAdmin booking={dlg.b} onClose={() => setDlg(null)} onDone={done} /> : null}
    </div>
  );
}
