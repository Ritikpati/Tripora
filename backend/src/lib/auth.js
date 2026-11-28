'use strict';
const { HttpError } = require('./http');
const { T, get } = require('./db');

// API Gateway's Cognito authorizer has already verified the JWT signature, issuer and expiry.
// The claims arrive in requestContext.authorizer.claims.
function claims(event) {
  const c = event && event.requestContext && event.requestContext.authorizer && event.requestContext.authorizer.claims;
  if (!c || !c.sub) throw new HttpError(401, 'Authentication required');
  return c;
}

function groupsOf(c) {
  const raw = c['cognito:groups'];
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return [];
  return raw.replace(/[[\]]/g, '').split(/[\s,]+/).filter(Boolean);
}

function currentUser(event) {
  const c = claims(event);
  return {
    id: c.sub,
    email: String(c.email || '').toLowerCase(),
    name: c.name || '',
    phone: c.phone_number || '',
  };
}

// Admin check enforced on the backend: valid admin-pool token + "admin" group + active record in the Admins table.
async function requireAdmin(event) {
  const c = claims(event);
  if (!groupsOf(c).includes('admin')) throw new HttpError(403, 'Admin access required');
  const admin = await get(T.admins, { AdminID: c.sub });
  if (!admin || admin.Status !== 'Active') throw new HttpError(403, 'Admin access required');
  return { id: c.sub, email: admin.Email, name: admin.Name || c.name || '', role: admin.Role || 'Admin' };
}

module.exports = { claims, groupsOf, currentUser, requireAdmin };
