import { getConfig } from './config';
import { getIdToken } from './auth';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Three API Gateways: public (no auth), customer (auth 'user') and admin (auth 'admin').
function baseUrl(auth) {
  const c = getConfig();
  if (auth === 'admin') return c.adminApiUrl;
  if (auth === 'user') return c.customerApiUrl;
  return c.publicApiUrl;
}

// auth: null (public) | 'user' | 'admin'. The Cognito ID token goes in the Authorization header.
export async function api(path, { method = 'GET', body, auth = null, query } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await getIdToken(auth);
    if (!token) throw new ApiError('Your session has expired. Please sign in again.', 401);
    headers.Authorization = token;
  }
  let qs = '';
  if (query) {
    const p = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
    if ([...p].length) qs = `?${p.toString()}`;
  }
  let res;
  try {
    res = await fetch(`${baseUrl(auth)}${path}${qs}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || (data && data.message) || `Request failed (${res.status})`;
    throw new ApiError(res.status === 401 ? 'Your session has expired. Please sign in again.' : msg, res.status);
  }
  return data;
}
