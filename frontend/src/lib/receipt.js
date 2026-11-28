import { esc, fmtDate, money } from './format';

// Builds a printable HTML receipt and downloads it. All values are escaped.
export function downloadReceipt(b, payment) {
  const rows = [
    ['Booking ID', b.BookingID], ['Package', b.PackageName], ['Destination', b.Destination], ['Duration', b.Duration],
    ['Customer', b.CustomerName], ['Email', b.Email], ['Phone', b.Phone],
    ['Travel date', fmtDate(b.TravelDate)], ['Return date', fmtDate(b.ReturnDate)],
    ['Travellers', `${b.Adults} adult(s), ${b.Children} child(ren)`], ['Pickup', b.PickupLocation],
    ['Price per person', money(b.PricePerPerson)], ['Total amount', money(b.TotalAmount)],
    ['Payment status', b.PaymentStatus], ['Booking status', b.BookingStatus],
    ...(payment ? [['Payment ID', payment.PaymentID], ['Payment method', payment.PaymentMethod], ['Transaction reference', payment.TransactionReference || '—'], ['Paid on', fmtDate(payment.PaidAt)]] : []),
    ...(b.RefundAmount ? [['Refund amount', money(b.RefundAmount)], ['Cancellation fee', money(b.CancellationFee)]] : []),
  ];
  const test = payment && payment.Mode === 'simulation' ? '<p style="color:#b45309;font-weight:600">TEST PAYMENT - not a real transaction</p>' : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(b.BookingID)}</title>
<style>body{font-family:Arial,sans-serif;max-width:640px;margin:32px auto;color:#0f172a}h1{color:#0e7490;margin-bottom:0}
table{width:100%;border-collapse:collapse;margin-top:16px}td{padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:14px}td:first-child{color:#64748b;width:42%}</style></head>
<body><h1>Tripora</h1><p style="margin-top:4px;color:#64748b">Booking receipt</p>${test}
<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
<p style="margin-top:24px;font-size:12px;color:#64748b">Thank you for travelling with Tripora.</p></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Receipt-${b.BookingID}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
