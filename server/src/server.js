import app from './app.js';
import env from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';

let server;

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  if (!server) {
    disconnectDb()
      .catch((error) =>
        console.error('Error closing MongoDB connection', error),
      )
      .finally(() => process.exit(0));
    return;
  }

  server.close(async (error) => {
    if (error) {
      console.error('Error closing HTTP server', error);
      process.exit(1);
      return;
    }
    try {
      await disconnectDb();
      process.exit(0);
    } catch (disconnectError) {
      console.error('Error closing MongoDB connection', disconnectError);
      process.exit(1);
    }
  });
  server.closeIdleConnections?.();
}

async function start() {
  try {
    await connectDb(env.MONGODB_URI);
    server = app.listen(env.PORT, () => {
      console.log(`Hisaab API listening on port ${env.PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception', error);
  process.exit(1);
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
