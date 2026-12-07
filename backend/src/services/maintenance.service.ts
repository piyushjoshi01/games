import { Game, GameRoom } from '../models';
import { abandonMatches } from './match.service';
import { env } from '../config/env';
import { logger } from '../config/logger';

export interface MaintenanceHooks {
  onGameAbandoned: (roomId: string) => void;
  onRoomClosed: (roomId: string) => void;
}

/** Periodic cleanup of abandoned games and expired rooms. Safe with several instances (per-doc CAS). */
export async function sweep(hooks: MaintenanceHooks) {
  const now = new Date();
  const idleBefore = new Date(now.getTime() - env.GAME_IDLE_ABANDON_MINUTES * 60_000);
  const idle = await Game.find({ status: 'ACTIVE', lastActivityAt: { $lt: idleBefore } }).select('_id roomId').lean();
  for (const g of idle) {
    const done = await Game.findOneAndUpdate({ _id: g._id, status: 'ACTIVE', lastActivityAt: { $lt: idleBefore } }, { $set: { status: 'ABANDONED', completedAt: now } });
    if (done) { logger.info({ gameId: String(g._id) }, 'abandoned idle game'); hooks.onGameAbandoned(String(g.roomId)); }
  }
  const expired = await GameRoom.find({ status: 'ACTIVE', expiresAt: { $lt: now } }).select('_id').lean();
  for (const r of expired) {
    const closed = await GameRoom.findOneAndUpdate({ _id: r._id, status: 'ACTIVE', expiresAt: { $lt: now } }, { $set: { status: 'COMPLETED' } });
    if (closed) {
      await Game.updateMany({ roomId: r._id, status: 'ACTIVE' }, { $set: { status: 'ABANDONED', completedAt: now } });
      await abandonMatches(r._id);
      logger.info({ roomId: String(r._id) }, 'closed expired room');
      hooks.onRoomClosed(String(r._id));
    }
  }
}

export function startSweeper(hooks: MaintenanceHooks, everyMs = 60_000) {
  const t = setInterval(() => sweep(hooks).catch((err) => logger.error({ err }, 'sweep failed')), everyMs);
  t.unref();
  return () => clearInterval(t);
}
