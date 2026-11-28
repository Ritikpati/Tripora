import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, Badge, Field, Modal, Spinner, useAsync } from '../../components/ui';
import { fmtDate, fmtDateTime, money } from '../../lib/format';

const tone = { Pending: 'amber', Approved: 'green', Rejected: 'red' };

function Decision({ refund, mode, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const approve = mode === 'approve';
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/admin/refunds/${encodeURIComponent(refund.RefundID)}/${mode}`, { method: 'POST', auth: 'admin', body: { note } }); onDone(approve ? 'Refund approved.' : 'Refund rejected.'); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${approve ? 'Approve' : 'Reject'} refund ${refund.RefundID}`} onClose={onClose}>
      <form onSubmit={go} className="space-y-4">
        <p className="text-sm text-slate-600">Booking {refund.BookingID} · refund {money(refund.RefundAmount)} ({refund.RefundPercentage}%).</p>
        {approve ? <Alert kind="warn">Approve only after you have actually paid {money(refund.RefundAmount)} back to the customer. Approving marks the booking as Refunded.</Alert> : null}
        <Field label={approve ? 'Note (optional, e.g. payout reference)' : 'Reason for rejection (shown to the customer)'}>
          <textarea className="input" rows="3" required={!approve} minLength={approve ? 0 : 3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={onClose}>Close</button><button className={approve ? 'btn-primary' : 'btn-danger'} disabled={busy}>{busy ? 'Saving…' : approve ? 'Approve refund' : 'Reject refund'}</button></div>
      </form>
    </Modal>
  );
}

export default function Refunds() {
  const [status, setStatus] = useState('Pending');
  const { data, error, loading, reload } = useAsync(() => api('/admin/refunds', { auth: 'admin', query: { status } }), [status]);
  const [dlg, setDlg] = useState(null);
  const [msg, setMsg] = useState('');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Refund management</h1>
        <select className="input max-w-[200px]" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="Pending">Pending</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option><option value="">All</option>
        </select>
      </div>
      {msg ? <Alert kind="success">{msg}</Alert> : null}
      {loading ? <Spinner /> : null}<Alert>{error}</Alert>
      {data ? (
        <div className="card overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
          <thead><tr>{['Refund ID', 'Booking', 'Customer', 'Travel', 'Booking amt', 'Refund', 'Requested', 'Status', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.refunds.map((r) => (
              <tr key={r.RefundID} className="hover:bg-slate-50">
                <td className="td font-mono text-xs">{r.RefundID}</td><td className="td font-mono text-xs">{r.BookingID}</td>
                <td className="td">{r.CustomerName}<p className="text-xs text-slate-400">{r.PackageName}</p></td><td className="td whitespace-nowrap">{fmtDate(r.TravelDate)}</td>
                <td className="td whitespace-nowrap">{money(r.BookingAmount)}</td><td className="td whitespace-nowrap font-semibold">{money(r.RefundAmount)} <span className="text-xs font-normal text-slate-400">({r.RefundPercentage}%)</span></td>
                <td className="td whitespace-nowrap">{fmtDateTime(r.RequestedAt)}</td>
                <td className="td"><Badge tone={tone[r.RefundStatus]}>{r.RefundStatus}</Badge>{r.AdminNote ? <p className="mt-1 max-w-[180px] text-xs text-slate-400">{r.AdminNote}</p> : null}</td>
                <td className="td">{r.RefundStatus === 'Pending' ? <div className="flex gap-2"><button className="btn-primary btn-sm" onClick={() => setDlg({ r, mode: 'approve' })}>Approve</button><button className="btn-ghost btn-sm text-red-600" onClick={() => setDlg({ r, mode: 'reject' })}>Reject</button></div> : '—'}</td>
              </tr>
            ))}
            {!data.refunds.length ? <tr><td className="td text-slate-500" colSpan="9">No refund requests.</td></tr> : null}
          </tbody></table></div>
      ) : null}
      {dlg ? <Decision refund={dlg.r} mode={dlg.mode} onClose={() => setDlg(null)} onDone={(t) => { setMsg(t); setDlg(null); reload(); }} /> : null}
    </div>
  );
}
