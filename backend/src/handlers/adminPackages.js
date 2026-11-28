'use strict';
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { wrap, ok, created, parseBody, pathParam, HttpError } = require('../lib/http');
const { T, get, put, update, del, queryAll, buildUpdate, isConditionFailed } = require('../lib/db');
const { requireAdmin } = require('../lib/auth');
const v = require('../lib/validate');
const ids = require('../lib/ids');
const { nowIso } = require('../lib/time');
const { packageView } = require('../lib/views');

const s3 = new S3Client({});

// GET /admin/packages  (all packages, including disabled ones)
exports.listPackages = wrap('adminListPackages', async (event) => {
  await requireAdmin(event);
  const lists = await Promise.all(['Active', 'Disabled'].map((status) => queryAll({
    TableName: T.packages,
    IndexName: 'Status-CreatedAt-index',
    KeyConditionExpression: '#s = :s',
    ExpressionAttributeNames: { '#s': 'Status' },
    ExpressionAttributeValues: { ':s': status },
    ScanIndexForward: false,
  })));
  const all = lists.flat().sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt));
  return ok({ packages: all.map(packageView) });
});

// POST /admin/packages
exports.createPackage = wrap('adminCreatePackage', async (event) => {
  const admin = await requireAdmin(event);
  const fields = v.packageFields(parseBody(event));
  const now = nowIso();
  const item = { PackageID: ids.packageId(), ...fields, RatingSum: 0, RatingCount: 0, CreatedAt: now, UpdatedAt: now, CreatedBy: admin.id };
  await put(T.packages, item, 'attribute_not_exists(PackageID)');
  return created({ package: packageView(item) });
});

// PUT /admin/packages/{packageId}  (partial update: price, availability, itinerary, status, ...)
exports.updatePackage = wrap('adminUpdatePackage', async (event) => {
  await requireAdmin(event);
  const id = pathParam(event, 'packageId');
  const fields = v.packageFields(parseBody(event), { partial: true });
  if (!Object.keys(fields).length) throw new HttpError(400, 'No valid fields supplied to update');
  fields.UpdatedAt = nowIso();
  try {
    const item = await update(T.packages, { PackageID: id }, {
      ConditionExpression: 'attribute_exists(PackageID)',
      ...buildUpdate(fields),
    });
    return ok({ package: packageView(item) });
  } catch (e) {
    if (isConditionFailed(e)) throw new HttpError(404, 'Package not found');
    throw e;
  }
});

// DELETE /admin/packages/{packageId}
exports.deletePackage = wrap('adminDeletePackage', async (event) => {
  await requireAdmin(event);
  const id = pathParam(event, 'packageId');
  try {
    await del(T.packages, { PackageID: id }, 'attribute_exists(PackageID)');
  } catch (e) {
    if (isConditionFailed(e)) throw new HttpError(404, 'Package not found');
    throw e;
  }
  return ok({ deleted: true, PackageID: id });
});

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function looksLikeImage(buf, type) {
  if (type === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (type === 'image/png') return buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === 'image/webp') return buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  return false;
}

// POST /admin/uploads   body: { contentType, dataBase64 }  -> { url: "/images/packages/<uuid>.<ext>" }
// Images go to the private S3 images bucket and are served only through CloudFront.
exports.uploadImage = wrap('adminUploadImage', async (event) => {
  await requireAdmin(event);
  const body = parseBody(event);
  const type = v.oneOf(body.contentType, 'contentType', Object.keys(IMAGE_TYPES));
  const b64 = v.str(body.dataBase64, 'dataBase64', { min: 20, max: 5 * 1024 * 1024 });
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new HttpError(400, 'dataBase64 is not valid base64');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(400, 'Image must be 3 MB or smaller');
  if (!looksLikeImage(buf, type)) throw new HttpError(400, 'File content does not match the declared image type');

  const key = ids.imageKey(IMAGE_TYPES[type]);
  await s3.send(new PutObjectCommand({
    Bucket: process.env.IMAGES_BUCKET,
    Key: key,
    Body: buf,
    ContentType: type,
    CacheControl: 'public, max-age=31536000, immutable',
  }));
  return created({ url: `/${key}` });
});
