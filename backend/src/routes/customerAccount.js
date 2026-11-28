'use strict';
const profile = require('../handlers/profile');
const reviews = require('../handlers/reviews');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /profile': profile.getProfile,
  'PUT /profile': profile.updateProfile,
  'POST /reviews': reviews.submitReview,
});
