import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Alert, Spinner, StatusBadge, useAsync } from '../components/ui';
import { fmtDate, money } from '../lib/format';

const METHODS = [
  { id: 'UPI', icon: '📱', hint: 'Pay with any UPI app' },
  { id: 'QR Code', icon: '▦', hint: 'Scan a QR code' },
  { id: 'Debit Card', icon: '💳', hint: 'Visa, Mastercard, RuPay' },
  { id: 'Credit Card', icon: '💳', hint: 'Visa, Mastercard, Amex' },
  { id: 'Net Banking', icon: '🏦', hint: 'All major banks' },
];

// Decorative, clearly labelled placeholder - NOT a scannable payment code.
function TestQr({ seed }) {
  const cells = useMemo(() => {
    let h = 0;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const out = [];
    for (let i = 0; i < 169; i += 1) { h = (h * 1664525 + 1013904223) >>> 0; out.push(h & 0x80000000 ? 1 : 0); }
    return out;
  }, [seed]);
  return (
    <div className="mx-auto w-44 text-center">
      <svg viewBox="0 0 13 13" className="h-44 w-44 rounded-lg bg-white p-1 ring-1 ring-slate-200" role="img" aria-label="Test QR placeholder">
        {cells.map((on, i) => (on ? <rect key={i} x={i % 13} y={Math.floor(i / 13)} width="1" height="1" fill="#0f172a" /> : null))}
      </svg>
      <p className="mt-1 text-xs font-semibold text-amber-700">TEST ONLY – not scannable</p>
    </div>
  );
}

export default function Payment() {
  const { bookingId } = useParams();
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api(`/bookings/${encodeURIComponent(bookingId)}`, { auth: 'user' }), [bookingId]);
  const [method, setMethod] = useState('UPI');
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);

  if (loading) return <Spinner />;
  if (error) return <div className="container-x py-16"><Alert>{error}</Alert></div>;
  const b = data.booking;

  if (b.BookingStatus !== 'Pending Payment') {
    return (
      <div className="container-x max-w-xl py-16 text-center">
        <div className="card space-y-3 p-8">
          <h1 className="text-xl font-bold">No payment needed</h1>
          <p className="text-slate-600">Booking {b.BookingID} is <StatusBadge status={b.BookingStatus} />.</p>
          <Link to={`/bookings/${b.BookingID}`} className="btn-primary">View booking</Link>
        </div>
      </div>
    );
  }

  const pay = async (result) => {
    setBusy(true); setMsg({ kind: '', text: '' });
    try {
      const init = await api('/payments/initiate', { method: 'POST', auth: 'user', body: { bookingId: b.BookingID, method } });
      const done = await api('/payments/verify', { method: 'POST', auth: 'user', body: { paymentId: init.payment.PaymentID, simulateResult: result } });
      if (done.payment.PaymentStatus === 'SUCCESS') nav(`/bookings/${b.BookingID}`, { replace: true, state: { paid: true } });
      else { setMsg({ kind: 'error', text: 'The test payment failed. You can try again.' }); reload(); }
    } catch (ex) { setMsg({ kind: 'error', text: ex.message }); } finally { setBusy(false); }
  };

  return (
    <div className="container-x py-10">
      <h1 className="text-3xl font-bold text-slate-900">Payment</h1>
      <Alert kind="warn" className="mt-4"><strong>Test payment mode.</strong> No real money is charged and no card details are collected or stored. Your booking is confirmed by the server only after the payment is verified.</Alert>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <h2 className="font-semibold text-slate-900">Choose a payment method</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {METHODS.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${method === m.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:border-brand-300'}`}>
                <input type="radio" name="method" className="sr-only" checked={method === m.id} onChange={() => setMethod(m.id)} />
                <span className="text-2xl" aria-hidden="true">{m.icon}</span>
                <span><span className="block text-sm font-semibold">{m.id}</span><span className="block text-xs text-slate-500">{m.hint}</span></span>
              </label>
            ))}
          </div>
          <div className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
            {method === 'QR Code' ? <TestQr seed={b.BookingID} /> : <p>You selected <strong>{method}</strong>. In test mode there is nothing to enter – use the buttons below to simulate the outcome.</p>}
          </div>
          <Alert kind={msg.kind || 'info'} className="mt-4">{msg.text}</Alert>
          <div className="mt-5 flex flex-wrap gap-3">
            <button className="btn-accent px-6 py-3" disabled={busy} onClick={() => pay('success')}>{busy ? 'Processing…' : `Pay ${money(b.TotalAmount)} (test)`}</button>
            <button className="btn-outline" disabled={busy} onClick={() => pay('failure')}>Simulate failed payment</button>
          </div>
        </div>

        <aside className="card h-fit p-6">
          <h2 className="font-semibold text-slate-900">Order summary</h2>
          <dl className="mt-4 space-y-3 text-sm">
            {[['Booking ID', b.BookingID], ['Package', b.PackageName], ['Travel Date', fmtDate(b.TravelDate)], ['Travellers', b.Travellers]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
            <div className="flex justify-between border-t border-slate-100 pt-3 text-lg font-bold text-brand-700"><dt>Total Amount</dt><dd>{money(b.TotalAmount)}</dd></div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
