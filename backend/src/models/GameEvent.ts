import { Schema, model, Types } from 'mongoose';

/** Append-only audit log of important game events (invalid attempts, disconnects, rematches...). */
export interface IGameEvent {
  roomId: Types.ObjectId;
  gameId?: Types.ObjectId | null;
  playerId?: Types.ObjectId | null;
  type: string;
  data?: Record<string, unknown>;
  createdAt: Date;
}

const schema = new Schema<IGameEvent>({
  roomId: { type: Schema.Types.ObjectId, required: true },
  gameId: { type: Schema.Types.ObjectId, default: null },
  playerId: { type: Schema.Types.ObjectId, default: null },
  type: { type: String, required: true, maxlength: 40 },
  data: { type: Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now },
});
schema.index({ roomId: 1, createdAt: -1 });
schema.index({ gameId: 1, createdAt: 1 });
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }); // keep 30 days

export const GameEvent = model<IGameEvent>('GameEvent', schema);
