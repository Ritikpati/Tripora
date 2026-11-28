'use strict';
// Single source of truth for the cancellation / refund policy. Refunds are always computed here (never in the browser).
const { HttpError } = require('./http');

function clampPct(n, fallback) {
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : fallback;
}

const PCT_5_TO_9 = clampPct(Number(process.env.REFUND_PCT_5_TO_9 === undefined ? 50 : process.env.REFUND_PCT_5_TO_9), 50);

const TIERS = [
  { minDays: 10, pct: 80, label: '10 or more days before travel' },
  { minDays: 5, pct: PCT_5_TO_9, label: '5 to 9 days before travel' },
  { minDays: 2, pct: 10, label: '2 to 4 days before travel' },
  { minDays: 0, pct: 0, label: 'Within 1 day of travel' },
];

const money = (n) => Math.round(n * 100) / 100;

function refundPercentageForDays(days) {
  if (!Number.isInteger(days) || days < 0) throw new HttpError(409, 'Travel date has already passed');
  return TIERS.find((t) => days >= t.minDays).pct;
}

function calculateRefund(amount, daysBeforeTravel) {
  const refundPercentage = refundPercentageForDays(daysBeforeTravel);
  const refundAmount = money(Math.round(amount * refundPercentage) / 100);
  return {
    bookingAmount: money(amount),
    daysBeforeTravel,
    refundPercentage,
    refundAmount,
    cancellationFee: money(amount - refundAmount),
  };
}

const policyDescription = () => TIERS.map((t) => ({ label: t.label, refundPercentage: t.pct }));

module.exports = { calculateRefund, refundPercentageForDays, policyDescription, money, TIERS };
