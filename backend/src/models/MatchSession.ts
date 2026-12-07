import { Schema, model, Types } from 'mongoose';

/** One play-through of any pluggable game. Game-specific data lives in `state`; `version` guards writes. */
export interface IMatchSession {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  gameType: string;
  status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED';
  state: unknown;
  version: number;
  startedAt: Date;
  completedAt: Date | null;
  lastActivityAt: Date;
}

const schema = new Schema<IMatchSession>({
  roomId: { type: Schema.Types.ObjectId, ref: 'GameRoom', required: true },
  gameType: { type: String, required: true, maxlength: 30 },
  status: { type: String, enum: ['ACTIVE', 'COMPLETED', 'ABANDONED'], required: true, default: 'ACTIVE' },
  state: { type: Schema.Types.Mixed, required: true },
  version: { type: Number, required: true, default: 0 },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
  lastActivityAt: { type: Date, default: Date.now },
}, { minimize: false });
schema.index({ roomId: 1, startedAt: -1 });
schema.index({ roomId: 1 }, { unique: true, partialFilterExpression: { status: 'ACTIVE' }, name: 'one_active_match_per_room' });

schema.index({ 'state.players': 1, completedAt: -1 });

export const MatchSession = model<IMatchSession>('MatchSession', schema);
