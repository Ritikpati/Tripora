'use strict';
const h = require('../handlers/bookings');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'POST /bookings': h.createBooking,
  'GET /bookings': h.listBookings,
  'GET /bookings/{bookingId}': h.getBooking,
  'POST /bookings/{bookingId}/cancel': h.cancelBooking,
});
