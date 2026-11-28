import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../components/AuthContext';
import { Alert, Field, SafeImage, Spinner, Stars, useAsync } from '../components/ui';
import { fmtDate, money } from '../lib/format';

function ReviewForm({ packageId, onDone }) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      await api('/reviews', { method: 'POST', auth: 'user', body: { packageId, rating: Number(rating), review } });
      setReview(''); setMsg({ kind: 'success', text: 'Thanks! Your review has been added.' }); onDone();
    } catch (err) { setMsg({ kind: 'error', text: err.message }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-6 space-y-3 rounded-2xl bg-slate-50 p-4">
      <p className="font-semibold text-slate-800">Write a review</p>
      <p className="text-xs text-slate-500">Available to customers with a confirmed booking for this package.</p>
      <Field label="Rating">
        <select className="input" value={rating} onChange={(e) => setRating(e.target.value)}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
        </select>
      </Field>
      <Field label="Your review"><textarea className="input" rows="3" required minLength={5} maxLength={1000} value={review} onChange={(e) => setReview(e.target.value)} /></Field>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <button className="btn-primary btn-sm" disabled={busy}>{busy ? 'Submitting…' : 'Submit review'}</button>
    </form>
  );
}

export default function PackageDetails() {
  const { packageId } = useParams();
  const { user } = useAuth();
  const loc = useLocation();
  const { data, error, loading, reload } = useAsync(() => api(`/packages/${encodeURIComponent(packageId)}`), [packageId]);
  const [active, setActive] = useState(0);

  if (loading) return <Spinner />;
  if (error) return <div className="container-x py-16"><Alert>{error}</Alert><Link to="/packages" className="btn-outline mt-4">Back to packages</Link></div>;
  const p = data.package;
  const images = p.Images && p.Images.length ? p.Images : [''];
  const soldOut = p.AvailableSeats <= 0;

  return (
    <div className="container-x py-10">
      <Link to="/packages" className="text-sm font-medium text-brand-700 hover:underline">← All packages</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="overflow-hidden rounded-2xl"><SafeImage src={images[active]} alt={p.Name} className="h-72 w-full object-cover sm:h-96" /></div>
          {images.length > 1 ? (
            <div className="mt-3 flex gap-3 overflow-x-auto">
              {images.map((src, i) => (
                <button key={src + i} onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg ring-2 ${i === active ? 'ring-brand-500' : 'ring-transparent'}`}>
                  <SafeImage src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}

          <h1 className="mt-6 text-3xl font-bold text-slate-900">{p.Name}</h1>
          <p className="mt-2 text-slate-500">📍 {p.Destination} · 🕒 {p.Duration}</p>
          <div className="mt-2"><Stars value={p.Rating} count={p.ReviewCount} /></div>
          <p className="mt-4 leading-relaxed text-slate-600">{p.Description}</p>

          <section className="mt-8">
            <h2 className="text-xl font-semibold text-slate-900">Day-wise Itinerary</h2>
            <ol className="mt-4 space-y-4 border-l-2 border-brand-100 pl-6">
              {(p.Itinerary || []).map((d) => (
                <li key={d.day} className="relative">
                  <span className="absolute -left-[34px] grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{d.day}</span>
                  <p className="font-semibold text-slate-800">{d.title}</p>
                  <p className="text-sm text-slate-600">{d.description}</p>
                </li>
              ))}
              {!(p.Itinerary || []).length ? <li className="text-sm text-slate-500">Itinerary will be shared on confirmation.</li> : null}
            </ol>
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="card p-5"><h3 className="font-semibold">🏨 Hotel details</h3><p className="mt-1 text-sm text-slate-600">{p.Hotel || 'To be confirmed'}</p></div>
            <div className="card p-5"><h3 className="font-semibold">🚐 Transportation</h3><p className="mt-1 text-sm text-slate-600">{p.Transport || 'To be confirmed'}</p></div>
          </section>

          <section className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="card p-5"><h3 className="font-semibold text-green-700">✔ Inclusions</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">{(p.Inclusions || []).map((x) => <li key={x}>• {x}</li>)}</ul></div>
            <div className="card p-5"><h3 className="font-semibold text-red-600">✘ Exclusions</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">{(p.Exclusions || []).map((x) => <li key={x}>• {x}</li>)}</ul></div>
          </section>

          <section className="mt-6 card p-5">
            <h3 className="font-semibold">Cancellation policy</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
              {(data.cancellationPolicy || []).map((c) => <li key={c.label} className="flex justify-between gap-4"><span>{c.label}</span><span className="font-semibold">{c.refundPercentage ? `${c.refundPercentage}% refund` : 'No refund'}</span></li>)}
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-xl font-semibold text-slate-900">Traveller reviews</h2>
            {data.reviews.length === 0 ? <p className="mt-2 text-sm text-slate-500">No written reviews yet.</p> : null}
            <div className="mt-3 space-y-3">
              {data.reviews.map((r, i) => (
                <div key={i} className="card p-4"><div className="flex items-center justify-between"><p className="font-semibold">{r.UserName}</p><Stars value={r.Rating} /></div>
                  <p className="mt-1 text-sm text-slate-600">{r.Review}</p><p className="mt-1 text-xs text-slate-400">{fmtDate(r.CreatedAt)}</p></div>
              ))}
            </div>
            {user ? <ReviewForm packageId={p.PackageID} onDone={reload} /> : <p className="mt-4 text-sm text-slate-500"><Link to="/login" state={{ from: loc.pathname }} className="font-medium text-brand-700 hover:underline">Sign in</Link> to write a review.</p>}
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <p className="text-sm text-slate-500">Price per person</p>
            <p className="text-4xl font-extrabold text-brand-700">{money(p.Price)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Destination</dt><dd className="font-medium">{p.Destination}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Duration</dt><dd className="font-medium">{p.Duration}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Available seats</dt><dd className={`font-medium ${soldOut ? 'text-red-600' : ''}`}>{soldOut ? 'Sold out' : p.AvailableSeats}</dd></div>
            </dl>
            {soldOut ? <button className="btn-accent mt-5 w-full" disabled>Sold out</button> : <Link to={`/book/${p.PackageID}`} className="btn-accent mt-5 w-full py-3">Book Now</Link>}
            <p className="mt-3 text-center text-xs text-slate-400">Free cancellation rules apply as per policy.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
