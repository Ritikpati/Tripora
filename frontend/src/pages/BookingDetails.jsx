import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import CancelDialog, { RefundBreakdown } from '../components/CancelDialog';
import { Alert, PaymentBadge, SafeImage, Spinner, StatusBadge, useAsync } from '../components/ui';
import { fmtDate, fmtDateTime, money, todayStr } from '../lib/format';
import { downloadReceipt } from '../lib/receipt';

const Row = ({ k, v }) => <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;

export default function BookingDetails() {
  const { bookingId } = useParams();
  const loc = useLocation();
  const { data, error, loading, reload } = useAsync(() => api(`/bookings/${encodeURIComponent(bookingId)}`, { auth: 'user' }), [bookingId]);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (loading) return <Spinner />;
  if (error) return <div className="container-x py-16"><Alert>{error}</Alert><Link to="/dashboard" className="btn-outline mt-4">Back to dashboard</Link></div>;
  const { booking: b, payments, refund, package: pkg } = data;
  const success = payments.find((p) => p.PaymentStatus === 'SUCCESS');
  const cancellable = b.BookingStatus === 'Pending Payment' || (b.BookingStatus === 'Confirmed' && b.TravelDate >= todayStr());
  const cancelled = ['Cancelled', 'Refund Processing', 'Refunded'].includes(b.BookingStatus);

  return (
    <div className="container-x py-10">
      <Link to="/dashboard?tab=bookings" className="text-sm font-medium text-brand-700 hover:underline">← My bookings</Link>
      {loc.state && loc.state.paid ? <Alert kind="success" className="mt-4">🎉 Payment verified – your booking is confirmed! (Test payment)</Alert> : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-slate-900">Booking {b.BookingID}</h1><p className="text-sm text-slate-500">Created {fmtDateTime(b.CreatedAt)}</p></div>
        <div className="flex items-center gap-2"><StatusBadge status={b.BookingStatus} /><PaymentBadge status={b.PaymentStatus} /></div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <SafeImage src={b.Image || (pkg && pkg.Images && pkg.Images[0])} alt={b.PackageName} className="h-44 w-full object-cover" />
          <dl className="divide-y divide-slate-100 px-5 py-2">
            <Row k="Package" v={b.PackageName} /><Row k="Destination" v={b.Destination} /><Row k="Duration" v={b.Duration} />
            <Row k="Travel Date" v={fmtDate(b.TravelDate)} /><Row k="Return Date" v={fmtDate(b.ReturnDate)} />
            <Row k="Travellers" v={`${b.Adults} adult(s), ${b.Children} child(ren)`} /><Row k="Pickup" v={b.PickupLocation} />
            {b.SpecialRequests ? <Row k="Special requests" v={b.SpecialRequests} /> : null}
          </dl>
        </section>

        <section className="space-y-6">
          <div className="card px-5 py-3">
            <h2 className="pt-2 font-semibold">Customer & payment</h2>
            <dl className="divide-y divide-slate-100">
              <Row k="Name" v={b.CustomerName} /><Row k="Email" v={b.Email} /><Row k="Phone" v={b.Phone} />
              <Row k="Price per person" v={money(b.PricePerPerson)} /><Row k="Total Amount" v={<span className="text-base font-bold text-brand-700">{money(b.TotalAmount)}</span>} />
              {success ? <><Row k="Payment method" v={success.PaymentMethod} /><Row k="Transaction reference" v={success.TransactionReference} /><Row k="Paid on" v={fmtDateTime(success.PaidAt)} />{success.Mode === 'simulation' ? <Row k="Mode" v="Test payment" /> : null}</> : null}
            </dl>
          </div>

          {cancelled ? (
            <div className="card space-y-3 p-5">
              <h2 className="font-semibold">Cancellation & refund</h2>
              <RefundBreakdown c={{ bookingAmount: b.TotalAmount, cancellationDate: (b.CancelledAt || '').slice(0, 10), refundPercentage: b.RefundPercentage || 0, refundAmount: b.RefundAmount || 0, cancellationFee: b.CancellationFee || 0 }} />
              {refund ? <p className="text-sm text-slate-600">Refund status: <strong>{refund.RefundStatus}</strong>{refund.AdminNote ? ` – ${refund.AdminNote}` : ''}{refund.RefundStatus === 'Pending' ? ' (awaiting administrator approval)' : ''}</p> : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3">
            {b.BookingStatus === 'Pending Payment' ? <Link to={`/payment/${b.BookingID}`} className="btn-accent">Pay Now</Link> : null}
            {success ? <button className="btn-outline" onClick={() => downloadReceipt(b, success)}>Download Receipt</button> : null}
            {cancellable ? <button className="btn-danger" onClick={() => setCancelOpen(true)}>Cancel Booking</button> : null}
          </div>
        </section>
      </div>

      {pkg && pkg.Itinerary && pkg.Itinerary.length ? (
        <section className="mt-8 card p-5">
          <h2 className="font-semibold">Itinerary</h2>
          <ol className="mt-3 space-y-2 text-sm text-slate-600">{pkg.Itinerary.map((d) => <li key={d.day}><strong>Day {d.day}: {d.title}</strong> – {d.description}</li>)}</ol>
        </section>
      ) : null}

      {cancelOpen ? <CancelDialog bookingId={b.BookingID} onClose={() => setCancelOpen(false)} onDone={reload} /> : null}
    </div>
  );
}
