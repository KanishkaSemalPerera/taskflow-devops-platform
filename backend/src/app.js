'use strict';

const os = require('node:os');
const { randomUUID } = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { DescribeTableCommand } = require('@aws-sdk/client-dynamodb');
const {
  ScanCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} = require('@aws-sdk/lib-dynamodb');
const { PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const config = require('./config');
const logger = require('./logger');
const { ddb, docClient, s3 } = require('./db');
const { metricsMiddleware, metricsHandler } = require('./metrics');

const app = express();
app.disable('x-powered-by');

app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/metrics' },
  }),
);
app.use(helmet());
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '100kb' }));
app.use(metricsMiddleware);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/ready', async (req, res) => {
  try {
    await ddb.send(new DescribeTableCommand({ TableName: config.tableName }));
    res.json({ status: 'ready' });
  } catch (err) {
    req.log.warn({ err }, 'readiness check failed');
    res.status(503).json({ status: 'unavailable' });
  }
});

app.get('/metrics', metricsHandler);

app.get('/api/info', (_req, res) => {
  res.json({
    app: 'taskflow-api',
    version: config.appVersion,
    pod: os.hostname(),
    environment: process.env.APP_ENV || 'kubernetes',
  });
});

app.get('/api/tasks', async (_req, res) => {
  const items = [];
  let ExclusiveStartKey;
  do {
    const out = await docClient.send(
      new ScanCommand({ TableName: config.tableName, ExclusiveStartKey }),
    );
    items.push(...(out.Items || []));
    ExclusiveStartKey = out.LastEvaluatedKey;
  } while (ExclusiveStartKey);

  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json(items);
});

app.post('/api/tasks', async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }

  const task = { id: randomUUID(), title, done: false, createdAt: new Date().toISOString() };

  await docClient.send(new PutCommand({ TableName: config.tableName, Item: task }));
  await s3.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: `tasks/${task.id}.json`,
      Body: JSON.stringify(task),
      ContentType: 'application/json',
    }),
  );

  return res.status(201).json(task);
});

app.patch('/api/tasks/:id', async (req, res) => {
  const { done } = req.body || {};
  if (typeof done !== 'boolean') {
    return res.status(400).json({ error: 'done must be a boolean' });
  }

  try {
    const out = await docClient.send(
      new UpdateCommand({
        TableName: config.tableName,
        Key: { id: req.params.id },
        UpdateExpression: 'SET done = :done',
        ConditionExpression: 'attribute_exists(id)',
        ExpressionAttributeValues: { ':done': done },
        ReturnValues: 'ALL_NEW',
      }),
    );
    return res.json(out.Attributes);
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      return res.status(404).json({ error: 'task not found' });
    }
    throw err;
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  await docClient.send(
    new DeleteCommand({ TableName: config.tableName, Key: { id: req.params.id } }),
  );
  await s3.send(
    new DeleteObjectCommand({ Bucket: config.bucketName, Key: `tasks/${req.params.id}.json` }),
  );
  res.status(204).end();
});

app.use((_req, res) => {
  res.status(404).json({ error: 'not found' });
});

app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON body' });
  }
  req.log.error({ err }, 'unhandled error');
  return res.status(500).json({ error: 'internal server error' });
});

module.exports = app;
