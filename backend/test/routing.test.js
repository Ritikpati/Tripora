'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('./setup');

const root = path.join(__dirname, '..', '..');
const apiTf = fs.readFileSync(path.join(root, 'infra', 'api.tf'), 'utf8');
const lambdaTf = fs.readFileSync(path.join(root, 'infra', 'lambda.tf'), 'utf8');

// functions defined in lambda.tf: name -> handler
const functions = {};
for (const m of lambdaTf.matchAll(/^\s{4}(\w+)\s*= \{ handler = "([^"]+)"/gm)) functions[m[1]] = m[2];

// routes defined in api.tf: "METHOD /path" -> function name
const routes = {};
for (const m of apiTf.matchAll(/= \{ api = "\w+", method = "(\w+)", path = "([^"]+)", fn = "(\w+)" \}/g)) {
  routes[`${m[1]} /${m[2]}`] = m[3];
}

test('there are at most 10 Lambda functions (sandbox limit) and 29 API routes', () => {
  assert.ok(Object.keys(functions).length <= 10, `found ${Object.keys(functions).length} functions`);
  assert.equal(Object.keys(routes).length, 29);
});

test('every Terraform route is served by exactly the function that Terraform points it at', () => {
  const owner = {}; // route key -> function name that implements it in code
  for (const [fnName, handlerPath] of Object.entries(functions)) {
    if (!handlerPath.startsWith('routes/')) continue;
    const mod = require(path.join(__dirname, '..', 'src', handlerPath.split('.')[0]));
    assert.equal(typeof mod.handler, 'function', `${handlerPath} must export handler`);
    for (const key of mod.routes) {
      assert.equal(owner[key], undefined, `route ${key} is implemented twice`);
      owner[key] = fnName;
    }
  }
  assert.deepEqual(owner, routes);
});

test('every handler file referenced by lambda.tf exists and exports its handler', () => {
  for (const handlerPath of Object.values(functions)) {
    const [file, exp] = handlerPath.split('.');
    const mod = require(path.join(__dirname, '..', 'src', file));
    assert.equal(typeof mod[exp], 'function', `${handlerPath} is not a function`);
  }
});

test('router dispatches by method + resource and returns 404 for unknown routes', async () => {
  const pub = require('../src/routes/publicPackages');
  const res = await pub.handler({ httpMethod: 'GET', resource: '/packages', queryStringParameters: null });
  assert.equal(res.statusCode, 200);
  const miss = await pub.handler({ httpMethod: 'GET', resource: '/nope' });
  assert.equal(miss.statusCode, 404);
  const toString = await pub.handler({ httpMethod: 'GET', resource: 'constructor' });
  assert.equal(toString.statusCode, 404);
});

test('the scheduled EventBridge event reaches the reminders job', async () => {
  const stats = require('../src/routes/adminStats');
  const res = await stats.handler({ source: 'aws.events' });
  assert.equal(res.statusCode, 200);
  assert.equal(typeof JSON.parse(res.body).sent, 'number');
});
