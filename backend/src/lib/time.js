'use strict';
// All business dates are plain YYYY-MM-DD strings. "Today" is evaluated in India Standard Time.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function todayIST(now = Date.now()) {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function isValidDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

// Whole days from `from` to `to` (both YYYY-MM-DD). Negative when `to` is before `from`.
function daysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

function addDays(str, n) {
  const d = new Date(`${str}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const nowIso = () => new Date().toISOString();

module.exports = { todayIST, isValidDate, daysBetween, addDays, nowIso };
