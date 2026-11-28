'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fake } = require('./setup');
const { todayIST, addDays } = require('../src/lib/time');

const pk = require('../src/handlers/packages');
const bk = require('../src/handlers/bookings');
const pay = require('../src/handlers/payments');
const rev = require('../src/handlers/reviews');
const prof = require('../src/handlers/profile');
const ap = require('../src/handlers/adminPackages');
const ab = require('../src/handlers/adminBookings');
const ar = require('../src/handlers/adminRefunds');
const as = require('../src/handlers/adminStats');
const apeople = require('../src/handlers/adminPeople');

const ev = (sub, { groups, body, path, query } = {}) => ({
  requestContext: { authorizer: { claims: { sub, email: `${sub}@x.com`, name: `User ${sub}`, ...(groups ? { 'cognito:groups': groups } : {}) } } },
  body: body ? JSON.stringify(body) : undefined, pathParameters: path, queryStringParameters: query,
});
const json = (r) => JSON.parse(r.body);

async function setup() {
  fake.reset();
  await fake.put('Admins', { AdminID: 'adm1', Email: 'admin@x.com', Role: 'Owner', Status: 'Active' });
  await fake.put('Packages', { PackageID: 'PK-1', Name: 'Goa Beach Escape', Destination: 'Goa', Description: 'Beaches', Price: 10000, Duration: '3D', AvailableSeats: 10, Images: [], Status: 'Active', CreatedAt: '2026-01-01T00:00:00Z', RatingSum: 0, RatingCount: 0 });
}
const bookBody = (days, extra = {}) => ({ packageId: 'PK-1', customerName: 'Asha Rao', email: 'a@x.com', phone: '9876543210', travelDate: addDays(todayIST(), days), returnDate: addDays(todayIST(), days + 3), adults: 2, children: 0, pickupLocation: 'Hyderabad', ...extra });

async function bookAndPay(user, days) {
  const c = await bk.createBooking(ev(user, { body: bookBody(days) }));
  assert.equal(c.statusCode, 201);
  const booking = json(c).booking;
  const i = json(await pay.initiatePayment(ev(user, { body: { bookingId: booking.BookingID, method: 'UPI' } })));
  const v = await pay.verifyPayment(ev(user, { body: { paymentId: i.payment.PaymentID, simulateResult: 'success' } }));
  assert.equal(v.statusCode, 200);
  return booking.BookingID;
}

test('public package listing and details', async () => {
  await setup();
  const l = json(await pk.listPackages({ queryStringParameters: { destination: 'goa' } }));
  assert.equal(l.packages.length, 1);
  assert.equal((await pk.getPackage({ pathParameters: { packageId: 'PK-1' } })).statusCode, 200);
  assert.equal((await pk.getPackage({ pathParameters: { packageId: 'nope' } })).statusCode, 404);
});

test('booking: total computed server-side, seats held, ownership enforced', async () => {
  await setup();
  const r = await bk.createBooking(ev('u1', { body: bookBody(20, { adults: 1, children: 1, totalAmount: 1 }) }));
  const b = json(r).booking;
  assert.equal(b.TotalAmount, 20000);
  assert.equal(b.BookingStatus, 'Pending Payment');
  assert.equal((await fake.get('Packages', { PackageID: 'PK-1' })).AvailableSeats, 8);
  assert.equal((await bk.getBooking(ev('u2', { path: { bookingId: b.BookingID } }))).statusCode, 404);
  assert.equal(json(await bk.listBookings(ev('u2'))).bookings.length, 0);
  assert.equal(json(await bk.listBookings(ev('u1'))).bookings.length, 1);
  // other user cannot pay or cancel
  assert.equal((await pay.initiatePayment(ev('u2', { body: { bookingId: b.BookingID, method: 'UPI' } }))).statusCode, 404);
  assert.equal((await bk.cancelBooking(ev('u2', { path: { bookingId: b.BookingID } }))).statusCode, 404);
});

