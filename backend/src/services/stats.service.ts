import { ClientSession, Types } from 'mongoose';
import { CoupleStatistics } from '../models';

/** Atomic upsert via an update pipeline, so concurrent completions can never lose a streak update. */
export async function recordResult(roomId: Types.ObjectId, playerId: Types.ObjectId, won: boolean, timeMs: number, session?: ClientSession) {
  await CoupleStatistics.updateOne(
    { roomId, playerId },
    [
      {
        $set: {
          gamesPlayed: { $add: [{ $ifNull: ['$gamesPlayed', 0] }, 1] },
          gamesWon: { $add: [{ $ifNull: ['$gamesWon', 0] }, won ? 1 : 0] },
          currentStreak: won ? { $add: [{ $ifNull: ['$currentStreak', 0] }, 1] } : 0,
          bestCompletionTime: won ? { $min: [{ $ifNull: ['$bestCompletionTime', timeMs] }, timeMs] } : { $ifNull: ['$bestCompletionTime', null] },
        },
      },
      { $set: { longestWinningStreak: { $max: [{ $ifNull: ['$longestWinningStreak', 0] }, '$currentStreak'] } } },
    ],
    { upsert: true, session, updatePipeline: true },
  );
}

export async function getRoomStats(roomId: Types.ObjectId) {
  return CoupleStatistics.find({ roomId }).lean();
}
