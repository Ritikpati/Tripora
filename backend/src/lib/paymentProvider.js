'use strict';
// Payment provider abstraction.
// Only "simulation" (test) mode is implemented. A real gateway (Razorpay, Stripe, ...) must be added here
// with server-side signature verification and credentials kept out of the browser and out of DynamoDB.
const crypto = require('crypto');
const { HttpError } = require('./http');

const MODE = process.env.PAYMENT_MODE || 'simulation';

function assertConfigured() {
  if (MODE !== 'simulation') {
    throw new HttpError(501, 'No payment gateway is configured. Set payment_mode = "simulation" for test payments.');
  }
}

// Returns { status: 'SUCCESS' | 'FAILED', reference }
function verifyPayment(payment, body) {
  assertConfigured();
  const result = body && body.simulateResult;
  if (result !== 'success' && result !== 'failure') {
    throw new HttpError(400, 'simulateResult must be "success" or "failure" in test mode');
  }
  if (result === 'success') {
    return { status: 'SUCCESS', reference: `SIM-${crypto.randomBytes(6).toString('hex').toUpperCase()}` };
  }
  return { status: 'FAILED', reference: null };
}

module.exports = { MODE, assertConfigured, verifyPayment };
