'use strict';
const { HttpError } = require('./http');
const { isValidDate } = require('./time');

const bad = (msg) => new HttpError(400, msg);
// Strips control characters and trims. React escapes output, but we keep stored text clean too.
const clean = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

function str(value, field, { min = 1, max = 200 } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw bad(`${field} must be text`);
  const v = clean(value);
  if (v.length < min) throw bad(min <= 1 ? `${field} is required` : `${field} must be at least ${min} characters`);
  if (v.length > max) throw bad(`${field} must be at most ${max} characters`);
  return v;
}

function email(value, field = 'email') {
  const v = str(value, field, { min: 3, max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw bad(`${field} is not a valid email address`);
  return v;
}

// Accepts +<country><number> (8-15 digits) or an Indian 10-digit mobile number (normalised to +91).
function phone(value, field = 'phone') {
  const raw = str(value, field, { min: 8, max: 20 }).replace(/[\s()-]/g, '');
  if (/^[6-9]\d{9}$/.test(raw)) return `+91${raw}`;
  if (/^\+[1-9]\d{7,14}$/.test(raw)) return raw;
  throw bad(`${field} must be a valid mobile number (for example +919876543210)`);
}

function date(value, field) {
  if (!isValidDate(value)) throw bad(`${field} must be a valid date (YYYY-MM-DD)`);
  return value;
}

function int(value, field, { min = 0, max = 1000000 } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw bad(`${field} must be a whole number between ${min} and ${max}`);
  }
  return n;
}

function number(value, field, { min = 0, max = 1e9 } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) {
    throw bad(`${field} must be a number between ${min} and ${max}`);
  }
  return Math.round(n * 100) / 100;
}

function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) throw bad(`${field} must be one of: ${allowed.join(', ')}`);
  return value;
}

function stringList(value, field, { maxItems = 30, maxLen = 200 } = {}) {
  if (!Array.isArray(value)) throw bad(`${field} must be a list`);
  if (value.length > maxItems) throw bad(`${field} can have at most ${maxItems} items`);
  return value.map((v, i) => str(v, `${field}[${i + 1}]`, { min: 1, max: maxLen }));
}

function imageList(value, field = 'Images') {
  const list = stringList(value, field, { maxItems: 10, maxLen: 500 });
  list.forEach((u) => {
    if (!/^https:\/\/\S+$/.test(u) && !/^\/images\/[A-Za-z0-9/_.-]+$/.test(u)) {
      throw bad(`${field} entries must be https:// URLs or /images/... paths`);
    }
  });
  return list;
}

function itinerary(value, field = 'Itinerary') {
  if (!Array.isArray(value)) throw bad(`${field} must be a list`);
  if (value.length > 30) throw bad(`${field} can have at most 30 days`);
  return value.map((d, i) => {
    if (!d || typeof d !== 'object') throw bad(`${field}[${i + 1}] is invalid`);
    return {
      day: int(d.day === undefined ? i + 1 : d.day, `${field}[${i + 1}].day`, { min: 1, max: 60 }),
      title: str(d.title, `${field}[${i + 1}].title`, { min: 1, max: 120 }),
      description: str(d.description, `${field}[${i + 1}].description`, { min: 1, max: 1000 }),
    };
  });
}

const PACKAGE_STATUSES = ['Active', 'Disabled'];

// Validates a package payload. With partial=true only the supplied fields are validated (for updates).
function packageFields(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => body[k] !== undefined;
  const need = (k) => { if (!partial && !has(k)) throw bad(`${k} is required`); return has(k); };

  if (need('Name')) out.Name = str(body.Name, 'Name', { min: 3, max: 100 });
  if (need('Destination')) out.Destination = str(body.Destination, 'Destination', { min: 2, max: 60 });
  if (need('Description')) out.Description = str(body.Description, 'Description', { min: 10, max: 2000 });
  if (need('Price')) out.Price = number(body.Price, 'Price', { min: 1, max: 1000000 });
  if (need('Duration')) out.Duration = str(body.Duration, 'Duration', { min: 3, max: 50 });
  if (need('AvailableSeats')) out.AvailableSeats = int(body.AvailableSeats, 'AvailableSeats', { min: 0, max: 5000 });
  if (has('Images')) out.Images = imageList(body.Images);
  else if (!partial) out.Images = [];
  if (has('Inclusions')) out.Inclusions = stringList(body.Inclusions, 'Inclusions');
  else if (!partial) out.Inclusions = [];
  if (has('Exclusions')) out.Exclusions = stringList(body.Exclusions, 'Exclusions');
  else if (!partial) out.Exclusions = [];
  if (has('Itinerary')) out.Itinerary = itinerary(body.Itinerary);
  else if (!partial) out.Itinerary = [];
  if (has('Hotel')) out.Hotel = str(body.Hotel, 'Hotel', { min: 0, max: 300 });
  else if (!partial) out.Hotel = '';
  if (has('Transport')) out.Transport = str(body.Transport, 'Transport', { min: 0, max: 300 });
  else if (!partial) out.Transport = '';
  if (has('Status')) out.Status = oneOf(body.Status, 'Status', PACKAGE_STATUSES);
  else if (!partial) out.Status = 'Active';
  return out;
}

module.exports = {
  str, email, phone, date, int, number, oneOf, stringList, imageList, itinerary, packageFields, clean, PACKAGE_STATUSES,
};
