'use strict';

const { mockClient } = require('aws-sdk-client-mock');

const ENV_KEYS = ['AWS_ENDPOINT_URL', 'AWS_REGION', 'AWS_ACCESS_KEY_ID', 'TABLE_NAME', 'BUCKET_NAME'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

// db.js reads env at load time, so each test loads an isolated copy (including its own
// copy of the AWS SDK) and mocks that copy's client instances and command classes.
let ddbMock;
let s3Mock;
let DescribeTableCommand;
let CreateTableCommand;
let HeadBucketCommand;
let CreateBucketCommand;

function loadDb(env = {}) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  let db;
  jest.isolateModules(() => {
    ({ DescribeTableCommand, CreateTableCommand } = require('@aws-sdk/client-dynamodb'));
    ({ HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3'));
    db = require('../src/db');
  });
  ddbMock = mockClient(db.ddb);
  s3Mock = mockClient(db.s3);
  return db;
}

function notFound(name) {
  const err = new Error(name);
  err.name = name;
  return err;
}

afterAll(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('client configuration', () => {
  it('uses AWS defaults when no endpoint is set', async () => {
    const { s3, ddb, destroy } = loadDb();
    expect(await ddb.config.region()).toBe('us-east-1');
    expect(s3.config.forcePathStyle).toBe(true);
    destroy();
  });

  it('uses AWS_ENDPOINT_URL and dummy credentials for a local emulator', async () => {
    const { ddb, s3, destroy } = loadDb({
      AWS_ENDPOINT_URL: 'http://localhost:4566',
      AWS_REGION: 'ap-southeast-2',
    });
    const ddbEndpoint = await ddb.config.endpoint();
    const s3Endpoint = await s3.config.endpoint();
    expect(ddbEndpoint.hostname).toBe('localhost');
    expect(ddbEndpoint.port).toBe(4566);
    expect(s3Endpoint.hostname).toBe('localhost');
    expect(s3.config.forcePathStyle).toBe(true);
    expect(await ddb.config.region()).toBe('ap-southeast-2');
    expect((await ddb.config.credentials()).accessKeyId).toBe('test');
    destroy();
  });
});

describe('ensureResources', () => {
  it('does nothing when table and bucket exist', async () => {
    const { ensureResources } = loadDb();
    ddbMock.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
    s3Mock.on(HeadBucketCommand).resolves({});

    await ensureResources();
    expect(ddbMock.commandCalls(CreateTableCommand)).toHaveLength(0);
    expect(s3Mock.commandCalls(CreateBucketCommand)).toHaveLength(0);
  });

  it('creates the table and bucket when missing (us-east-1)', async () => {
    const { ensureResources } = loadDb({ TABLE_NAME: 't1', BUCKET_NAME: 'b1' });
    ddbMock
      .on(DescribeTableCommand)
      .rejectsOnce(notFound('ResourceNotFoundException'))
      .resolves({ Table: { TableStatus: 'ACTIVE' } });
    ddbMock.on(CreateTableCommand).resolves({});
    s3Mock.on(HeadBucketCommand).rejects(notFound('NotFound'));
    s3Mock.on(CreateBucketCommand).resolves({});

    await ensureResources();

    const table = ddbMock.commandCalls(CreateTableCommand)[0].args[0].input;
    expect(table).toMatchObject({
      TableName: 't1',
      KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
      BillingMode: 'PAY_PER_REQUEST',
    });
    expect(s3Mock.commandCalls(CreateBucketCommand)[0].args[0].input).toEqual({ Bucket: 'b1' });
  });

  it('sets LocationConstraint outside us-east-1', async () => {
    const { ensureResources } = loadDb({ AWS_REGION: 'ap-southeast-2' });
    ddbMock.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
    const err = new Error('unknown');
    err.$metadata = { httpStatusCode: 404 };
    s3Mock.on(HeadBucketCommand).rejects(err);
    s3Mock.on(CreateBucketCommand).resolves({});

    await ensureResources();
    expect(s3Mock.commandCalls(CreateBucketCommand)[0].args[0].input).toEqual({
      Bucket: 'taskflow-attachments',
      CreateBucketConfiguration: { LocationConstraint: 'ap-southeast-2' },
    });
  });

  it('rethrows unexpected table errors', async () => {
    const { ensureResources } = loadDb();
    ddbMock.on(DescribeTableCommand).rejects(notFound('AccessDeniedException'));
    await expect(ensureResources()).rejects.toThrow('AccessDeniedException');
  });

  it('rethrows unexpected bucket errors', async () => {
    const { ensureResources } = loadDb();
    ddbMock.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
    s3Mock.on(HeadBucketCommand).rejects(notFound('Forbidden'));
    await expect(ensureResources()).rejects.toThrow('Forbidden');
  });
});
