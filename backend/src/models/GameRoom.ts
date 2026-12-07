import { Schema, model, Types } from 'mongoose';

export type GameMode = 'TURN_BASED' | 'COMPETITIVE';
export type RoomStatus = 'WAITING' | 'ACTIVE' | 'COMPLETED';

export interface IGameRoom {
  _id: Types.ObjectId;
  roomCode: string;
  hostId: Types.ObjectId;
  guestId: Types.ObjectId | null;
  gameMode: GameMode;
  status: RoomStatus;
  settings: { wordLength: number; difficulty: 'easy' | 'medium' | 'hard' };
  rematchVotes: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

const roomSchema = new Schema<IGameRoom>({
  roomCode: { type: String, required: true, match: /^[A-HJ-NP-Z2-9]{6}$/ },
  hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  guestId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  gameMode: { type: String, enum: ['TURN_BASED', 'COMPETITIVE'], required: true, default: 'TURN_BASED' },
  status: { type: String, enum: ['WAITING', 'ACTIVE', 'COMPLETED'], required: true, default: 'WAITING' },
  settings: {
    wordLength: { type: Number, min: 3, max: 6, default: 4 },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  },
  rematchVotes: { type: [Schema.Types.ObjectId], default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});
roomSchema.index({ roomCode: 1 }, { unique: true });
roomSchema.index({ hostId: 1, status: 1 });
roomSchema.index({ guestId: 1, status: 1 });
// TTL: only rooms nobody joined are deleted by MongoDB. Joined rooms keep history/stats and are
// closed (status COMPLETED) by the sweeper instead.
roomSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { status: 'WAITING' } });
roomSchema.index({ status: 1, expiresAt: 1 });

export const GameRoom = model<IGameRoom>('GameRoom', roomSchema);
