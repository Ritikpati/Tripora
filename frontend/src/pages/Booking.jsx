import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../components/AuthContext';
import { Alert, Field, SafeImage, Spinner, useAsync } from '../components/ui';
import { money, todayStr } from '../lib/format';
import { normalizePhone } from '../lib/auth';

export default function BookingForm() {
  const { packageId } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, error, loading } = useAsync(() => api(`/packages/${encodeURIComponent(packageId)}`), [packageId]);
  const [f, setF] = useState({ customerName: '', email: '', phone: '', travelDate: '', returnDate: '', adults: 2, children: 0, pickupLocation: '', specialRequests: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setF((cur) => ({ ...cur, customerName: cur.customerName || user.name || '', email: cur.email || user.email || '' }));
    api('/profile', { auth: 'user' }).then((r) => setF((cur) => ({ ...cur, customerName: r.profile.Name || cur.customerName, phone: cur.phone || r.profile.Phone || '' }))).catch(() => {});
  }, [user]);

  const p = data && data.package;
  const travellers = (Number(f.adults) || 0) + (Number(f.children) || 0);
  const total = useMemo(() => (p ? p.Price * travellers : 0), [p, travellers]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (loading) return <Spinner />;
  if (error) return <div className="container-x py-16"><Alert>{error}</Alert></div>;

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const phone = normalizePhone(f.phone);
    if (!phone) return setErr('Enter a valid mobile number, for example 9876543210.');
    if (f.returnDate < f.travelDate) return setErr('Return date cannot be before the travel date.');
    if (travellers < 1) return setErr('At least one adult is required.');
    if (travellers > p.AvailableSeats) return setErr(`Only ${p.AvailableSeats} seat(s) are available.`);
    setBusy(true);
    try {
      const r = await api('/bookings', { method: 'POST', auth: 'user', body: { ...f, packageId, phone, adults: Number(f.adults), children: Number(f.children) } });
      nav(`/payment/${r.booking.BookingID}`, { replace: true });
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="container-x py-10">
      <h1 className="text-3xl font-bold text-slate-900">Book your trip</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <form onSubmit={submit} className="card space-y-4 p-6">
          <Field label="Selected Package"><input className="input bg-slate-50" readOnly value={p.Name} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer Name"><input className="input" required minLength={2} value={f.customerName} onChange={set('customerName')} /></Field>
            <Field label="Email"><input className="input" type="email" required value={f.email} onChange={set('email')} /></Field>
            <Field label="Phone Number"><input className="input" type="tel" required value={f.phone} onChange={set('phone')} /></Field>
            <Field label="Pickup Location"><input className="input" required minLength={2} value={f.pickupLocation} onChange={set('pickupLocation')} placeholder="City / airport / station" /></Field>
            <Field label="Travel Date"><input className="input" type="date" required min={todayStr(1)} value={f.travelDate} onChange={(e) => setF({ ...f, travelDate: e.target.value, returnDate: f.returnDate < e.target.value ? '' : f.returnDate })} /></Field>
            <Field label="Return Date"><input className="input" type="date" required min={f.travelDate || todayStr(1)} value={f.returnDate} onChange={set('returnDate')} /></Field>
            <Field label="Number of Adults"><input className="input" type="number" required min="1" max="20" value={f.adults} onChange={set('adults')} /></Field>
            <Field label="Number of Children"><input className="input" type="number" min="0" max="20" value={f.children} onChange={set('children')} /></Field>
          </div>
          <Field label="Special Requests"><textarea className="input" rows="3" maxLength={500} value={f.specialRequests} onChange={set('specialRequests')} /></Field>
          <Alert>{err}</Alert>
          <button className="btn-accent w-full py-3" disabled={busy || p.AvailableSeats <= 0}>{busy ? 'Creating booking…' : 'Continue to payment'}</button>
        </form>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <SafeImage src={p.Images && p.Images[0]} alt={p.Name} className="h-40 w-full object-cover" />
            <div className="space-y-3 p-5">
              <h2 className="font-semibold text-slate-900">{p.Name}</h2>
              <p className="text-sm text-slate-500">📍 {p.Destination} · 🕒 {p.Duration}</p>
              <dl className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Price per person</dt><dd>{money(p.Price)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Travellers</dt><dd>{travellers}</dd></div>
                <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-brand-700"><dt>Total</dt><dd>{money(total)}</dd></div>
              </dl>
              <p className="text-xs text-slate-400">Seats are held for you until you pay or cancel. The final amount is calculated again on the server.</p>
              <Link to={`/packages/${p.PackageID}`} className="text-xs font-medium text-brand-700 hover:underline">View package details</Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
