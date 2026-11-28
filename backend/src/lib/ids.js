'use strict';
const crypto = require('crypto');

const rand = (bytes) => crypto.randomBytes(bytes).toString('hex').toUpperCase();
const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

module.exports = {
  bookingId: () => `TM-${stamp()}-${rand(3)}`,
  paymentId: () => `PAY-${stamp()}-${rand(4)}`,
  refundId: () => `RF-${stamp()}-${rand(4)}`,
  packageId: () => `PK-${rand(4)}`,
  imageKey: (ext) => `images/packages/${crypto.randomUUID()}.${ext}`,
  reference: (prefix) => `${prefix}-${rand(6)}`,
};
