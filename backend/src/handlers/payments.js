'use strict';
const { wrap, ok, parseBody, HttpError } = require('../lib/http');
const { T, get, put, update, queryAll, transact, buildUpdate, isTxnCancelled, isConditionFailed } = require('../lib/db');
const { currentUser } = require('../lib/auth');
const v = require('../lib/validate');
const ids = require('../lib/ids');
const { nowIso } = require('../lib/time');
const { PAYMENT_METHODS } = require('../lib/views');
const provider = require('../lib/paymentProvider');
const { notifyUser, notifyAdmin } = require('../lib/notify');

async function ownBooking(bookingId, userId) {
  const booking = await get(T.bookings, { BookingID: bookingId });
  if (!booking || booking.UserID !== userId) throw new HttpError(404, 'Booking not found');
  return booking;
}

// POST /payments/initiate   body: { bookingId, method }
// The amount is always taken from the stored booking, never from the request.
exports.initiatePayment = wrap('initiatePayment', async (event) => {
  const user = currentUser(event);
  provider.assertConfigured();
  const body = parseBody(event);
  const bookingId = v.str(body.bookingId, 'bookingId', { min: 5, max: 60 });
  const method = v.oneOf(body.method, 'method', PAYMENT_METHODS);
  const booking = await ownBooking(bookingId, user.id);
  if (booking.BookingStatus !== 'Pending Payment') {
    throw new HttpError(409, `This booking is ${booking.BookingStatus} and does not need payment`);
  }

  const existing = await queryAll({
    TableName: T.payments,
    IndexName: 'BookingID-CreatedAt-index',
    KeyConditionExpression: 'BookingID = :b',
    ExpressionAttributeValues: { ':b': bookingId },
  });
  const open = existing.find((p) => p.PaymentStatus === 'INITIATED');
  if (open) {
    const updated = await update(T.payments, { PaymentID: open.PaymentID }, buildUpdate({ PaymentMethod: method, Amount: booking.TotalAmount }));
    return ok({ payment: updated, mode: provider.MODE, testMode: provider.MODE === 'simulation' });
  }

  const payment = {
    PaymentID: ids.paymentId(),
    BookingID: bookingId,
    UserID: user.id,
    Amount: booking.TotalAmount,
    PaymentMethod: method,
    TransactionReference: null,
    PaymentStatus: 'INITIATED',
    Mode: provider.MODE,
    CreatedAt: nowIso(),
  };
  await put(T.payments, payment, 'attribute_not_exists(PaymentID)');
  return ok({ payment, mode: provider.MODE, testMode: provider.MODE === 'simulation' });
});

// POST /payments/verify   body: { paymentId, simulateResult: 'success' | 'failure' }  (test mode)
// The booking is only confirmed here, on the server, after the payment is validated.
exports.verifyPayment = wrap('verifyPayment', async (event) => {
  const user = currentUser(event);
  const body = parseBody(event);
  const paymentId = v.str(body.paymentId, 'paymentId', { min: 5, max: 60 });

  const payment = await get(T.payments, { PaymentID: paymentId });
  if (!payment || payment.UserID !== user.id) throw new HttpError(404, 'Payment not found');
  if (payment.PaymentStatus !== 'INITIATED') throw new HttpError(409, `This payment is already ${payment.PaymentStatus}`);

  const booking = await ownBooking(payment.BookingID, user.id);
  if (booking.BookingStatus !== 'Pending Payment') throw new HttpError(409, `This booking is ${booking.BookingStatus}`);
  if (payment.Amount !== booking.TotalAmount) throw new HttpError(409, 'Payment amount does not match the booking. Please start the payment again.');

  const result = provider.verifyPayment(payment, body);
  const now = nowIso();

  if (result.status === 'FAILED') {
    let failed;
    try {
      failed = await update(T.payments, { PaymentID: paymentId }, {
        ConditionExpression: 'PaymentStatus = :i',
        ...buildUpdate({ PaymentStatus: 'FAILED', FailedAt: now }, { values: { ':i': 'INITIATED' } }),
      });
    } catch (e) {
      if (isConditionFailed(e)) throw new HttpError(409, 'This payment was just updated. Please refresh.');
      throw e;
    }
    await notifyUser(user.id, `Tripora: payment failed for ${booking.BookingID}`, `Your test payment for booking ${booking.BookingID} failed. You can try again from your dashboard.`);
    return ok({ payment: failed, booking });
  }

  try {
    await transact([
      {
        Update: {
          TableName: T.payments,
          Key: { PaymentID: paymentId },
          ConditionExpression: 'PaymentStatus = :i',
          ...buildUpdate({ PaymentStatus: 'SUCCESS', TransactionReference: result.reference, PaidAt: now }, { values: { ':i': 'INITIATED' } }),
        },
      },
      {
        Update: {
          TableName: T.bookings,
          Key: { BookingID: booking.BookingID },
          ConditionExpression: '#bs = :pending',
          ...buildUpdate({ BookingStatus: 'Confirmed', PaymentStatus: 'Paid', PaymentID: paymentId, ConfirmedAt: now, UpdatedAt: now }, { names: { '#bs': 'BookingStatus' }, values: { ':pending': 'Pending Payment' } }),
        },
      },
    ]);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'This booking or payment was just updated. Please refresh.');
    throw e;
  }

  const confirmed = { ...booking, BookingStatus: 'Confirmed', PaymentStatus: 'Paid', PaymentID: paymentId, ConfirmedAt: now };
  await notifyUser(
    user.id,
    `Tripora: Booking ${booking.BookingID} confirmed`,
    `Payment received (ref ${result.reference}). Your booking ${booking.BookingID} for ${booking.PackageName} on ${booking.TravelDate} is confirmed. Amount: Rs. ${booking.TotalAmount}.${provider.MODE === 'simulation' ? ' (TEST PAYMENT)' : ''}`,
  );
  await notifyAdmin(`Tripora: new confirmed booking ${booking.BookingID}`, `${booking.CustomerName} booked ${booking.PackageName} for ${booking.TravelDate}. Rs. ${booking.TotalAmount}.`);
  return ok({ payment: { ...payment, PaymentStatus: 'SUCCESS', TransactionReference: result.reference, PaidAt: now }, booking: confirmed });
});
