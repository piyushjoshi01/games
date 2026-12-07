import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

export let supportsTransactions = false;

export async function connectDb(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 15000, maxPoolSize: 20 });
  const admin = mongoose.connection.db!.admin();
  const hello = (await admin.command({ hello: 1 })) as { setName?: string; msg?: string };
  const replicaSet = Boolean(hello.setName) || hello.msg === 'isdbgrid';
  supportsTransactions = env.USE_TRANSACTIONS && replicaSet;
  if (env.USE_TRANSACTIONS && !replicaSet) {
    logger.warn('MongoDB is not a replica set: transactions disabled. Use MongoDB Atlas (or a local replica set) in production.');
  }
  logger.info({ db: mongoose.connection.name, replicaSet: hello.setName ?? null, transactions: supportsTransactions }, 'MongoDB connected');
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
}

/** Run fn in a transaction when supported, otherwise directly. fn must pass `session` to every operation. */
export async function withTx<T>(fn: (session: mongoose.ClientSession | undefined) => Promise<T>): Promise<T> {
  if (!supportsTransactions) return fn(undefined);
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session), {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    }) as T;
  } finally {
    await session.endSession();
  }
}
