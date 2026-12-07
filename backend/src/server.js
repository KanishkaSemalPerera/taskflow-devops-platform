'use strict';

const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const app = require('./app');

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start({ port = config.port } = {}) {
  if (config.autoCreate) {
    await db.ensureResources();
  }

  const server = app.listen(port, () => {
    logger.info({ port: server.address().port }, 'taskflow-api listening');
  });

  let shuttingDown = false;
  const shutdown = (signal) =>
    new Promise((resolve) => {
      if (shuttingDown) return resolve();
      shuttingDown = true;
      logger.info({ signal }, 'shutting down');

      const timer = setTimeout(() => {
        logger.error('forced shutdown after timeout');
        server.closeAllConnections();
      }, SHUTDOWN_TIMEOUT_MS);
      timer.unref();

      server.close((err) => {
        clearTimeout(timer);
        db.destroy();
        if (err) logger.error({ err }, 'error during shutdown');
        else logger.info('shutdown complete');
        resolve();
      });
      server.closeIdleConnections();
    });

  return { server, shutdown };
}

/* istanbul ignore next -- process entrypoint */
if (require.main === module) {
  start()
    .then(({ shutdown }) => {
      for (const signal of ['SIGTERM', 'SIGINT']) {
        process.once(signal, () => shutdown(signal).then(() => process.exit(0)));
      }
    })
    .catch((err) => {
      logger.fatal({ err }, 'failed to start');
      process.exit(1);
    });
}

module.exports = { start };
