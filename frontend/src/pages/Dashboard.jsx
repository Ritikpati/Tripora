import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../components/AuthContext';
import CancelDialog from '../components/CancelDialog';
import { Alert, Empty, Field, PaymentBadge, Spinner, StatCard, StatusBadge, useAsync } from '../components/ui';
import { fmtDate, money, todayStr } from '../lib/format';
import { downloadReceipt } from '../lib/receipt';
import { normalizePhone } from '../lib/auth';

function Profile() {
  const { data, error, loading, reload } = useAsync(() => api('/profile', { auth: 'user' }), []);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const p = data && data.profile;
  const form = f || (p ? { name: p.Name || '', phone: p.Phone || '', address: p.Address || '' } : null);
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const set = (k) => (e) => setF({ ...form, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setMsg({ kind: '', text: '' });
    const phone = normalizePhone(form.phone);
    if (!phone) return setMsg({ kind: 'error', text: 'Enter a valid mobile number.' });
    setBusy(true);
    try { await api('/profile', { method: 'PUT', auth: 'user', body: { name: form.name, phone, address: form.address } }); setF(null); reload(); setMsg({ kind: 'success', text: 'Profile updated.' }); }
    catch (ex) { setMsg({ kind: 'error', text: ex.message }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="card max-w-xl space-y-4 p-6">
      <h2 className="text-lg font-semibold">My Profile</h2>
      <Field label="Email" hint="Your email is your login and cannot be changed here."><input className="input bg-slate-50" readOnly value={p.Email} /></Field>
      <Field label="Full Name"><input className="input" required minLength={2} value={form.name} onChange={set('name')} /></Field>
      <Field label="Mobile Number"><input className="input" required value={form.phone} onChange={set('phone')} /></Field>
      <Field label="Address"><textarea className="input" rows="2" maxLength={300} value={form.address} onChange={set('address')} /></Field>
      <p className="text-xs text-slate-400">Member since {fmtDate(p.CreatedAt)}</p>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Update profile'}</button>
    </form>
  );
}

function MyBookings({ bookings, reload }) {
  const [cancelId, setCancelId] = useState('');
  const [msg, setMsg] = useState('');
  const today = todayStr();
  const receipt = async (id) => {
    setMsg('');
    try {
      const d = await api(`/bookings/${encodeURIComponent(id)}`, { auth: 'user' });
      downloadReceipt(d.booking, d.payments.find((x) => x.PaymentStatus === 'SUCCESS'));
    } catch (ex) { setMsg(ex.message); }
  };
  if (!bookings.length) return <Empty title="No bookings yet">Pick a package and your trips will show up here. <Link to="/packages" className="font-medium text-brand-700">Browse packages</Link></Empty>;
  return (
    <>
      <Alert>{msg}</Alert>
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead><tr>{['Booking ID', 'Package', 'Travel Date', 'Travellers', 'Total Amount', 'Payment', 'Status', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {bookings.map((b) => {
              const paid = b.PaymentStatus === 'Paid';
              const cancellable = b.BookingStatus === 'Pending Payment' || (b.BookingStatus === 'Confirmed' && b.TravelDate >= today);
              return (
                <tr key={b.BookingID} className="hover:bg-slate-50">
                  <td className="td font-mono text-xs">{b.BookingID}</td>
                  <td className="td font-medium">{b.PackageName}</td>
                  <td className="td whitespace-nowrap">{fmtDate(b.TravelDate)}</td>
                  <td className="td">{b.Travellers}</td>
                  <td className="td whitespace-nowrap">{money(b.TotalAmount)}</td>
                  <td className="td"><PaymentBadge status={b.PaymentStatus} /></td>
                  <td className="td"><StatusBadge status={b.BookingStatus} /></td>
                  <td className="td"><div className="flex flex-wrap gap-2">
                    <Link className="btn-outline btn-sm" to={`/bookings/${b.BookingID}`}>View Details</Link>
                    {b.BookingStatus === 'Pending Payment' ? <Link className="btn-accent btn-sm" to={`/payment/${b.BookingID}`}>Pay Now</Link> : null}
                    {paid ? <button className="btn-ghost btn-sm" onClick={() => receipt(b.BookingID)}>Download Receipt</button> : null}
                    {cancellable ? <button className="btn-ghost btn-sm text-red-600" onClick={() => setCancelId(b.BookingID)}>Cancel Booking</button> : null}
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {cancelId ? <CancelDialog bookingId={cancelId} onClose={() => setCancelId('')} onDone={reload} /> : null}
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const { data, error, loading, reload } = useAsync(() => api('/bookings', { auth: 'user' }), []);
  const bookings = data ? data.bookings : [];
  const stats = useMemo(() => {
    const today = todayStr();
    return {
      total: bookings.length,
      upcoming: bookings.filter((b) => b.BookingStatus === 'Confirmed' && b.ReturnDate >= today).length,
      completed: bookings.filter((b) => b.BookingStatus === 'Confirmed' && b.ReturnDate < today).length,
      cancelled: bookings.filter((b) => ['Cancelled', 'Refund Processing', 'Refunded'].includes(b.BookingStatus)).length,
    };
  }, [bookings]);
  const go = (t) => setParams(t === 'overview' ? {} : { tab: t });
  const tabs = [['overview', 'Overview'], ['bookings', 'My Bookings'], ['profile', 'My Profile']];

  return (
    <div className="container-x py-10">
      <div className="rounded-3xl bg-gradient-to-r from-brand-700 to-brand-500 p-8 text-white animate-fadeUp">
        <p className="text-brand-100">Welcome back,</p>
        <h1 className="text-3xl font-bold">{user.name} 👋</h1>
        <p className="mt-1 text-sm text-brand-50">Ready for your next adventure?</p>
        <Link to="/packages" className="btn mt-4 bg-white text-brand-700 hover:bg-brand-50">Explore packages</Link>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => go(id)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      <div className="mt-6">
        {loading && tab !== 'profile' ? <Spinner /> : null}
        {tab !== 'profile' ? <Alert>{error}</Alert> : null}
        {tab === 'overview' && !loading && !error ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Bookings" value={stats.total} />
              <StatCard label="Upcoming Trips" value={stats.upcoming} tone="green" />
              <StatCard label="Completed Trips" value={stats.completed} tone="blue" />
              <StatCard label="Cancelled Trips" value={stats.cancelled} tone="red" />
            </div>
            <h2 className="mb-3 mt-8 text-lg font-semibold">Recent bookings</h2>
            <MyBookings bookings={bookings.slice(0, 5)} reload={reload} />
            {bookings.length > 5 ? <button className="btn-outline mt-4" onClick={() => go('bookings')}>View all bookings</button> : null}
          </>
        ) : null}
        {tab === 'bookings' && !loading && !error ? <MyBookings bookings={bookings} reload={reload} /> : null}
        {tab === 'profile' ? <Profile /> : null}
      </div>
    </div>
  );
}
