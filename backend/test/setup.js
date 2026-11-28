'use strict';
// Test harness: stubs the AWS SDK (provided by the Lambda runtime) and swaps lib/db for an in-memory fake.
const Module = require('module');
const path = require('path');

process.env.TABLE_USERS = 'Users';
process.env.TABLE_ADMINS = 'Admins';
process.env.TABLE_PACKAGES = 'Packages';
process.env.TABLE_BOOKINGS = 'Bookings';
process.env.TABLE_PAYMENTS = 'Payments';
process.env.TABLE_REFUNDS = 'Refunds';
process.env.TABLE_REVIEWS = 'Reviews';
process.env.PAYMENT_MODE = 'simulation';
process.env.IMAGES_BUCKET = 'test-images';
process.env.SMTP_HOST = 'smtp.test.local';
process.env.SMTP_PORT = '587';
process.env.SMTP_USER = 'mailer@tripora.test';
process.env.SMTP_PASSWORD = 'test-password';
process.env.MAIL_FROM = 'Tripora <no-reply@tripora.test>';
process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@tripora.test';

const sent = [];
const mails = []; // every email handed to the (stubbed) SMTP transport
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'nodemailer') {
    return { createTransport: (opts) => ({ opts, sendMail: async (m) => { mails.push(m); return { messageId: 'test' }; } }) };
  }
  if (request.startsWith('@aws-sdk/')) {
    const cmd = (name) => class { constructor(input) { this.input = input; this.name = name; } };
    return new Proxy({}, {
      get: (_, prop) => {
        if (prop.endsWith('Client')) return class { async send(c) { sent.push(c); return {}; } };
        return cmd(String(prop));
      },
    });
  }
  return origLoad.call(this, request, ...rest);
};

const fake = require('./fakeDb');
const dbPath = require.resolve(path.join(__dirname, '../src/lib/db.js'));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fake };

module.exports = { fake, sent, mails };
