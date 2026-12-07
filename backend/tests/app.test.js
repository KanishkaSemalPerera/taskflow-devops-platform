'use strict';

const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBClient, DescribeTableCommand } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const ddbMock = mockClient(DynamoDBClient);
const docMock = mockClient(DynamoDBDocumentClient);
const s3Mock = mockClient(S3Client);

const app = require('../src/app');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(() => {
  ddbMock.reset();
  docMock.reset();
  s3Mock.reset();
});

describe('GET /health', () => {
  it('returns ok without calling AWS', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(ddbMock.calls()).toHaveLength(0);
    expect(docMock.calls()).toHaveLength(0);
    expect(s3Mock.calls()).toHaveLength(0);
  });

  it('sets helmet security headers', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('sets the CORS header', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://example.com');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });
});

describe('GET /ready', () => {
  it('returns 200 when DescribeTable succeeds', async () => {
    ddbMock.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(ddbMock.commandCalls(DescribeTableCommand)[0].args[0].input).toEqual({
      TableName: 'taskflow-tasks',
    });
  });

  it('returns 503 when DescribeTable fails', async () => {
    ddbMock.on(DescribeTableCommand).rejects(new Error('boom'));
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
  });
});

describe('GET /metrics', () => {
  it('exposes default and HTTP metrics', async () => {
    await request(app).get('/health');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
    expect(res.text).toContain('process_cpu_user_seconds_total');
    expect(res.text).toMatch(/http_requests_total\{method="GET",route="\/health",status="200"\} \d+/);
    expect(res.text).toContain('http_request_duration_seconds_bucket');
  });

  it('labels unknown routes as unmatched', async () => {
    const res404 = await request(app).get('/nope');
    expect(res404.status).toBe(404);
    const res = await request(app).get('/metrics');
    expect(res.text).toMatch(/http_requests_total\{method="GET",route="unmatched",status="404"\}/);
  });
});

describe('GET /api/info', () => {
  const originalAppEnv = process.env.APP_ENV;
  afterEach(() => {
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;
  });

  it('returns app info with environment defaulting to kubernetes', async () => {
    delete process.env.APP_ENV;
    const res = await request(app).get('/api/info');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      app: 'taskflow-api',
      version: 'dev',
      pod: require('node:os').hostname(),
      environment: 'kubernetes',
    });
  });

  it('uses APP_ENV for environment when set', async () => {
    process.env.APP_ENV = 'staging';
    const res = await request(app).get('/api/info');
    expect(res.status).toBe(200);
    expect(res.body.environment).toBe('staging');
  });
});

describe('GET /api/tasks', () => {
  it('returns tasks sorted by createdAt desc across pages', async () => {
    docMock
      .on(ScanCommand)
      .resolvesOnce({
        Items: [{ id: 'a', title: 'A', done: false, createdAt: '2026-01-01T00:00:00.000Z' }],
        LastEvaluatedKey: { id: 'a' },
      })
      .resolvesOnce({
        Items: [
          { id: 'c', title: 'C', done: false, createdAt: '2026-03-01T00:00:00.000Z' },
          { id: 'b', title: 'B', done: true, createdAt: '2026-02-01T00:00:00.000Z' },
        ],
      });

    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(200);
    expect(res.body.map((t) => t.id)).toEqual(['c', 'b', 'a']);
    expect(docMock.commandCalls(ScanCommand)).toHaveLength(2);
    expect(docMock.commandCalls(ScanCommand)[1].args[0].input.ExclusiveStartKey).toEqual({ id: 'a' });
  });

  it('returns an empty list when there are no items', async () => {
    docMock.on(ScanCommand).resolves({});
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns 500 when DynamoDB fails', async () => {
    docMock.on(ScanCommand).rejects(new Error('ddb down'));
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal server error' });
  });
});

describe('POST /api/tasks', () => {
  it('creates a task in DynamoDB and S3', async () => {
    docMock.on(PutCommand).resolves({});
    s3Mock.on(PutObjectCommand).resolves({});

    const res = await request(app).post('/api/tasks').send({ title: '  Write tests ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ title: 'Write tests', done: false });
    expect(res.body.id).toMatch(UUID_RE);
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);

    const put = docMock.commandCalls(PutCommand)[0].args[0].input;
    expect(put).toEqual({ TableName: 'taskflow-tasks', Item: res.body });

    const obj = s3Mock.commandCalls(PutObjectCommand)[0].args[0].input;
    expect(obj.Bucket).toBe('taskflow-attachments');
    expect(obj.Key).toBe(`tasks/${res.body.id}.json`);
    expect(obj.ContentType).toBe('application/json');
    expect(JSON.parse(obj.Body)).toEqual(res.body);
  });

  it.each([[{}], [{ title: '' }], [{ title: '   ' }], [{ title: 42 }]])(
    'returns 400 for invalid body %j',
    async (body) => {
      const res = await request(app).post('/api/tasks').send(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'title is required' });
      expect(docMock.calls()).toHaveLength(0);
      expect(s3Mock.calls()).toHaveLength(0);
    },
  );

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid JSON body' });
  });

  it('returns 500 when S3 fails', async () => {
    docMock.on(PutCommand).resolves({});
    s3Mock.on(PutObjectCommand).rejects(new Error('s3 down'));
    const res = await request(app).post('/api/tasks').send({ title: 'x' });
    expect(res.status).toBe(500);
  });
});

describe('PATCH /api/tasks/:id', () => {
  it('updates the done flag', async () => {
    const updated = { id: 'abc', title: 'T', done: true, createdAt: '2026-01-01T00:00:00.000Z' };
    docMock.on(UpdateCommand).resolves({ Attributes: updated });

    const res = await request(app).patch('/api/tasks/abc').send({ done: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(updated);

    const input = docMock.commandCalls(UpdateCommand)[0].args[0].input;
    expect(input.Key).toEqual({ id: 'abc' });
    expect(input.ConditionExpression).toBe('attribute_exists(id)');
    expect(input.ExpressionAttributeValues).toEqual({ ':done': true });
  });

  it('returns 404 when the task does not exist', async () => {
    const err = new Error('The conditional request failed');
    err.name = 'ConditionalCheckFailedException';
    docMock.on(UpdateCommand).rejects(err);

    const res = await request(app).patch('/api/tasks/missing').send({ done: false });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'task not found' });
  });

  it.each([[{}], [{ done: 'yes' }], [{ done: 1 }]])('returns 400 for invalid body %j', async (body) => {
    const res = await request(app).patch('/api/tasks/abc').send(body);
    expect(res.status).toBe(400);
    expect(docMock.calls()).toHaveLength(0);
  });

  it('returns 500 on other DynamoDB errors', async () => {
    docMock.on(UpdateCommand).rejects(new Error('throttled'));
    const res = await request(app).patch('/api/tasks/abc').send({ done: true });
    expect(res.status).toBe(500);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('deletes the task and its S3 object and returns 204', async () => {
    docMock.on(DeleteCommand).resolves({});
    s3Mock.on(DeleteObjectCommand).resolves({});

    const res = await request(app).delete('/api/tasks/abc');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(docMock.commandCalls(DeleteCommand)[0].args[0].input).toEqual({
      TableName: 'taskflow-tasks',
      Key: { id: 'abc' },
    });
    expect(s3Mock.commandCalls(DeleteObjectCommand)[0].args[0].input).toEqual({
      Bucket: 'taskflow-attachments',
      Key: 'tasks/abc.json',
    });
  });
});