test('booking validation and seat limits', async () => {
  await setup();
  assert.equal((await bk.createBooking(ev('u1', { body: bookBody(0) }))).statusCode, 400);
  assert.equal((await bk.createBooking(ev('u1', { body: bookBody(5, { returnDate: addDays(todayIST(), 2) }) }))).statusCode, 400);
  assert.equal((await bk.createBooking(ev('u1', { body: bookBody(5, { adults: 11 }) }))).statusCode, 409);
  assert.equal((await bk.createBooking(ev('u1', { body: bookBody(5, { phone: '1' }) }))).statusCode, 400);
  assert.equal((await bk.createBooking({ requestContext: {}, body: '{}' })).statusCode, 401);
});

test('payment: failure keeps booking pending, success confirms, no double pay', async () => {
  await setup();
  const b = json(await bk.createBooking(ev('u1', { body: bookBody(15) }))).booking;
  const i1 = json(await pay.initiatePayment(ev('u1', { body: { bookingId: b.BookingID, method: 'Credit Card' } })));
  assert.equal(i1.testMode, true);
  assert.equal(i1.payment.Amount, 20000);
  const f = json(await pay.verifyPayment(ev('u1', { body: { paymentId: i1.payment.PaymentID, simulateResult: 'failure' } })));
  assert.equal(f.payment.PaymentStatus, 'FAILED');
  assert.equal((await fake.get('Bookings', { BookingID: b.BookingID })).BookingStatus, 'Pending Payment');
  const i2 = json(await pay.initiatePayment(ev('u1', { body: { bookingId: b.BookingID, method: 'UPI' } })));
  assert.notEqual(i2.payment.PaymentID, i1.payment.PaymentID);
  assert.equal((await pay.verifyPayment(ev('u1', { body: { paymentId: i2.payment.PaymentID } }))).statusCode, 400);
  const ok = json(await pay.verifyPayment(ev('u1', { body: { paymentId: i2.payment.PaymentID, simulateResult: 'success' } })));
  assert.equal(ok.booking.BookingStatus, 'Confirmed');
  assert.match(ok.payment.TransactionReference, /^SIM-/);
  assert.equal((await pay.verifyPayment(ev('u1', { body: { paymentId: i2.payment.PaymentID, simulateResult: 'success' } }))).statusCode, 409);
  assert.equal((await pay.initiatePayment(ev('u1', { body: { bookingId: b.BookingID, method: 'UPI' } }))).statusCode, 409);
  assert.equal((await pay.initiatePayment(ev('u1', { body: { bookingId: b.BookingID, method: 'Bitcoin' } }))).statusCode, 400);
});

