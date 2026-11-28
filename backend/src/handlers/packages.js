'use strict';
const { wrap, ok, pathParam, queryParam, HttpError } = require('../lib/http');
const { T, get, queryAll } = require('../lib/db');
const { packageView } = require('../lib/views');
const { policyDescription } = require('../lib/policy');

// GET /packages  (public) - optional ?destination= &q= &minPrice= &maxPrice= &sort=
exports.listPackages = wrap('listPackages', async (event) => {
  const items = await queryAll({
    TableName: T.packages,
    IndexName: 'Status-CreatedAt-index',
    KeyConditionExpression: '#s = :active',
    ExpressionAttributeNames: { '#s': 'Status' },
    ExpressionAttributeValues: { ':active': 'Active' },
    ScanIndexForward: false,
  });
  let list = items.map(packageView);

  const destination = queryParam(event, 'destination').toLowerCase();
  const q = queryParam(event, 'q').toLowerCase();
  const min = Number(queryParam(event, 'minPrice'));
  const max = Number(queryParam(event, 'maxPrice'));
  if (destination) list = list.filter((p) => p.Destination.toLowerCase().includes(destination));
  if (q) list = list.filter((p) => `${p.Name} ${p.Destination} ${p.Description}`.toLowerCase().includes(q));
  if (queryParam(event, 'minPrice') && Number.isFinite(min)) list = list.filter((p) => p.Price >= min);
  if (queryParam(event, 'maxPrice') && Number.isFinite(max)) list = list.filter((p) => p.Price <= max);

  const sort = queryParam(event, 'sort');
  if (sort === 'price_asc') list.sort((a, b) => a.Price - b.Price);
  else if (sort === 'price_desc') list.sort((a, b) => b.Price - a.Price);
  else if (sort === 'rating') list.sort((a, b) => b.Rating - a.Rating);

  return ok({ packages: list });
});

// GET /packages/{packageId}  (public)
exports.getPackage = wrap('getPackage', async (event) => {
  const id = pathParam(event, 'packageId');
  const pkg = await get(T.packages, { PackageID: id });
  if (!pkg || pkg.Status !== 'Active') throw new HttpError(404, 'Package not found');
  const reviews = await queryAll({
    TableName: T.reviews,
    IndexName: 'PackageID-CreatedAt-index',
    KeyConditionExpression: 'PackageID = :p',
    ExpressionAttributeValues: { ':p': id },
    ScanIndexForward: false,
    Limit: 20,
  }, 20);
  return ok({
    package: packageView(pkg),
    reviews: reviews.map((r) => ({ UserName: r.UserName, Rating: r.Rating, Review: r.Review, CreatedAt: r.CreatedAt })),
    cancellationPolicy: policyDescription(),
  });
});
