'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./setup');
const { calculateRefund, policyDescription } = require('../src/lib/policy');
const v = require('../src/lib/validate');
const { isValidDate, daysBetween, addDays, todayIST } = require('../src/lib/time');
const { groupsOf } = require('../src/lib/auth');
const { HttpError } = require('../src/lib/http');

test('refund policy tiers', () => {
  const pct = (d) => calculateRefund(10000, d).refundPercentage;
  assert.equal(pct(30), 80); assert.equal(pct(10), 80);
  assert.equal(pct(9), 50); assert.equal(pct(5), 50);
  assert.equal(pct(4), 10); assert.equal(pct(2), 10);
  assert.equal(pct(1), 0); assert.equal(pct(0), 0);
  assert.throws(() => calculateRefund(100, -1), HttpError);
});

test('refund amounts and fee', () => {
  const r = calculateRefund(15998, 12);
  assert.equal(r.refundAmount, 12798.4);
  assert.equal(r.cancellationFee, 3199.6);
  assert.equal(calculateRefund(20000, 3).refundAmount, 2000);
  assert.equal(policyDescription().length, 4);
});

test('dates', () => {
  assert.ok(isValidDate('2028-02-29')); assert.ok(!isValidDate('2027-02-29')); assert.ok(!isValidDate('2027-13-01')); assert.ok(!isValidDate('x'));
  assert.equal(daysBetween('2026-01-01', '2026-01-11'), 10);
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.match(todayIST(), /^\d{4}-\d{2}-\d{2}$/);
});

test('validation', () => {
  assert.equal(v.phone('9876543210'), '+919876543210');
  assert.equal(v.phone('+14155550123'), '+14155550123');
  assert.throws(() => v.phone('12345'), HttpError);
  assert.equal(v.email('A@B.co'), 'a@b.co');
  assert.throws(() => v.email('nope'), HttpError);
  assert.equal(v.int('3', 'n', { min: 1, max: 5 }), 3);
  assert.throws(() => v.int(2.5, 'n'), HttpError);
  assert.throws(() => v.imageList(['http://x.com/a.jpg']), HttpError);
  assert.deepEqual(v.imageList(['https://x.com/a.jpg', '/images/packages/a.jpg']).length, 2);
  assert.throws(() => v.packageFields({ Name: 'x' }), HttpError);
  assert.equal(v.packageFields({ Price: '99.999' }, { partial: true }).Price, 100);
});

test('cognito group parsing', () => {
  assert.deepEqual(groupsOf({ 'cognito:groups': '[admin ops]' }), ['admin', 'ops']);
  assert.deepEqual(groupsOf({ 'cognito:groups': 'admin' }), ['admin']);
  assert.deepEqual(groupsOf({}), []);
});
