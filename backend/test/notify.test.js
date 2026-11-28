'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fake, mails } = require('./setup');
const { notifyUser, notifyAdmin, notifyEmail, subjectOf } = require('../src/lib/notify');
const post = require('../src/handlers/postConfirmation');

test('notifyUser emails the address stored on the customer account', async () => {
  fake.reset();
  mails.length = 0;
  await fake.put('Users', { UserID: 'u1', Name: 'Asha', Email: 'asha@example.com' });
  assert.equal(await notifyUser('u1', 'Tripora: Booking BK-1 created', 'Total: Rs. 100\n<b>hi</b>'), true);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'asha@example.com');
  assert.equal(mails[0].from, 'Tripora <no-reply@tripora.test>');
  assert.match(mails[0].subject, /^Tripora: Booking BK-1 created$/);
  assert.match(mails[0].text, /Total: Rs\. 100/);
  assert.ok(mails[0].html.includes('&lt;b&gt;hi&lt;/b&gt;'), 'HTML body must be escaped');
  assert.ok(mails[0].html.includes('<br>'));
});

test('notifyUser does nothing (and does not throw) for an unknown user', async () => {
  fake.reset();
  mails.length = 0;
  assert.equal(await notifyUser('nobody', 'Subject', 'Body'), false);
  assert.equal(mails.length, 0);
});

test('notifyAdmin goes to the admin mailbox', async () => {
  mails.length = 0;
  assert.equal(await notifyAdmin('Tripora: new confirmed booking', 'details'), true);
  assert.equal(mails[0].to, 'admin@tripora.test');
});

test('sign-up trigger creates the profile and sends a welcome email', async () => {
  fake.reset();
  mails.length = 0;
  const event = { triggerSource: 'PostConfirmation_ConfirmSignUp', request: { userAttributes: { sub: 'u9', name: 'Ravi', email: 'Ravi@Example.com' } } };
  assert.equal(await post.handler(event), event);
  assert.equal((await fake.get('Users', { UserID: 'u9' })).Email, 'ravi@example.com');
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'ravi@example.com');
  assert.match(mails[0].subject, /Welcome to Tripora/);
});

test('subject lines are single-line ASCII (no header injection)', () => {
  assert.equal(subjectOf('Hello\r\nBcc: evil@x.com'), 'Hello Bcc: evil@x.com');
  assert.equal(subjectOf(''), 'Tripora');
  assert.equal(notifyEmail.length, 3);
});
