import http from 'http';
import mongoose from 'mongoose';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectDb } from './config/db';
import * as models from './models';
import { dictionary } from './services/dictionary.service';
import { createApp } from './app';
import { initSockets } from './sockets';

async function main() {
  dictionary.load();
  logger.info({ words: dictionary.size() }, 'dictionary loaded');
  await connectDb();
  // Build/verify all indexes (unique roomCode, TTL, partial unique active-game, ...)
  await Promise.all(Object.values(models).filter((m): m is mongoose.Model<any> => typeof m === 'function' && 'syncIndexes' in m).map((m) => m.syncIndexes()));

  const app = createApp();
  const server = http.createServer(app);
  const sockets = await initSockets(server);
  server.listen(env.PORT, () => logger.info(`API + realtime listening on :${env.PORT}`));

  const shutdown = async (sig: string) => {
    logger.info({ sig }, 'shutting down');
    await sockets.close().catch(() => {});
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandledRejection'));
main().catch((err) => { logger.fatal({ err }, 'failed to start'); process.exit(1); });
