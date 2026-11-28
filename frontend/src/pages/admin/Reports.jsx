import { api } from '../../lib/api';
import { Alert, Spinner, StatCard, useAsync } from '../../components/ui';
import { money } from '../../lib/format';

export default function Reports() {
  const { data, error, loading } = useAsync(() => api('/admin/reports', { auth: 'admin', query: { months: 12 } }), []);
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const r = data.reports;
  const max = Math.max(1, ...r.monthlyRevenue.map((m) => m.net));
  const ps = r.paymentStats;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reports</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Bookings" value={r.totalBookings} />
        <StatCard label="Cancelled Bookings" value={r.cancelledBookings.count} tone="red" hint={`Value ${money(r.cancelledBookings.amount)}`} />
        <StatCard label="Successful Payments" value={ps.SUCCESS.count} tone="green" hint={money(ps.SUCCESS.amount)} />
        <StatCard label="Payment Success Rate" value={r.paymentSuccessRate === null ? '—' : `${r.paymentSuccessRate}%`} tone="blue" hint="Success vs failed attempts" />
      </div>

      <section className="card p-5">
        <h2 className="font-semibold">Monthly revenue (last {r.months} months)</h2>
        <div className="mt-4 space-y-2">
          {r.monthlyRevenue.map((m) => (
            <div key={m.month} className="grid grid-cols-[70px_1fr_auto] items-center gap-3 text-sm">
              <span className="text-slate-500">{m.month}</span>
              <div className="h-5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${m.month} net revenue ${money(m.net)}`}><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(m.net / max) * 100}%` }} /></div>
              <span className="w-56 text-right tabular-nums text-slate-600">{money(m.net)} <span className="text-xs text-slate-400">· {m.bookings} bookings</span></span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-400">Net = successful payments minus approved refunds, grouped by payment month.</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto p-5">
          <h2 className="font-semibold">Popular packages</h2>
          <table className="mt-3 min-w-full text-sm"><thead><tr><th className="th">Package</th><th className="th">Bookings</th><th className="th">Travellers</th><th className="th">Revenue</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {r.popularPackages.map((p) => <tr key={p.PackageID}><td className="td font-medium">{p.PackageName}</td><td className="td">{p.bookings}</td><td className="td">{p.travellers}</td><td className="td">{money(p.revenue)}</td></tr>)}
              {!r.popularPackages.length ? <tr><td className="td text-slate-500" colSpan="4">No confirmed bookings yet.</td></tr> : null}
            </tbody></table>
        </section>
        <section className="card overflow-x-auto p-5">
          <h2 className="font-semibold">Payment statistics</h2>
          <table className="mt-3 min-w-full text-sm"><thead><tr><th className="th">Status</th><th className="th">Count</th><th className="th">Amount</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {[['SUCCESS', 'Paid'], ['INITIATED', 'Initiated'], ['FAILED', 'Failed']].map(([k, l]) => <tr key={k}><td className="td">{l}</td><td className="td">{ps[k].count}</td><td className="td">{money(ps[k].amount)}</td></tr>)}
            </tbody></table>
        </section>
      </div>
    </div>
  );
}
