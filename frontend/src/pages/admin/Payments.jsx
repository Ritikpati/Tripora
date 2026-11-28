import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, PaymentBadge, Spinner, useAsync } from '../../components/ui';
import { fmtDateTime, money } from '../../lib/format';

export default function Payments() {
  const [f, setF] = useState({ paymentId: '', bookingId: '', status: '' });
  const [applied, setApplied] = useState(f);
  const { data, error, loading } = useAsync(() => api('/admin/payments', { auth: 'admin', query: applied }), [JSON.stringify(applied)]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Payment management</h1>
      <form className="card grid gap-3 p-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <input className="input" placeholder="Search Payment ID" aria-label="Payment ID" value={f.paymentId} onChange={set('paymentId')} />
        <input className="input" placeholder="Booking ID" aria-label="Booking ID" value={f.bookingId} onChange={set('bookingId')} />
        <select className="input" aria-label="Status" value={f.status} onChange={set('status')}><option value="">All statuses</option><option value="SUCCESS">Paid</option><option value="INITIATED">Initiated</option><option value="FAILED">Failed</option></select>
        <button className="btn-primary btn-sm">Apply</button>
      </form>
      {loading ? <Spinner /> : null}<Alert>{error}</Alert>
      {data ? (
        <div className="card overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
          <thead><tr>{['Payment ID', 'Booking', 'Amount', 'Method', 'Reference', 'Status', 'Refunded', 'Created'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.payments.map((p) => (
              <tr key={p.PaymentID} className="hover:bg-slate-50">
                <td className="td font-mono text-xs">{p.PaymentID}</td><td className="td font-mono text-xs">{p.BookingID}</td><td className="td whitespace-nowrap">{money(p.Amount)}</td>
                <td className="td">{p.PaymentMethod}{p.Mode === 'simulation' ? <span className="ml-1 text-xs text-amber-600">(test)</span> : null}</td>
                <td className="td font-mono text-xs">{p.TransactionReference || '—'}</td><td className="td"><PaymentBadge status={p.PaymentStatus} /></td>
                <td className="td">{p.RefundedAmount ? money(p.RefundedAmount) : '—'}</td><td className="td whitespace-nowrap">{fmtDateTime(p.CreatedAt)}</td>
              </tr>
            ))}
            {!data.payments.length ? <tr><td className="td text-slate-500" colSpan="8">No payments found.</td></tr> : null}
          </tbody></table></div>
      ) : null}
    </div>
  );
}
