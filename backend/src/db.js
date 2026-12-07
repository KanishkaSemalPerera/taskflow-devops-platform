'use strict';

const {
  DynamoDBClient,
  DescribeTableCommand,
  CreateTableCommand,
  waitUntilTableExists,
} = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');
const { S3Client, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3');
const config = require('./config');
const logger = require('./logger');

const clientConfig = { region: config.region };
if (config.endpoint) {
  // Local emulator (e.g. Floci at http://localhost:4566).
  clientConfig.endpoint = config.endpoint;
  if (!process.env.AWS_ACCESS_KEY_ID) {
    clientConfig.credentials = { accessKeyId: 'test', secretAccessKey: 'test' };
  }
}

const ddb = new DynamoDBClient(clientConfig);
const docClient = DynamoDBDocumentClient.from(ddb, {
  marshallOptions: { removeUndefinedValues: true },
});
const s3 = new S3Client({ ...clientConfig, forcePathStyle: true });

function isNotFound(err) {
  return (
    err?.name === 'ResourceNotFoundException' ||
    err?.name === 'NotFound' ||
    err?.name === 'NoSuchBucket' ||
    err?.$metadata?.httpStatusCode === 404
  );
}

async function ensureTable() {
  try {
    await ddb.send(new DescribeTableCommand({ TableName: config.tableName }));
    logger.info({ table: config.tableName }, 'table exists');
  } catch (err) {
    if (!isNotFound(err)) throw err;
    logger.info({ table: config.tableName }, 'creating table');
    await ddb.send(
      new CreateTableCommand({
        TableName: config.tableName,
        AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
        KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
        BillingMode: 'PAY_PER_REQUEST',
      }),
    );
    await waitUntilTableExists(
      { client: ddb, maxWaitTime: 60, minDelay: 1 },
      { TableName: config.tableName },
    );
  }
}

async function ensureBucket() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: config.bucketName }));
    logger.info({ bucket: config.bucketName }, 'bucket exists');
  } catch (err) {
    if (!isNotFound(err)) throw err;
    logger.info({ bucket: config.bucketName }, 'creating bucket');
    const input = { Bucket: config.bucketName };
    if (config.region !== 'us-east-1') {
      input.CreateBucketConfiguration = { LocationConstraint: config.region };
    }
    await s3.send(new CreateBucketCommand(input));
  }
}

async function ensureResources() {
  await ensureTable();
  await ensureBucket();
}

function destroy() {
  docClient.destroy();
  ddb.destroy();
  s3.destroy();
}

module.exports = { ddb, docClient, s3, ensureResources, destroy };
