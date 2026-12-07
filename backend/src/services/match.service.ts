import { Types } from 'mongoose';
import { withTx } from '../config/db';
import { Game, GameRoom, IGameRoom, IMatchSession, MatchSession } from '../models';
import { GAMES, GameType } from '../games';
import { assertRoomGame } from './room.service';
import { AppError, badRequest, conflict, notFound } from '../utils/errors';

type RoomLean = IGameRoom & { _id: Types.ObjectId };
export type MatchLean = IMatchSession & { _id: Types.ObjectId };

const parse = <T>(schema: { safeParse(v: unknown): { success: boolean; data?: unknown } }, value: unknown): T => {
  const r = schema.safeParse(value ?? {});
  if (!r.success) throw badRequest('VALIDATION_ERROR', 'Invalid game input.');
  return r.data as T;
};

export async function startMatch(room: RoomLean, gameType: GameType, rawOptions: unknown): Promise<MatchLean> {
  if (!room.guestId || room.status !== 'ACTIVE') throw conflict('WAITING_FOR_PARTNER', 'Wait for your partner to join first.');
  assertRoomGame(room, gameType);
  const game = GAMES[gameType];
  const state = game.module.create([String(room.hostId), String(room.guestId)], parse(game.options, rawOptions));
  try {
    return await withTx(async (session) => {
      // Writing the room first makes concurrent starts (of any game) conflict and retry, so only one wins.
      await GameRoom.updateOne({ _id: room._id }, { $set: { rematchVotes: [], updatedAt: new Date() } }, { session });
      if (await Game.exists({ roomId: room._id, status: 'ACTIVE' }).session(session ?? null)) throw conflict('GAME_ALREADY_ACTIVE', 'A game is already in progress.');
      const [match] = await MatchSession.create([{ roomId: room._id, gameType, state, startedAt: new Date() }], { session });
      return match.toObject() as MatchLean;
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw conflict('GAME_ALREADY_ACTIVE', 'A game is already in progress.');
    throw e;
  }
}

/** Apply one action with optimistic concurrency: a lost race re-reads and re-validates. */
export async function applyAction(room: RoomLean, userId: string, matchId: string, rawAction: unknown) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const match = await MatchSession.findOne({ _id: matchId, roomId: room._id }).lean<MatchLean>();
    if (!match) throw notFound('Game not found');
    if (match.status !== 'ACTIVE') throw conflict('GAME_NOT_ACTIVE', 'This game has ended.');
    const game = GAMES[match.gameType as GameType];
    const { state, completed } = game.module.apply(match.state, userId, parse(game.action, rawAction));
    const now = new Date();
    const updated = await MatchSession.findOneAndUpdate(
      { _id: match._id, status: 'ACTIVE', version: match.version },
      { $set: { state, lastActivityAt: now, ...(completed ? { status: 'COMPLETED', completedAt: now } : {}) }, $inc: { version: 1 } },
      { returnDocument: 'after' },
    ).lean<MatchLean>();
    if (updated) return updated;
  }
  throw new AppError(409, 'MOVE_CONFLICT', 'The game changed while you were playing – try again.');
}

export const getLatestMatch = (roomId: Types.ObjectId) => MatchSession.findOne({ roomId }).sort({ startedAt: -1 }).lean<MatchLean>();

export const abandonMatches = (roomId: Types.ObjectId) =>
  MatchSession.updateMany({ roomId, status: 'ACTIVE' }, { $set: { status: 'ABANDONED', completedAt: new Date() } });

/** Matches won per player in this room, per game (a tie counts for nobody). */
export async function roomRecord(roomId: Types.ObjectId) {
  const done = await MatchSession.find({ roomId, status: 'COMPLETED' }).sort({ startedAt: -1 }).limit(200).lean<MatchLean[]>();
  const wins: Record<string, number> = {};
  for (const m of done) {
    const [first, second] = Object.entries(GAMES[m.gameType as GameType].module.scores(m.state)).sort((a, b) => b[1] - a[1]);
    if (first && (!second || first[1] > second[1])) wins[first[0]] = (wins[first[0]] ?? 0) + 1;
  }
  return { played: done.length, wins };
}

export function matchView(match: MatchLean, viewerId: string) {
  const game = GAMES[match.gameType as GameType];
  return {
    id: String(match._id),
    type: match.gameType,
    status: match.status,
    startedAt: match.startedAt.toISOString(),
    scores: game.module.scores(match.state),
    data: game.module.view(match.state, viewerId, match.status !== 'ACTIVE'),
  };
}
