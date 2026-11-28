import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, Spinner, StatCard, useAsync } from '../../components/ui';
import { money } from '../../lib/format';

export default function Overview() {
  const { data, error, loading } = useAsync(() => api('/admin/dashboard', { auth: 'admin' }), []);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const reminders = async () => {
    setBusy(true); setMsg({ kind: '', text: '' });
    try { const r = await api('/admin/reminders/send', { method: 'POST', auth: 'admin', body: {} }); setMsg({ kind: 'success', text: `Travel reminders sent for ${r.sent} booking(s).` }); }
    catch (e) { setMsg({ kind: 'error', text: e.message }); } finally { setBusy(false); }
  };
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const s = data.stats;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Dashboard overview</h1>
        <button className="btn-outline btn-sm" disabled={busy} onClick={reminders}>{busy ? 'Sending…' : 'Send travel reminders'}</button>
      </div>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Registered Users" value={s.totalUsers} />
        <StatCard label="Total Packages" value={s.totalPackages} hint={`${s.activePackages} active`} tone="blue" />
        <StatCard label="Total Bookings" value={s.totalBookings} tone="green" />
        <StatCard label="Total Revenue" value={money(s.totalRevenue)} tone="green" hint={`Collected ${money(s.grossRevenue)} − refunded ${money(s.refundedAmount)}`} />
        <StatCard label="Pending Payments" value={s.pendingPayments} tone="amber" />
        <StatCard label="Cancelled Bookings" value={s.cancelledBookings} tone="red" />
        <StatCard label="Pending Refund Requests" value={s.pendingRefundRequests} tone="amber" />
      </div>
      <div className="card p-5">
        <h2 className="font-semibold">Bookings by status</h2>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {Object.entries(s.bookingsByStatus).map(([k, v]) => <span key={k} className="rounded-full bg-slate-100 px-3 py-1"><strong>{v}</strong> {k}</span>)}
        </div>
      </div>
    </div>
  );
}
