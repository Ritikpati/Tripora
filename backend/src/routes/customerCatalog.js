'use strict';
// Lambda "customer_catalog": public package catalogue (no sign-in) + customer profile and reviews.
const packages = require('../handlers/packages');
const profile = require('../handlers/profile');
const reviews = require('../handlers/reviews');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /packages': packages.listPackages,
  'GET /packages/{packageId}': packages.getPackage,
  'GET /profile': profile.getProfile,
  'PUT /profile': profile.updateProfile,
  'POST /reviews': reviews.submitReview,
});
