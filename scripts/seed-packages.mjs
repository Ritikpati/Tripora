// Usage: node seed-packages.mjs <PackagesTableName> [region]
// Loads data/packages.json into the DynamoDB Packages table. Safe to re-run (it overwrites the same PackageIDs).
import { readFileSync } from 'node:fs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

const table = process.argv[2] || process.env.TABLE_PACKAGES;
const region = process.argv[3] || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
if (!table) {
  console.error('Usage: node seed-packages.mjs <PackagesTableName> [region]');
  process.exit(1);
}
const packages = JSON.parse(readFileSync(new URL('../data/packages.json', import.meta.url), 'utf8'));
const doc = DynamoDBDocumentClient.from(new DynamoDBClient(region ? { region } : {}));

for (let i = 0; i < packages.length; i += 25) {
  const chunk = packages.slice(i, i + 25);
  let request = { [table]: chunk.map((Item) => ({ PutRequest: { Item } })) };
  for (let attempt = 0; attempt < 5 && Object.keys(request).length; attempt += 1) {
    const res = await doc.send(new BatchWriteCommand({ RequestItems: request }));
    request = res.UnprocessedItems && Object.keys(res.UnprocessedItems).length ? res.UnprocessedItems : {};
  }
  if (Object.keys(request).length) throw new Error('Some items could not be written');
}
console.log(`Seeded ${packages.length} packages into ${table}`);
