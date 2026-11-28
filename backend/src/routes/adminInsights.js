'use strict';
// Lambda "admin_insights": admin identity, users, payments, dashboard, reports and travel reminders.
const people = require('../handlers/adminPeople');
const stats = require('../handlers/adminStats');
const { createRouter } = require('../lib/router');

module.exports = createRouter(
  {
    'GET /admin/me': people.me,
    'GET /admin/users': people.listUsers,
    'GET /admin/users/{userId}/bookings': people.userBookings,
    'GET /admin/payments': people.listPayments,
    'GET /admin/dashboard': stats.dashboard,
    'GET /admin/reports': stats.reports,
    'POST /admin/reminders/send': stats.sendReminders,
  },
  // The optional EventBridge daily schedule invokes this same function with { source: 'aws.events' }.
  { scheduled: stats.sendReminders },
);
