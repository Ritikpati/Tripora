'use strict';
// Lambda "customer_orders": customer bookings, cancellations and payments.
const bookings = require('../handlers/bookings');
const payments = require('../handlers/payments');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'POST /bookings': bookings.createBooking,
  'GET /bookings': bookings.listBookings,
  'GET /bookings/{bookingId}': bookings.getBooking,
  'POST /bookings/{bookingId}/cancel': bookings.cancelBooking,
  'POST /payments/initiate': payments.initiatePayment,
  'POST /payments/verify': payments.verifyPayment,
});
