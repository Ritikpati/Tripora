'use strict';
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, DeleteCommand,
  QueryCommand, ScanCommand, TransactWriteCommand,
} = require('@aws-sdk/lib-dynamodb');

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

const T = {
  users: process.env.TABLE_USERS,
  admins: process.env.TABLE_ADMINS,
  packages: process.env.TABLE_PACKAGES,
  bookings: process.env.TABLE_BOOKINGS,
  payments: process.env.TABLE_PAYMENTS,
  refunds: process.env.TABLE_REFUNDS,
  reviews: process.env.TABLE_REVIEWS,
};

const isConditionFailed = (e) => e && e.name === 'ConditionalCheckFailedException';
const isTxnCancelled = (e) => e && e.name === 'TransactionCanceledException';

async function get(table, key) {
  const r = await doc.send(new GetCommand({ TableName: table, Key: key }));
  return r.Item || null;
}

async function put(table, item, condition) {
  const params = { TableName: table, Item: item };
  if (condition) params.ConditionExpression = condition;
  await doc.send(new PutCommand(params));
  return item;
}

async function update(table, key, params) {
  const r = await doc.send(new UpdateCommand({ TableName: table, Key: key, ReturnValues: 'ALL_NEW', ...params }));
  return r.Attributes;
}

async function del(table, key, condition) {
  const params = { TableName: table, Key: key };
  if (condition) params.ConditionExpression = condition;
  await doc.send(new DeleteCommand(params));
}

// Runs a Query and follows pagination until `max` items are collected.
async function queryAll(params, max = 2000) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await doc.send(new QueryCommand({ ...params, ExclusiveStartKey }));
    items.push(...(r.Items || []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey && items.length < max);
  return items.slice(0, max);
}

async function count(params) {
  let total = 0;
  let ExclusiveStartKey;
  do {
    const r = await doc.send(new QueryCommand({ ...params, Select: 'COUNT', ExclusiveStartKey }));
    total += r.Count || 0;
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return total;
}

async function scanAll(params, max = 2000) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await doc.send(new ScanCommand({ ...params, ExclusiveStartKey }));
    items.push(...(r.Items || []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey && items.length < max);
  return items.slice(0, max);
}

async function scanCount(table) {
  let total = 0;
  let ExclusiveStartKey;
  do {
    const r = await doc.send(new ScanCommand({ TableName: table, Select: 'COUNT', ExclusiveStartKey }));
    total += r.Count || 0;
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return total;
}

async function transact(items) {
  await doc.send(new TransactWriteCommand({ TransactItems: items }));
}

// Builds "SET #u0 = :u0, ..." for the given fields. `extra` carries names/values used by a condition.
function buildUpdate(fields, extra = {}) {
  const names = { ...(extra.names || {}) };
  const values = { ...(extra.values || {}) };
  const sets = [];
  let i = 0;
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    names[`#u${i}`] = k;
    values[`:u${i}`] = v;
    sets.push(`#u${i} = :u${i}`);
    i += 1;
  }
  if (!sets.length) throw new Error('buildUpdate: nothing to update');
  return {
    UpdateExpression: `SET ${sets.join(', ')}`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
}

module.exports = {
  T, get, put, update, del, queryAll, count, scanAll, scanCount, transact, buildUpdate,
  isConditionFailed, isTxnCancelled,
};
