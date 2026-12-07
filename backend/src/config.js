'use strict';

const config = {
  port: Number.parseInt(process.env.PORT, 10) || 8080,
  region: process.env.AWS_REGION || 'us-east-1',
  endpoint: process.env.AWS_ENDPOINT_URL || undefined,
  tableName: process.env.TABLE_NAME || 'taskflow-tasks',
  bucketName: process.env.BUCKET_NAME || 'taskflow-attachments',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  appVersion: process.env.APP_VERSION || 'dev',
  autoCreate: process.env.AUTO_CREATE === 'true',
  logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
};

module.exports = config;
