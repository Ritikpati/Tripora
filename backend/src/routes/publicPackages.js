'use strict';
const h = require('../handlers/packages');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /packages': h.listPackages,
  'GET /packages/{packageId}': h.getPackage,
});
