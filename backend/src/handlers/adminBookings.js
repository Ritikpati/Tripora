'use strict';
const { wrap, ok, parseBody, pathParam, queryParam, HttpError } = require('../lib/http');
const { T, get, queryAll, transact, buildUpdate, isTxnCancelled } = require('../lib/db');
const { requireAdmin } = require('../lib/auth');
const v = require('../lib/validate');
const ids = require('../lib/ids');
const { nowIso } = require('../lib/time');
const { BOOKING_STATUSES } = require('../lib/views');
const { notifyUser } = require('../lib/notify');
const { cancelBookingCore } = require('../lib/cancellation');

// GET /admin/bookings  ?bookingId= &status= &destination= &dateFrom= &dateTo=  (dates filter the travel date)
exports.listBookings = wrap('adminListBookings', async (event) => {
  await requireAdmin(event);
  const bookingId = queryParam(event, 'bookingId');
  if (bookingId) {
    const one = await get(T.bookings, { BookingID: bookingId });
    return ok({ bookings: one ? [one] : [] });
  }
  const status = queryParam(event, 'status');
  const destination = queryParam(event, 'destination').toLowerCase();
  const dateFrom = queryParam(event, 'dateFrom');
  const dateTo = queryParam(event, 'dateTo');
  if (dateFrom) v.date(dateFrom, 'dateFrom');
  if (dateTo) v.date(dateTo, 'dateTo');
  const statuses = status ? [v.oneOf(status, 'status', BOOKING_STATUSES)] : BOOKING_STATUSES;

  const filters = [];
  const names = { '#bs': 'BookingStatus' };
  const values = {};
  if (destination) { filters.push('contains(DestinationLower, :dest)'); values[':dest'] = destination; }
  if (dateFrom) { filters.push('TravelDate >= :from'); values[':from'] = dateFrom; }
  if (dateTo) { filters.push('TravelDate <= :to'); values[':to'] = dateTo; }

  const lists = await Promise.all(statuses.map((s) => queryAll({
    TableName: T.bookings,
    IndexName: 'BookingStatus-CreatedAt-index',
    KeyConditionExpression: '#bs = :s',
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: { ...values, ':s': s },
    ...(filters.length ? { FilterExpression: filters.join(' AND ') } : {}),
    ScanIndexForward: false,
  }, 500)));
  const bookings = lists.flat().sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt)).slice(0, 500);
  return ok({ bookings });
});

// POST /admin/bookings/{bookingId}/confirm   body: { paymentReference }
// An administrator can confirm a booking only by recording a verified (offline) payment reference.
exports.confirmBooking = wrap('adminConfirmBooking', async (event) => {
  const admin = await requireAdmin(event);
  const bookingId = pathParam(event, 'bookingId');
  const body = parseBody(event);
  const reference = v.str(body.paymentReference, 'Payment reference', { min: 4, max: 64 });
  const booking = await get(T.bookings, { BookingID: bookingId });
  if (!booking) throw new HttpError(404, 'Booking not found');
  if (booking.BookingStatus !== 'Pending Payment') throw new HttpError(409, `Booking is ${booking.BookingStatus}`);

  const now = nowIso();
  const payment = {
    PaymentID: ids.paymentId(),
    BookingID: booking.BookingID,
    UserID: booking.UserID,
    Amount: booking.TotalAmount,
    PaymentMethod: 'Offline (admin verified)',
    TransactionReference: reference,
    PaymentStatus: 'SUCCESS',
    Mode: 'offline',
    ConfirmedBy: admin.email,
    CreatedAt: now,
    PaidAt: now,
  };
  try {
    await transact([
      { Put: { TableName: T.payments, Item: payment, ConditionExpression: 'attribute_not_exists(PaymentID)' } },
      {
        Update: {
          TableName: T.bookings,
          Key: { BookingID: booking.BookingID },
          ConditionExpression: '#bs = :pending',
          ...buildUpdate({ BookingStatus: 'Confirmed', PaymentStatus: 'Paid', PaymentID: payment.PaymentID, ConfirmedAt: now, UpdatedAt: now }, { names: { '#bs': 'BookingStatus' }, values: { ':pending': 'Pending Payment' } }),
        },
      },
    ]);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'The booking was just updated. Please refresh.');
    throw e;
  }
  await notifyUser(booking.UserID, `Tripora: Booking ${booking.BookingID} confirmed`, `Your booking ${booking.BookingID} for ${booking.PackageName} is confirmed.`);
  return ok({ booking: { ...booking, BookingStatus: 'Confirmed', PaymentStatus: 'Paid', PaymentID: payment.PaymentID }, payment });
});

// POST /admin/bookings/{bookingId}/cancel   body: { reason? }  (same refund policy as customer cancellations)
exports.cancelBooking = wrap('adminCancelBooking', async (event) => {
  const admin = await requireAdmin(event);
  const bookingId = pathParam(event, 'bookingId');
  const body = parseBody(event);
  const reason = v.str(body.reason === undefined ? '' : body.reason, 'Reason', { min: 0, max: 500 });
  const booking = await get(T.bookings, { BookingID: bookingId });
  if (!booking) throw new HttpError(404, 'Booking not found');
  return ok(await cancelBookingCore(booking, { by: `Admin (${admin.email})`, reason }));
});
