'use strict';

const pino = require('pino');
const config = require('./config');

const logger = pino({
  level: config.logLevel,
  base: { app: 'taskflow-api', version: config.appVersion },
  timestamp: pino.stdTimeFunctions.isoTime,
});

module.exports = logger;
