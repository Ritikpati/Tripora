import { useState } from 'react';
import { api } from '../lib/api';
import { Alert, Modal, Spinner, useAsync } from './ui';
import { fmtDate, money } from '../lib/format';

export function RefundBreakdown({ c }) {
  const rows = [
    ['Booking Amount', money(c.bookingAmount)],
    ['Cancellation Date', fmtDate(c.cancellationDate)],
    ['Refund Percentage', `${c.refundPercentage}%`],
    ['Refund Amount', money(c.refundAmount)],
    ['Cancellation Fee', money(c.cancellationFee)],
  ];
  return (
    <dl className="divide-y divide-slate-100 rounded-xl bg-slate-50 px-4 text-sm">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between py-2.5"><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
  );
}

// Shows the server-calculated refund first, then submits the cancellation request.
export default function CancelDialog({ bookingId, onClose, onDone }) {
  const { data, error, loading } = useAsync(() => api(`/bookings/${encodeURIComponent(bookingId)}`, { auth: 'user' }), [bookingId]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null);

  const confirm = async () => {
    setBusy(true); setErr('');
    try { setResult(await api(`/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST', auth: 'user', body: { reason } })); onDone(); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={result ? 'Booking cancelled' : 'Cancel booking'} onClose={onClose}>
      {loading ? <Spinner /> : null}
      <Alert>{error}</Alert>
      {data && !result ? (
        data.cancelPreview ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Booking <strong>{data.booking.BookingID}</strong> · {data.booking.PackageName}</p>
            {data.cancelPreview.noPaymentMade ? <Alert kind="info">No payment has been made for this booking, so nothing will be charged.</Alert> : <RefundBreakdown c={data.cancelPreview} />}
            {!data.cancelPreview.noPaymentMade && data.cancelPreview.refundAmount > 0 ? <p className="text-xs text-slate-500">Your refund will be reviewed and processed by our team after approval.</p> : null}
            <label className="block"><span className="label">Reason (optional)</span><textarea className="input" rows="2" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <Alert>{err}</Alert>
            <div className="flex justify-end gap-3">
              <button className="btn-ghost" onClick={onClose}>Keep booking</button>
              <button className="btn-danger" disabled={busy} onClick={confirm}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button>
            </div>
          </div>
        ) : <Alert kind="warn">This booking can no longer be cancelled online ({data.booking.BookingStatus}).</Alert>
      ) : null}
      {result ? (
        <div className="space-y-4">
          <Alert kind="success">Your booking has been cancelled.{result.refund ? ' Refund request submitted for approval.' : ''}</Alert>
          <RefundBreakdown c={result.cancellation} />
          <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>Close</button></div>
        </div>
      ) : null}
    </Modal>
  );
}