test('cancellation tiers, refund records, seat restore, admin approval', async () => {
  await setup();
  const expected = [[12, 80, 'Refund Processing'], [6, 50, 'Refund Processing'], [3, 10, 'Refund Processing'], [1, 0, 'Cancelled']];
  for (const [days, pct, status] of expected) {
    const id = await bookAndPay('u1', days);
    const r = json(await bk.cancelBooking(ev('u1', { path: { bookingId: id }, body: { reason: 'plans changed' } })));
    assert.equal(r.cancellation.refundPercentage, pct, `days=${days}`);
    assert.equal(r.cancellation.refundAmount, 20000 * pct / 100);
    assert.equal(r.cancellation.cancellationFee, 20000 - 20000 * pct / 100);
    assert.equal(r.booking.BookingStatus, status);
    assert.equal(!!r.refund, pct > 0);
    assert.equal((await bk.cancelBooking(ev('u1', { path: { bookingId: id } }))).statusCode, 409);
  }
  assert.equal((await fake.get('Packages', { PackageID: 'PK-1' })).AvailableSeats, 10);

  // admin refund management
  const list = json(await ar.listRefunds(ev('adm1', { groups: '[admin]' })));
  assert.equal(list.refunds.length, 3);
  const target = list.refunds.find((x) => x.RefundPercentage === 80);
  assert.equal((await ar.approveRefund(ev('u1', { path: { refundId: target.RefundID } }))).statusCode, 403);
  assert.equal((await ar.approveRefund(ev('adm1', { groups: '[ops]', path: { refundId: target.RefundID } }))).statusCode, 403);
  assert.equal((await ar.approveRefund(ev('rogue', { groups: '[admin]', path: { refundId: target.RefundID } }))).statusCode, 403);
  const appr = await ar.approveRefund(ev('adm1', { groups: '[admin]', path: { refundId: target.RefundID }, body: { note: 'paid via UPI' } }));
  assert.equal(json(appr).refund.RefundStatus, 'Approved');
  assert.equal((await fake.get('Bookings', { BookingID: target.BookingID })).BookingStatus, 'Refunded');
  assert.equal((await fake.get('Payments', { PaymentID: target.PaymentID })).RefundedAmount, 16000);
  assert.equal((await ar.approveRefund(ev('adm1', { groups: '[admin]', path: { refundId: target.RefundID } }))).statusCode, 409);

  const other = list.refunds.find((x) => x.RefundPercentage === 50);
  assert.equal((await ar.rejectRefund(ev('adm1', { groups: '[admin]', path: { refundId: other.RefundID }, body: {} }))).statusCode, 400);
  assert.equal((await ar.rejectRefund(ev('adm1', { groups: '[admin]', path: { refundId: other.RefundID }, body: { note: 'not eligible' } }))).statusCode, 200);
  assert.equal((await fake.get('Bookings', { BookingID: other.BookingID })).BookingStatus, 'Cancelled');

  const stats = json(await as.dashboard(ev('adm1', { groups: '[admin]' }))).stats;
  assert.equal(stats.totalBookings, 4);
  assert.equal(stats.pendingRefundRequests, 1);
  assert.equal(stats.grossRevenue, 80000);
  assert.equal(stats.refundedAmount, 16000);
  assert.equal(stats.totalRevenue, 64000);
  assert.equal(stats.cancelledBookings, 4);
  const rep = json(await as.reports(ev('adm1', { groups: '[admin]' }))).reports;
  assert.equal(rep.cancelledBookings.count, 4);
  assert.equal(rep.paymentStats.SUCCESS.count, 4);
});

test('cancel while payment pending: no refund, seats restored', async () => {
  await setup();
  const b = json(await bk.createBooking(ev('u1', { body: bookBody(20) }))).booking;
  const r = json(await bk.cancelBooking(ev('u1', { path: { bookingId: b.BookingID } })));
  assert.equal(r.booking.BookingStatus, 'Cancelled');
  assert.equal(r.cancellation.refundAmount, 0);
  assert.equal((await fake.get('Packages', { PackageID: 'PK-1' })).AvailableSeats, 10);
});

test('admin confirm requires reference; admin cancel; admin listings', async () => {
  await setup();
  const adm = (o = {}) => ev('adm1', { groups: '[admin]', ...o });
  const b = json(await bk.createBooking(ev('u1', { body: bookBody(20) }))).booking;
  assert.equal((await ab.confirmBooking(adm({ path: { bookingId: b.BookingID }, body: {} }))).statusCode, 400);
  const c = json(await ab.confirmBooking(adm({ path: { bookingId: b.BookingID }, body: { paymentReference: 'CASH-1234' } })));
  assert.equal(c.booking.BookingStatus, 'Confirmed');
  assert.equal(json(await ab.listBookings(adm({ query: { status: 'Confirmed', destination: 'GOA' } }))).bookings.length, 1);
  assert.equal(json(await ab.listBookings(adm({ query: { bookingId: b.BookingID } }))).bookings.length, 1);
  assert.equal(json(await apeople.listPayments(adm({ query: { status: 'SUCCESS' } }))).payments.length, 1);
  const x = json(await ab.cancelBooking(adm({ path: { bookingId: b.BookingID }, body: { reason: 'ops' } })));
  assert.equal(x.cancellation.refundPercentage, 80);
  assert.equal((await ab.listBookings(ev('u1'))).statusCode, 403);
});

