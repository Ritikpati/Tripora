'use strict';
const h = require('../handlers/adminStats');
const { createRouter } = require('../lib/router');

module.exports = createRouter(
  {
    'GET /admin/dashboard': h.dashboard,
    'GET /admin/reports': h.reports,
    'POST /admin/reminders/send': h.sendReminders,
  },
  // The optional EventBridge daily schedule invokes this same function with { source: 'aws.events' }.
  { scheduled: h.sendReminders },
);
