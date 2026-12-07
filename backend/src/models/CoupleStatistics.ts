import { Schema, model, Types } from 'mongoose';

export interface ICoupleStatistics {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  playerId: Types.ObjectId;
  gamesPlayed: number;
  gamesWon: number;
  bestCompletionTime: number | null; // ms
  currentStreak: number;
  longestWinningStreak: number;
}

const schema = new Schema<ICoupleStatistics>({
  roomId: { type: Schema.Types.ObjectId, ref: 'GameRoom', required: true },
  playerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  gamesPlayed: { type: Number, default: 0, min: 0 },
  gamesWon: { type: Number, default: 0, min: 0 },
  bestCompletionTime: { type: Number, default: null },
  currentStreak: { type: Number, default: 0, min: 0 },
  longestWinningStreak: { type: Number, default: 0, min: 0 },
});
schema.index({ roomId: 1, playerId: 1 }, { unique: true });
schema.index({ playerId: 1 });

export const CoupleStatistics = model<ICoupleStatistics>('CoupleStatistics', schema);
