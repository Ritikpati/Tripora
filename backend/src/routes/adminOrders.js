'use strict';
const bookings = require('../handlers/adminBookings');
const refunds = require('../handlers/adminRefunds');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /admin/bookings': bookings.listBookings,
  'POST /admin/bookings/{bookingId}/confirm': bookings.confirmBooking,
  'POST /admin/bookings/{bookingId}/cancel': bookings.cancelBooking,
  'GET /admin/refunds': refunds.listRefunds,
  'POST /admin/refunds/{refundId}/approve': refunds.approveRefund,
  'POST /admin/refunds/{refundId}/reject': refunds.rejectRefund,
});
