'use strict';
// One Lambda serves several API routes. API Gateway (REST, Lambda proxy) sends the matched route as
// event.httpMethod + event.resource (for example "POST" + "/bookings/{bookingId}/cancel"); this picks the handler.
const { respond } = require('./http');

function createRouter(table, { scheduled } = {}) {
  const handler = async (event, context) => {
    // EventBridge schedule (daily reminders) has no HTTP fields.
    if (scheduled && event && event.source === 'aws.events') return scheduled(event, context);
    const key = `${event && event.httpMethod} ${event && event.resource}`;
    const fn = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
    if (!fn) return respond(404, { error: { message: 'Route not found' } });
    return fn(event, context);
  };
  return { handler, routes: Object.keys(table) };
}

module.exports = { createRouter };
