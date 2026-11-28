'use strict';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': CORS_ORIGIN,
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const respond = (statusCode, body) => ({ statusCode, headers: HEADERS, body: JSON.stringify(body) });
const ok = (body) => respond(200, body);
const created = (body) => respond(201, body);

function parseBody(event) {
  if (!event || !event.body) return {};
  let raw = event.body;
  if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
  let value;
  try {
    value = JSON.parse(raw);
  } catch (e) {
    throw new HttpError(400, 'Request body must be valid JSON');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }
  return value;
}

function pathParam(event, name) {
  const value = event && event.pathParameters && event.pathParameters[name];
  if (typeof value !== 'string' || !value || value.length > 100 || !/^[A-Za-z0-9_.:#-]+$/.test(value)) {
    throw new HttpError(400, `Invalid ${name}`);
  }
  return value;
}

function queryParam(event, name) {
  const value = event && event.queryStringParameters && event.queryStringParameters[name];
  return typeof value === 'string' ? value.trim() : '';
}

// Wraps a handler: structured logging, HttpError -> JSON error, anything else -> generic 500.
function wrap(name, fn) {
  return async (event, context) => {
    const started = Date.now();
    try {
      const result = await fn(event, context);
      console.log(JSON.stringify({ level: 'info', fn: name, status: result && result.statusCode, ms: Date.now() - started }));
      return result;
    } catch (err) {
      if (err instanceof HttpError) {
        console.warn(JSON.stringify({ level: 'warn', fn: name, status: err.status, message: err.message }));
        const error = { message: err.message };
        if (err.details) error.details = err.details;
        return respond(err.status, { error });
      }
      console.error(JSON.stringify({ level: 'error', fn: name, message: err.message, stack: err.stack }));
      return respond(500, { error: { message: 'Internal server error' } });
    }
  };
}

module.exports = { HttpError, respond, ok, created, parseBody, pathParam, queryParam, wrap };
