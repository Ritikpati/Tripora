'use strict';
const h = require('../handlers/payments');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'POST /payments/initiate': h.initiatePayment,
  'POST /payments/verify': h.verifyPayment,
});
