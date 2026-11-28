'use strict';
const { wrap, ok, parseBody } = require('../lib/http');
const { T, get, put, update, buildUpdate, isConditionFailed } = require('../lib/db');
const { currentUser } = require('../lib/auth');
const v = require('../lib/validate');
const { nowIso } = require('../lib/time');

async function ensureProfile(user) {
  let profile = await get(T.users, { UserID: user.id });
  if (!profile) {
    profile = { UserID: user.id, Name: user.name, Email: user.email, Phone: user.phone, Address: '', CreatedAt: nowIso() };
    try {
      await put(T.users, profile, 'attribute_not_exists(UserID)');
    } catch (e) {
      if (!isConditionFailed(e)) throw e;
      profile = await get(T.users, { UserID: user.id });
    }
  }
  return profile;
}

// GET /profile
exports.getProfile = wrap('getProfile', async (event) => {
  const user = currentUser(event);
  return ok({ profile: await ensureProfile(user) });
});

// PUT /profile   body: { name?, phone?, address? }
exports.updateProfile = wrap('updateProfile', async (event) => {
  const user = currentUser(event);
  const body = parseBody(event);
  await ensureProfile(user);
  const fields = {};
  if (body.name !== undefined) fields.Name = v.str(body.name, 'Name', { min: 2, max: 100 });
  if (body.phone !== undefined) fields.Phone = v.phone(body.phone, 'Phone');
  if (body.address !== undefined) fields.Address = v.str(body.address, 'Address', { min: 0, max: 300 });
  if (!Object.keys(fields).length) return ok({ profile: await ensureProfile(user) });
  fields.UpdatedAt = nowIso();
  const profile = await update(T.users, { UserID: user.id }, buildUpdate(fields));
  return ok({ profile });
});
