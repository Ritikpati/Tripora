'use strict';
const { wrap, ok, queryParam } = require('../lib/http');
const { T, queryAll, count, scanCount, update, buildUpdate } = require('../lib/db');
const { requireAdmin } = require('../lib/auth');
const { BOOKING_STATUSES, PAYMENT_STATUSES } = require('../lib/views');
const { todayIST, addDays, nowIso } = require('../lib/time');
const { notifyUser } = require('../lib/notify');
const { money } = require('../lib/policy');

const sum = (list, field) => money(list.reduce((t, x) => t + (Number(x[field]) || 0), 0));

const countBookings = (status) => count({
  TableName: T.bookings,
  IndexName: 'BookingStatus-CreatedAt-index',
  KeyConditionExpression: '#bs = :s',
  ExpressionAttributeNames: { '#bs': 'BookingStatus' },
  ExpressionAttributeValues: { ':s': status },
});

const countPackages = (status) => count({
  TableName: T.packages,
  IndexName: 'Status-CreatedAt-index',
  KeyConditionExpression: '#s = :s',
  ExpressionAttributeNames: { '#s': 'Status' },
  ExpressionAttributeValues: { ':s': status },
});

const paymentsByStatus = (status, max = 10000) => queryAll({
  TableName: T.payments,
  IndexName: 'PaymentStatus-CreatedAt-index',
  KeyConditionExpression: 'PaymentStatus = :s',
  ExpressionAttributeValues: { ':s': status },
}, max);

// GET /admin/dashboard
exports.dashboard = wrap('adminDashboard', async (event) => {
  await requireAdmin(event);
  const [totalUsers, activePk, disabledPk, bookingCounts, pendingRefunds, paid] = await Promise.all([
    scanCount(T.users),
    countPackages('Active'),
    countPackages('Disabled'),
    Promise.all(BOOKING_STATUSES.map(countBookings)),
    count({
      TableName: T.refunds,
      IndexName: 'RefundStatus-RequestedAt-index',
      KeyConditionExpression: 'RefundStatus = :s',
      ExpressionAttributeValues: { ':s': 'Pending' },
    }),
    paymentsByStatus('SUCCESS'),
  ]);
  const byStatus = Object.fromEntries(BOOKING_STATUSES.map((s, i) => [s, bookingCounts[i]]));
  const gross = sum(paid, 'Amount');
  const refunded = sum(paid, 'RefundedAmount');
  return ok({
    stats: {
      totalUsers,
      totalPackages: activePk + disabledPk,
      activePackages: activePk,
      totalBookings: bookingCounts.reduce((a, b) => a + b, 0),
      bookingsByStatus: byStatus,
      grossRevenue: gross,
      refundedAmount: refunded,
      totalRevenue: money(gross - refunded),
      pendingPayments: byStatus['Pending Payment'],
      cancelledBookings: byStatus.Cancelled + byStatus['Refund Processing'] + byStatus.Refunded,
      pendingRefundRequests: pendingRefunds,
    },
  });
});

function lastMonths(n) {
  const [y, m] = todayIST().slice(0, 7).split('-').map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

// GET /admin/reports  ?months=12
exports.reports = wrap('adminReports', async (event) => {
  await requireAdmin(event);
  const months = Math.min(36, Math.max(1, parseInt(queryParam(event, 'months'), 10) || 12));
  const [bookingLists, paymentLists] = await Promise.all([
    Promise.all(BOOKING_STATUSES.map((s) => queryAll({
      TableName: T.bookings,
      IndexName: 'BookingStatus-CreatedAt-index',
      KeyConditionExpression: '#bs = :s',
      ExpressionAttributeNames: { '#bs': 'BookingStatus' },
      ExpressionAttributeValues: { ':s': s },
    }, 10000))),
    Promise.all(PAYMENT_STATUSES.map((s) => paymentsByStatus(s))),
  ]);
  const bookings = bookingLists.flat();
  const payments = paymentLists.flat();
  const paid = payments.filter((p) => p.PaymentStatus === 'SUCCESS');

  const monthList = lastMonths(months);
  const monthlyRevenue = monthList.map((month) => {
    const rows = paid.filter((p) => String(p.PaidAt || p.CreatedAt).startsWith(month));
    const gross = sum(rows, 'Amount');
    const refunded = sum(rows, 'RefundedAmount');
    return {
      month, gross, refunded, net: money(gross - refunded),
      bookings: bookings.filter((b) => b.CreatedAt.startsWith(month)).length,
    };
  });

  const popular = new Map();
  bookings.filter((b) => b.BookingStatus === 'Confirmed').forEach((b) => {
    const cur = popular.get(b.PackageID) || { PackageID: b.PackageID, PackageName: b.PackageName, bookings: 0, travellers: 0, revenue: 0 };
    cur.bookings += 1;
    cur.travellers += b.Travellers;
    cur.revenue = money(cur.revenue + b.TotalAmount);
    popular.set(b.PackageID, cur);
  });

  const cancelled = bookings.filter((b) => ['Cancelled', 'Refund Processing', 'Refunded'].includes(b.BookingStatus));
  const paymentStats = Object.fromEntries(PAYMENT_STATUSES.map((s) => {
    const rows = payments.filter((p) => p.PaymentStatus === s);
    return [s, { count: rows.length, amount: sum(rows, 'Amount') }];
  }));
  const attempted = paymentStats.SUCCESS.count + paymentStats.FAILED.count;

  return ok({
    reports: {
      months,
      totalBookings: bookings.length,
      monthlyRevenue,
      popularPackages: [...popular.values()].sort((a, b) => b.bookings - a.bookings).slice(0, 5),
      cancelledBookings: { count: cancelled.length, amount: sum(cancelled, 'TotalAmount') },
      paymentStats,
      paymentSuccessRate: attempted ? Math.round((paymentStats.SUCCESS.count / attempted) * 100) : null,
    },
  });
});

// POST /admin/reminders/send  (also invoked by the optional EventBridge schedule)
// Sends travel reminders for confirmed trips starting within REMINDER_DAYS_BEFORE days, once per booking.
exports.sendReminders = wrap('sendReminders', async (event) => {
  if (event && event.httpMethod) await requireAdmin(event);
  const days = Math.max(1, parseInt(process.env.REMINDER_DAYS_BEFORE, 10) || 2);
  const today = todayIST();
  const upcoming = await queryAll({
    TableName: T.bookings,
    IndexName: 'BookingStatus-TravelDate-index',
    KeyConditionExpression: '#bs = :c AND TravelDate BETWEEN :a AND :b',
    FilterExpression: 'attribute_not_exists(ReminderSent)',
    ExpressionAttributeNames: { '#bs': 'BookingStatus' },
    ExpressionAttributeValues: { ':c': 'Confirmed', ':a': today, ':b': addDays(today, days) },
  }, 1000);
  let sent = 0;
  for (const b of upcoming) {
    await notifyUser(b.UserID, `Tripora: your trip to ${b.Destination} is coming up`, `Reminder: your booking ${b.BookingID} (${b.PackageName}) starts on ${b.TravelDate}. Pickup: ${b.PickupLocation}. Have a great trip!`);
    await update(T.bookings, { BookingID: b.BookingID }, buildUpdate({ ReminderSent: true, ReminderSentAt: nowIso() }));
    sent += 1;
  }
  return ok({ sent });
});
