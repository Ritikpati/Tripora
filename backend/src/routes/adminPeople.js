'use strict';
const h = require('../handlers/adminPeople');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /admin/me': h.me,
  'GET /admin/users': h.listUsers,
  'GET /admin/users/{userId}/bookings': h.userBookings,
  'GET /admin/payments': h.listPayments,
});
