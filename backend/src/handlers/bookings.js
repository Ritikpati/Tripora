'use strict';
const { wrap, ok, created, parseBody, pathParam, HttpError } = require('../lib/http');
const { T, get, queryAll, transact, isTxnCancelled } = require('../lib/db');
const { currentUser } = require('../lib/auth');
const v = require('../lib/validate');
const { money, policyDescription } = require('../lib/policy');
const { todayIST, daysBetween, nowIso } = require('../lib/time');
const ids = require('../lib/ids');
const { notifyUser } = require('../lib/notify');
const { packageView } = require('../lib/views');
const { cancelBookingCore, previewCancellation } = require('../lib/cancellation');

// Owners only. Returns 404 (not 403) for other people's bookings so IDs cannot be probed.
async function loadOwnBooking(bookingId, userId) {
  const booking = await get(T.bookings, { BookingID: bookingId });
  if (!booking || booking.UserID !== userId) throw new HttpError(404, 'Booking not found');
  return booking;
}

// POST /bookings
exports.createBooking = wrap('createBooking', async (event) => {
  const user = currentUser(event);
  const b = parseBody(event);

  const packageId = v.str(b.packageId, 'packageId', { min: 3, max: 40 });
  const customerName = v.str(b.customerName, 'Customer name', { min: 2, max: 100 });
  const email = v.email(b.email, 'Email');
  const phone = v.phone(b.phone, 'Phone number');
  const travelDate = v.date(b.travelDate, 'Travel date');
  const returnDate = v.date(b.returnDate, 'Return date');
  const adults = v.int(b.adults, 'Adults', { min: 1, max: 20 });
  const children = v.int(b.children === undefined ? 0 : b.children, 'Children', { min: 0, max: 20 });
  const pickupLocation = v.str(b.pickupLocation, 'Pickup location', { min: 2, max: 200 });
  const specialRequests = v.str(b.specialRequests === undefined ? '' : b.specialRequests, 'Special requests', { min: 0, max: 500 });

  const travellers = adults + children;
  if (travellers > 20) throw new HttpError(400, 'A single booking can include at most 20 travellers');
  if (daysBetween(todayIST(), travelDate) < 1) throw new HttpError(400, 'Travel date must be tomorrow or later');
  if (returnDate < travelDate) throw new HttpError(400, 'Return date cannot be before the travel date');
  if (daysBetween(travelDate, returnDate) > 90) throw new HttpError(400, 'Trips longer than 90 days are not supported');

  const pkg = await get(T.packages, { PackageID: packageId });
  if (!pkg || pkg.Status !== 'Active') throw new HttpError(404, 'Package not found or not available');
  if (pkg.AvailableSeats < travellers) throw new HttpError(409, `Only ${pkg.AvailableSeats} seat(s) are available for this package`);

  const now = nowIso();
  const booking = {
    BookingID: ids.bookingId(),
    UserID: user.id,
    PackageID: pkg.PackageID,
    PackageName: pkg.Name,
    Destination: pkg.Destination,
    DestinationLower: pkg.Destination.toLowerCase(),
    Duration: pkg.Duration,
    Image: (pkg.Images || [])[0] || '',
    PricePerPerson: pkg.Price,
    TravelDate: travelDate,
    ReturnDate: returnDate,
    Adults: adults,
    Children: children,
    Travellers: travellers,
    TotalAmount: money(pkg.Price * travellers), // always computed on the server
    BookingStatus: 'Pending Payment',
    PaymentStatus: 'Pending',
    CustomerName: customerName,
    Email: email,
    Phone: phone,
    PickupLocation: pickupLocation,
    SpecialRequests: specialRequests,
    CreatedAt: now,
    UpdatedAt: now,
  };

  try {
    await transact([
      { Put: { TableName: T.bookings, Item: booking, ConditionExpression: 'attribute_not_exists(BookingID)' } },
      {
        Update: {
          TableName: T.packages,
          Key: { PackageID: pkg.PackageID },
          UpdateExpression: 'SET AvailableSeats = AvailableSeats - :n',
          ConditionExpression: 'AvailableSeats >= :n AND #s = :active',
          ExpressionAttributeNames: { '#s': 'Status' },
          ExpressionAttributeValues: { ':n': travellers, ':active': 'Active' },
        },
      },
    ]);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'Seats are no longer available for this package');
    throw e;
  }

  await notifyUser(
    user.id,
    `Tripora: Booking ${booking.BookingID} created`,
    `Your booking ${booking.BookingID} for ${booking.PackageName} (${travelDate} to ${returnDate}) is created.\nTotal: Rs. ${booking.TotalAmount}. Please complete the payment to confirm your trip.`,
  );
  return created({ booking });
});

// GET /bookings
exports.listBookings = wrap('listBookings', async (event) => {
  const user = currentUser(event);
  const bookings = await queryAll({
    TableName: T.bookings,
    IndexName: 'UserID-CreatedAt-index',
    KeyConditionExpression: 'UserID = :u',
    ExpressionAttributeValues: { ':u': user.id },
    ScanIndexForward: false,
  }, 500);
  return ok({ bookings });
});

// GET /bookings/{bookingId}
exports.getBooking = wrap('getBooking', async (event) => {
  const user = currentUser(event);
  const booking = await loadOwnBooking(pathParam(event, 'bookingId'), user.id);

  const [payments, refunds, pkg] = await Promise.all([
    queryAll({ TableName: T.payments, IndexName: 'BookingID-CreatedAt-index', KeyConditionExpression: 'BookingID = :b', ExpressionAttributeValues: { ':b': booking.BookingID } }),
    queryAll({ TableName: T.refunds, IndexName: 'BookingID-RequestedAt-index', KeyConditionExpression: 'BookingID = :b', ExpressionAttributeValues: { ':b': booking.BookingID } }),
    get(T.packages, { PackageID: booking.PackageID }),
  ]);

  return ok({
    booking,
    payments: payments.sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt)),
    refund: refunds.sort((a, b) => b.RequestedAt.localeCompare(a.RequestedAt))[0] || null,
    package: pkg ? packageView(pkg) : null,
    cancelPreview: previewCancellation(booking),
    cancellationPolicy: policyDescription(),
  });
});

// POST /bookings/{bookingId}/cancel   body: { reason? }
exports.cancelBooking = wrap('cancelBooking', async (event) => {
  const user = currentUser(event);
  const booking = await loadOwnBooking(pathParam(event, 'bookingId'), user.id);
  const body = parseBody(event);
  const reason = v.str(body.reason === undefined ? '' : body.reason, 'Reason', { min: 0, max: 500 });
  const result = await cancelBookingCore(booking, { by: 'User', reason });
  return ok(result);
});

exports.loadOwnBooking = loadOwnBooking;