test('admin package CRUD, validation, upload rules', async () => {
  await setup();
  const adm = (o = {}) => ev('adm1', { groups: '[admin]', ...o });
  const body = { Name: 'Kerala Nature Tour', Destination: 'Kerala', Description: 'Backwaters and tea gardens', Price: 10999, Duration: '4 Days / 3 Nights', AvailableSeats: 20, Images: ['https://example.com/a.jpg'], Itinerary: [{ day: 1, title: 'Arrive', description: 'Check in' }] };
  assert.equal((await ap.createPackage(ev('u1', { body }))).statusCode, 403);
  assert.equal((await ap.createPackage(adm({ body: { ...body, Price: -5 } }))).statusCode, 400);
  const created = json(await ap.createPackage(adm({ body }))).package;
  assert.equal(created.Status, 'Active');
  const up = json(await ap.updatePackage(adm({ path: { packageId: created.PackageID }, body: { Price: 11999, Status: 'Disabled' } }))).package;
  assert.equal(up.Price, 11999); assert.equal(up.Status, 'Disabled');
  assert.equal(json(await pk.listPackages({})).packages.length, 1); // disabled one hidden from public
  assert.equal(json(await ap.listPackages(adm())).packages.length, 2);
  assert.equal((await ap.updatePackage(adm({ path: { packageId: 'PK-NONE' }, body: { Price: 5 } }))).statusCode, 404);
  assert.equal((await ap.uploadImage(adm({ body: { contentType: 'image/png', dataBase64: Buffer.from('not an image at all, really').toString('base64') } }))).statusCode, 400);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  const u = await ap.uploadImage(adm({ body: { contentType: 'image/png', dataBase64: png.toString('base64') } }));
  assert.equal(u.statusCode, 201); assert.match(json(u).url, /^\/images\/packages\/.+\.png$/);
  assert.equal((await ap.deletePackage(adm({ path: { packageId: created.PackageID } }))).statusCode, 200);
  assert.equal((await ap.deletePackage(adm({ path: { packageId: created.PackageID } }))).statusCode, 404);
});

test('reviews: need confirmed booking, one per package, rating aggregated', async () => {
  await setup();
  assert.equal((await rev.submitReview(ev('u1', { body: { packageId: 'PK-1', rating: 5, review: 'Great trip!' } }))).statusCode, 403);
  await bookAndPay('u1', 20);
  assert.equal((await rev.submitReview(ev('u1', { body: { packageId: 'PK-1', rating: 6, review: 'Great trip!' } }))).statusCode, 400);
  assert.equal((await rev.submitReview(ev('u1', { body: { packageId: 'PK-1', rating: 4, review: 'Great trip!' } }))).statusCode, 201);
  assert.equal((await rev.submitReview(ev('u1', { body: { packageId: 'PK-1', rating: 5, review: 'Again!!' } }))).statusCode, 409);
  const d = json(await pk.getPackage({ pathParameters: { packageId: 'PK-1' } }));
  assert.equal(d.package.Rating, 4); assert.equal(d.reviews.length, 1);
});

test('profile get/update and reminders', async () => {
  await setup();
  assert.equal(json(await prof.getProfile(ev('u1'))).profile.UserID, 'u1');
  const p = json(await prof.updateProfile(ev('u1', { body: { name: 'New Name', phone: '9123456789', address: 'Hyd' } }))).profile;
  assert.equal(p.Phone, '+919123456789');
  assert.equal((await prof.updateProfile(ev('u1', { body: { phone: 'bad' } }))).statusCode, 400);
  await bookAndPay('u1', 1);
  assert.equal(json(await as.sendReminders({})).sent, 1);
  assert.equal(json(await as.sendReminders({})).sent, 0);
});
