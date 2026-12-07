'use strict';

const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');

let ddbMock;
let s3Mock;
let DescribeTableCommand;
let HeadBucketCommand;

function loadServer(env = {}) {
  const saved = { AUTO_CREATE: process.env.AUTO_CREATE };
  Object.assign(process.env, env);
  let mod;
  jest.isolateModules(() => {
    ({ DescribeTableCommand } = require('@aws-sdk/client-dynamodb'));
    ({ HeadBucketCommand } = require('@aws-sdk/client-s3'));
    mod = require('../src/server');
    const db = require('../src/db');
    ddbMock = mockClient(db.ddb);
    s3Mock = mockClient(db.s3);
  });
  if (saved.AUTO_CREATE === undefined) delete process.env.AUTO_CREATE;
  else process.env.AUTO_CREATE = saved.AUTO_CREATE;
  return mod;
}

it('starts, serves requests and shuts down gracefully', async () => {
  const { start } = loadServer();
  const { server, shutdown } = await start({ port: 0 });
  await new Promise((r) => server.once('listening', r));

  const res = await request(server).get('/health');
  expect(res.status).toBe(200);
  expect(ddbMock.calls()).toHaveLength(0);

  await shutdown('SIGTERM');
  expect(server.listening).toBe(false);
  await shutdown('SIGTERM'); // idempotent
});

it('ensures resources at startup when AUTO_CREATE=true', async () => {
  const { start } = loadServer({ AUTO_CREATE: 'true' });
  ddbMock.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
  s3Mock.on(HeadBucketCommand).resolves({});

  const { server, shutdown } = await start({ port: 0 });
  await new Promise((r) => server.once('listening', r));
  expect(ddbMock.commandCalls(DescribeTableCommand)).toHaveLength(1);
  expect(s3Mock.commandCalls(HeadBucketCommand)).toHaveLength(1);
  await shutdown('SIGTERM');
});
