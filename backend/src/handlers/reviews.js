'use strict';
const { wrap, created, parseBody, HttpError } = require('../lib/http');
const { T, get, queryAll, transact, isTxnCancelled } = require('../lib/db');
const { currentUser } = require('../lib/auth');
const v = require('../lib/validate');
const { nowIso } = require('../lib/time');

// POST /reviews   body: { packageId, rating (1-5), review }
// Only customers with a paid (Confirmed) booking for the package can review it, once per package.
exports.submitReview = wrap('submitReview', async (event) => {
  const user = currentUser(event);
  const body = parseBody(event);
  const packageId = v.str(body.packageId, 'packageId', { min: 3, max: 40 });
  const rating = v.int(body.rating, 'Rating', { min: 1, max: 5 });
  const text = v.str(body.review, 'Review', { min: 5, max: 1000 });

  const pkg = await get(T.packages, { PackageID: packageId });
  if (!pkg) throw new HttpError(404, 'Package not found');

  const mine = await queryAll({
    TableName: T.bookings,
    IndexName: 'UserID-CreatedAt-index',
    KeyConditionExpression: 'UserID = :u',
    ExpressionAttributeValues: { ':u': user.id },
  }, 1000);
  if (!mine.some((b) => b.PackageID === packageId && b.BookingStatus === 'Confirmed')) {
    throw new HttpError(403, 'You can review a package after you have a confirmed booking for it');
  }

  const profile = await get(T.users, { UserID: user.id });
  const fullName = (profile && profile.Name) || user.name || 'Traveller';
  const parts = fullName.split(/\s+/);
  const shortName = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];

  const review = {
    ReviewID: `${packageId}#${user.id}`, // deterministic: one review per user per package
    UserID: user.id,
    UserName: shortName,
    PackageID: packageId,
    Rating: rating,
    Review: text,
    CreatedAt: nowIso(),
  };
  try {
    await transact([
      { Put: { TableName: T.reviews, Item: review, ConditionExpression: 'attribute_not_exists(ReviewID)' } },
      {
        Update: {
          TableName: T.packages,
          Key: { PackageID: packageId },
          UpdateExpression: 'SET RatingSum = if_not_exists(RatingSum, :zero) + :r, RatingCount = if_not_exists(RatingCount, :zero) + :one',
          ExpressionAttributeValues: { ':zero': 0, ':r': rating, ':one': 1 },
        },
      },
    ]);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'You have already reviewed this package');
    throw e;
  }
  return created({ review: { UserName: review.UserName, Rating: rating, Review: text, CreatedAt: review.CreatedAt } });
});
