import { Schema, model, Types } from 'mongoose';
import type { GameMode } from './GameRoom';

export type GameStatus = 'ACTIVE' | 'COMPLETED' | 'ABANDONED';

export interface IMove {
  playerId: Types.ObjectId;
  word: string;
  moveNumber: number; // 1-based position inside the ladder this move belongs to
  previousWord: string;
  isValid: boolean;
  submittedAt: Date;
}

export interface IProgress {
  key: string; // 'shared' (turn based) or the playerId (competitive)
  currentWord: string;
  usedWords: string[];
  moveCount: number;
}

export interface IGame {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  players?: Types.ObjectId[];
  gameMode: GameMode;
  wordLength: number;
  startWord: string;
  targetWord: string;
  optimalMoves: number;
  challengeId: Types.ObjectId | null;
  currentTurn: Types.ObjectId | null; // only meaningful in TURN_BASED
  winnerId: Types.ObjectId | null;    // COMPETITIVE winner; null in TURN_BASED (both win)
  solvedBy: Types.ObjectId | null;    // player who played the final word
  status: GameStatus;
  progress: IProgress[];
  moves: IMove[];
  startedAt: Date;
  completedAt: Date | null;
  lastActivityAt: Date;
}

const moveSchema = new Schema<IMove>({
  playerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  word: { type: String, required: true },
  moveNumber: { type: Number, required: true },
  previousWord: { type: String, required: true },
  isValid: { type: Boolean, required: true, default: true },
  submittedAt: { type: Date, required: true, default: Date.now },
}, { _id: false });

const progressSchema = new Schema<IProgress>({
  key: { type: String, required: true },
  currentWord: { type: String, required: true },
  usedWords: { type: [String], default: [] },
  moveCount: { type: Number, default: 0 },
}, { _id: false });

const gameSchema = new Schema<IGame>({
  roomId: { type: Schema.Types.ObjectId, ref: 'GameRoom', required: true },
  players: { type: [Schema.Types.ObjectId], default: [] },
  gameMode: { type: String, enum: ['TURN_BASED', 'COMPETITIVE'], required: true },
  wordLength: { type: Number, required: true },
  startWord: { type: String, required: true },
  targetWord: { type: String, required: true },
  optimalMoves: { type: Number, required: true },
  challengeId: { type: Schema.Types.ObjectId, ref: 'CustomChallenge', default: null },
  currentTurn: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  winnerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  solvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['ACTIVE', 'COMPLETED', 'ABANDONED'], required: true, default: 'ACTIVE' },
  progress: { type: [progressSchema], default: [] },
  moves: { type: [moveSchema], default: [] },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
  lastActivityAt: { type: Date, default: Date.now },
});
gameSchema.index({ roomId: 1, startedAt: -1 });
// A room can never have two ACTIVE games (guards against double "start_game").
gameSchema.index({ roomId: 1 }, { unique: true, partialFilterExpression: { status: 'ACTIVE' }, name: 'one_active_game_per_room' });
gameSchema.index({ status: 1, lastActivityAt: 1 });
gameSchema.index({ completedAt: -1 });
gameSchema.index({ players: 1, completedAt: -1 });
gameSchema.index({ 'moves.playerId': 1 });
gameSchema.index({ 'progress.key': 1 });

export const Game = model<IGame>('Game', gameSchema);
