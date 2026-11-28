'use strict';
// Minimal in-memory DynamoDB stand-in that understands only the expression shapes used by the handlers.
const real = jest_free_real();
function jest_free_real() {
  // reuse the real pure helper (buildUpdate) without loading the SDK
  return {
    buildUpdate(fields, extra = {}) {
      const names = { ...(extra.names || {}) };
      const values = { ...(extra.values || {}) };
      const sets = [];
      let i = 0;
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined) continue;
        names[`#u${i}`] = k; values[`:u${i}`] = v; sets.push(`#u${i} = :u${i}`); i += 1;
      }
      if (!sets.length) throw new Error('buildUpdate: nothing to update');
      return { UpdateExpression: `SET ${sets.join(', ')}`, ExpressionAttributeNames: names, ExpressionAttributeValues: values };
    },
  };
}

const KEYS = { Users: 'UserID', Admins: 'AdminID', Packages: 'PackageID', Bookings: 'BookingID', Payments: 'PaymentID', Refunds: 'RefundID', Reviews: 'ReviewID' };
const store = {};
const tbl = (t) => (store[t] = store[t] || new Map());
const reset = () => Object.keys(store).forEach((k) => delete store[k]);

const err = (name) => Object.assign(new Error(name), { name });
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function resolveName(tok, names) { return names && names[tok] ? names[tok] : tok; }

function evalCond(expr, item, names = {}, values = {}) {
  if (!expr) return true;
  // BETWEEN uses its own AND; protect it
  const protectedExpr = expr.replace(/(\S+) BETWEEN (:\w+) AND (:\w+)/g, '$1 BETWEEN $2 &&& $3');
  return protectedExpr.split(' AND ').every((part) => {
    part = part.trim();
    let m;
    if ((m = part.match(/^attribute_not_exists\((.+)\)$/))) return !item || item[resolveName(m[1], names)] === undefined;
    if ((m = part.match(/^attribute_exists\((.+)\)$/))) return !!item && item[resolveName(m[1], names)] !== undefined;
    if ((m = part.match(/^contains\((\S+), (:\w+)\)$/))) return String((item || {})[resolveName(m[1], names)] || '').includes(values[m[2]]);
    if ((m = part.match(/^(\S+) BETWEEN (:\w+) &&& (:\w+)$/))) { const v = (item || {})[resolveName(m[1], names)]; return v >= values[m[2]] && v <= values[m[3]]; }
    if ((m = part.match(/^(\S+) (=|>=|<=|<>) (:\w+)$/))) {
      const v = (item || {})[resolveName(m[1], names)]; const w = values[m[3]];
      return m[2] === '=' ? v === w : m[2] === '>=' ? v >= w : m[2] === '<=' ? v <= w : v !== w;
    }
    throw new Error(`fakeDb: unsupported condition "${part}"`);
  });
}

function applyUpdate(item, expr, names = {}, values = {}) {
  const out = { ...item };
  const resolveVal = (tok) => {
    tok = tok.trim();
    let m;
    if ((m = tok.match(/^if_not_exists\((\S+), (:\w+)\)$/))) { const a = resolveName(m[1], names); return out[a] === undefined ? values[m[2]] : out[a]; }
    if (tok.startsWith(':')) return values[tok];
    return out[resolveName(tok, names)];
  };
  if (expr.startsWith('ADD ')) {
    const [a, v] = expr.slice(4).trim().split(/\s+/);
    const n = resolveName(a, names); out[n] = (out[n] || 0) + values[v];
    return out;
  }
  if (!expr.startsWith('SET ')) throw new Error(`fakeDb: unsupported update "${expr}"`);
  expr.slice(4).split(/,\s(?![^(]*\))/).forEach((assign) => {
    const [lhs, rhs] = assign.split(' = ');
    let m;
    if ((m = rhs.match(/^(.+) ([+-]) (.+)$/))) {
      const l = resolveVal(m[1]); const r = resolveVal(m[3]);
      out[resolveName(lhs.trim(), names)] = m[2] === '+' ? l + r : l - r;
    } else out[resolveName(lhs.trim(), names)] = resolveVal(rhs);
  });
  return out;
}

const GSI_RANGE = { 'UserID-CreatedAt-index': 'CreatedAt', 'BookingStatus-CreatedAt-index': 'CreatedAt', 'BookingStatus-TravelDate-index': 'TravelDate' };

const db = {
  T: { users: 'Users', admins: 'Admins', packages: 'Packages', bookings: 'Bookings', payments: 'Payments', refunds: 'Refunds', reviews: 'Reviews' },
  async get(t, key) { const it = tbl(t).get(key[KEYS[t]]); return it ? clone(it) : null; },
  async put(t, item, cond) {
    const cur = tbl(t).get(item[KEYS[t]]);
    if (!evalCond(cond, cur, {}, {})) throw err('ConditionalCheckFailedException');
    tbl(t).set(item[KEYS[t]], clone(item)); return item;
  },
  async update(t, key, p) {
    const cur = tbl(t).get(key[KEYS[t]]);
    if (!evalCond(p.ConditionExpression, cur, p.ExpressionAttributeNames, p.ExpressionAttributeValues)) throw err('ConditionalCheckFailedException');
    const next = applyUpdate(cur || { ...key }, p.UpdateExpression, p.ExpressionAttributeNames, p.ExpressionAttributeValues);
    tbl(t).set(key[KEYS[t]], next); return clone(next);
  },
  async del(t, key, cond) {
    const cur = tbl(t).get(key[KEYS[t]]);
    if (!evalCond(cond, cur, {}, {})) throw err('ConditionalCheckFailedException');
    tbl(t).delete(key[KEYS[t]]);
  },
  async queryAll(p, max = 2000) {
    let rows = [...tbl(p.TableName).values()].filter((it) => evalCond(p.KeyConditionExpression, it, p.ExpressionAttributeNames, p.ExpressionAttributeValues));
    if (p.FilterExpression) rows = rows.filter((it) => evalCond(p.FilterExpression, it, p.ExpressionAttributeNames, p.ExpressionAttributeValues));
    const r = GSI_RANGE[p.IndexName];
    if (r) rows.sort((a, b) => String(a[r]).localeCompare(String(b[r])) * (p.ScanIndexForward === false ? -1 : 1));
    return clone(rows.slice(0, max));
  },
  async count(p) { return (await db.queryAll(p, 1e9)).length; },
  async scanAll(p, max = 2000) { return clone([...tbl(p.TableName).values()].slice(0, max)); },
  async scanCount(t) { return tbl(t).size; },
  async transact(items) {
    // check all conditions first, then apply (atomic)
    const snapshot = Object.fromEntries(Object.entries(store).map(([k, m]) => [k, new Map(m)]));
    try {
      for (const it of items) {
        if (it.Put) await db.put(it.Put.TableName, it.Put.Item, it.Put.ConditionExpression);
        else if (it.Update) await db.update(it.Update.TableName, it.Update.Key, it.Update);
      }
    } catch (e) {
      Object.keys(store).forEach((k) => delete store[k]);
      Object.entries(snapshot).forEach(([k, m]) => { store[k] = m; });
      throw err('TransactionCanceledException');
    }
  },
  buildUpdate: real.buildUpdate,
  isConditionFailed: (e) => e && e.name === 'ConditionalCheckFailedException',
  isTxnCancelled: (e) => e && e.name === 'TransactionCanceledException',
  reset,
  _tbl: tbl,
};
module.exports = db;
