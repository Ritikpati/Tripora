'use strict';
// Cognito Post-Confirmation trigger: creates the user's profile row and sends a welcome email over SMTP.
// It must never throw, otherwise the user's sign-up confirmation would fail.
const { T, put, isConditionFailed } = require('../lib/db');
const { notifyEmail } = require('../lib/notify');
const { nowIso } = require('../lib/time');

exports.handler = async (event) => {
  try {
    if (event.triggerSource !== 'PostConfirmation_ConfirmSignUp') return event;
    const a = event.request.userAttributes || {};
    const item = {
      UserID: a.sub,
      Name: a.name || '',
      Email: String(a.email || '').toLowerCase(),
      Phone: a.phone_number || '',
      Address: '',
      CreatedAt: nowIso(),
    };
    try {
      await put(T.users, item, 'attribute_not_exists(UserID)');
    } catch (e) {
      if (!isConditionFailed(e)) throw e;
    }
    await notifyEmail(
      item.Email,
      'Welcome to Tripora',
      `Hi ${item.Name || 'traveller'}, your Tripora account is ready. Explore packages and book your next trip.`,
    );
  } catch (e) {
    console.error(JSON.stringify({ level: 'error', fn: 'postConfirmation', message: e.message, stack: e.stack }));
  }
  return event;
};
