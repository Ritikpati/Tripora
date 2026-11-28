'use strict';
const h = require('../handlers/adminPackages');
const { createRouter } = require('../lib/router');

module.exports = createRouter({
  'GET /admin/packages': h.listPackages,
  'POST /admin/packages': h.createPackage,
  'PUT /admin/packages/{packageId}': h.updatePackage,
  'DELETE /admin/packages/{packageId}': h.deletePackage,
  'POST /admin/uploads': h.uploadImage,
});
