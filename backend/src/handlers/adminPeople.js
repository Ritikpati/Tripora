'use strict';
const { wrap, ok, pathParam, queryParam, HttpError } = require('../lib/http');
const { T, get, queryAll, scanAll } = require('../lib/db');
const { requireAdmin } = require('../lib/auth');
const v = require('../lib/validate');
const { PAYMENT_STATUSES } = require('../lib/views');

// GET /admin/me - lets the admin portal confirm backend authorization after sign-in
exports.me = wrap('adminMe', async (event) => {
  const admin = await requireAdmin(event);
  return ok({ admin });
});

// GET /admin/users  ?search=
exports.listUsers = wrap('adminListUsers', async (event) => {
  await requireAdmin(event);
  const search = queryParam(event, 'search').toLowerCase();
  let users = await scanAll({ TableName: T.users }, 5000);
  if (search) users = users.filter((u) => `${u.Name} ${u.Email} ${u.Phone}`.toLowerCase().includes(search));
  users.sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)));
  return ok({ users: users.slice(0, 500) });
});

// GET /admin/users/{userId}/bookings
exports.userBookings = wrap('adminUserBookings', async (event) => {
  await requireAdmin(event);
  const userId = pathParam(event, 'userId');
  const user = await get(T.users, { UserID: userId });
  if (!user) throw new HttpError(404, 'User not found');
  const bookings = await queryAll({
    TableName: T.bookings,
    IndexName: 'UserID-CreatedAt-index',
    KeyConditionExpression: 'UserID = :u',
    ExpressionAttributeValues: { ':u': userId },
    ScanIndexForward: false,
  }, 500);
  return ok({ user, bookings });
});

// GET /admin/payments  ?paymentId= &bookingId= &status=
exports.listPayments = wrap('adminListPayments', async (event) => {
  await requireAdmin(event);
  const paymentId = queryParam(event, 'paymentId');
  const bookingId = queryParam(event, 'bookingId');
  const status = queryParam(event, 'status');
  if (paymentId) {
    const one = await get(T.payments, { PaymentID: paymentId });
    return ok({ payments: one ? [one] : [] });
  }
  if (bookingId) {
    const rows = await queryAll({
      TableName: T.payments,
      IndexName: 'BookingID-CreatedAt-index',
      KeyConditionExpression: 'BookingID = :b',
      ExpressionAttributeValues: { ':b': bookingId },
      ScanIndexForward: false,
    });
    return ok({ payments: rows });
  }
  const statuses = status ? [v.oneOf(status, 'status', PAYMENT_STATUSES)] : PAYMENT_STATUSES;
  const lists = await Promise.all(statuses.map((s) => queryAll({
    TableName: T.payments,
    IndexName: 'PaymentStatus-CreatedAt-index',
    KeyConditionExpression: 'PaymentStatus = :s',
    ExpressionAttributeValues: { ':s': s },
    ScanIndexForward: false,
  }, 500)));
  const payments = lists.flat().sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt)).slice(0, 500);
  return ok({ payments });
});
