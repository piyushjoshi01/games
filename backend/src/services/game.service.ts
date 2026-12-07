import { randomInt } from 'crypto';
import { Types } from 'mongoose';
import { withTx } from '../config/db';
import { Game, GameEvent, GameRoom, MatchSession, CustomChallenge, IGame, IGameRoom, GameMode } from '../models';
import { AppError, badRequest, conflict, forbidden } from '../utils/errors';
import { generatePuzzle, verifyCustomChallenge, Difficulty } from './puzzle.service';
import { assertRoomGame } from './room.service';
import { validateMove, MoveErrorCode } from './wordValidation.service';
import { recordResult } from './stats.service';
import { logger } from '../config/logger';

export class MoveRejected extends AppError {
  constructor(public moveCode: MoveErrorCode, message: string) { super(422, moveCode, message); }
}

type RoomLean = IGameRoom & { _id: Types.ObjectId };
type GameLean = IGame & { _id: Types.ObjectId };

const otherPlayer = (room: RoomLean, userId: string): Types.ObjectId =>
  String(room.hostId) === userId ? room.guestId! : room.hostId;

export async function logEvent(roomId: Types.ObjectId, type: string, playerId?: string | null, gameId?: Types.ObjectId | null, data?: Record<string, unknown>) {
  try { await GameEvent.create({ roomId, type, playerId: playerId ?? null, gameId: gameId ?? null, data }); }
  catch (err) { logger.warn({ err, type }, 'failed to persist game event'); }
}

export const getActiveGame = (roomId: Types.ObjectId) => Game.findOne({ roomId, status: 'ACTIVE' }).lean<GameLean>();
export const getLatestGame = (roomId: Types.ObjectId) => Game.findOne({ roomId }).sort({ startedAt: -1 }).lean<GameLean>();

export interface StartOptions { gameMode?: GameMode; wordLength?: number; difficulty?: Difficulty; challengeId?: string }

export async function startGame(room: RoomLean, userId: string, opts: StartOptions = {}): Promise<GameLean> {
  if (!room.guestId || room.status !== 'ACTIVE') throw conflict('WAITING_FOR_PARTNER', 'Wait for your partner to join first.');
  assertRoomGame(room, 'WORD_LADDER');
  const mode = opts.gameMode ?? room.gameMode;
  const wordLength = opts.wordLength ?? room.settings.wordLength;
  const difficulty = opts.difficulty ?? room.settings.difficulty;

  let challenge: { _id: Types.ObjectId } | null = null;
  let puzzle;
  if (opts.challengeId) {
    if (!Types.ObjectId.isValid(opts.challengeId)) throw badRequest('BAD_CHALLENGE', 'Unknown challenge');
    const c = await CustomChallenge.findOne({ _id: opts.challengeId, roomId: room._id, status: 'PENDING' }).lean();
    if (!c) throw badRequest('BAD_CHALLENGE', 'Challenge not found or already played.');
    puzzle = verifyCustomChallenge(c.startWord, c.targetWord); // re-prove solvability server side
    challenge = c;
  } else {
    puzzle = generatePuzzle(wordLength, difficulty);
  }

  const firstTurn = randomInt(2) === 0 ? room.hostId : room.guestId;
  const progress = mode === 'TURN_BASED'
    ? [{ key: 'shared', currentWord: puzzle.startWord, usedWords: [puzzle.startWord], moveCount: 0 }]
    : [room.hostId, room.guestId].map((id) => ({ key: String(id), currentWord: puzzle.startWord, usedWords: [puzzle.startWord], moveCount: 0 }));

  try {
    return await withTx(async (session) => {
      // Room write first: concurrent starts of any game type conflict here and retry.
      await GameRoom.updateOne({ _id: room._id }, { $set: { updatedAt: new Date() } }, { session });
      if (await MatchSession.exists({ roomId: room._id, status: 'ACTIVE' }).session(session ?? null)) {
        throw conflict('GAME_ALREADY_ACTIVE', 'A game is already in progress.');
      }
      const [game] = await Game.create([{
        roomId: room._id, players: [room.hostId, room.guestId!], gameMode: mode, wordLength: puzzle.startWord.length, startWord: puzzle.startWord, targetWord: puzzle.targetWord,
        optimalMoves: puzzle.optimalMoves, challengeId: challenge?._id ?? null, currentTurn: mode === 'TURN_BASED' ? firstTurn : null,
        progress, moves: [], startedAt: new Date(), lastActivityAt: new Date(),
      }], { session });
      await GameRoom.updateOne({ _id: room._id }, {
        $set: { gameMode: mode, 'settings.wordLength': puzzle.startWord.length, 'settings.difficulty': difficulty, rematchVotes: [], ready: [], updatedAt: new Date() },
      }, { session });
      if (challenge) await CustomChallenge.updateOne({ _id: challenge._id }, { $set: { status: 'PLAYED' } }, { session });
      return game.toObject() as GameLean;
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw conflict('GAME_ALREADY_ACTIVE', 'A game is already in progress.');
    throw e;
  }
}

export interface MoveOutcome {
  game: GameLean;
  move: { playerId: string; word: string; moveNumber: number; previousWord: string; ladderKey: string; submittedAt: Date };
  completed: boolean;
}

/**
 * Validates and applies a move. Validation runs on a snapshot, then the write is a single
 * compare-and-set (findOneAndUpdate) guarded by turn, status, the ladder's last word / move count and
 * "word not already used". If anything changed between read and write, the CAS misses, we re-read and
 * re-validate, so duplicate/concurrent submissions can never be applied twice or out of order.
 */
export async function submitMove(room: RoomLean, userId: string, rawWord: string): Promise<MoveOutcome> {
  if (typeof rawWord !== 'string') throw badRequest('INVALID_CHARACTERS', 'Invalid word');
  for (let attempt = 0; attempt < 4; attempt++) {
    const game = await getActiveGame(room._id);
    if (!game) throw new MoveRejected('GAME_NOT_ACTIVE', 'There is no active game.');
    const key = game.gameMode === 'TURN_BASED' ? 'shared' : userId;
    const prog = game.progress.find((p) => p.key === key);
    if (!prog) throw forbidden('You are not part of this game.');

    const verdict = validateMove(rawWord, {
      gameStatus: game.status, gameMode: game.gameMode, currentTurn: game.currentTurn ? String(game.currentTurn) : null,
      playerId: userId, previousWord: prog.currentWord, usedWords: prog.usedWords, moveCount: prog.moveCount,
    });
    if (!verdict.ok) {
      await logEvent(room._id, 'INVALID_MOVE', userId, game._id, { word: String(rawWord).slice(0, 12), code: verdict.code });
      throw new MoveRejected(verdict.code, verdict.message);
    }

    const word = verdict.word;
    const isWin = word === game.targetWord;
    const now = new Date();
    const move = { playerId: new Types.ObjectId(userId), word, moveNumber: prog.moveCount + 1, previousWord: prog.currentWord, isValid: true, submittedAt: now };
    const filter: Record<string, unknown> = {
      _id: game._id,
      status: 'ACTIVE',
      progress: { $elemMatch: { key, currentWord: prog.currentWord, moveCount: prog.moveCount, usedWords: { $ne: word } } },
    };
    if (game.gameMode === 'TURN_BASED') filter.currentTurn = new Types.ObjectId(userId);

    const set: Record<string, unknown> = { 'progress.$.currentWord': word, lastActivityAt: now };
    if (isWin) {
      Object.assign(set, { status: 'COMPLETED', completedAt: now, solvedBy: userId, currentTurn: null, winnerId: game.gameMode === 'COMPETITIVE' ? userId : null });
    } else if (game.gameMode === 'TURN_BASED') {
      set.currentTurn = otherPlayer(room, userId);
    }
    const update = { $set: set, $inc: { 'progress.$.moveCount': 1 }, $push: { moves: move, 'progress.$.usedWords': word } };

    const updated = await withTx(async (session) => {
      const g = await Game.findOneAndUpdate(filter, update, { returnDocument: 'after', session }).lean<GameLean>();
      if (g && isWin) {
        const elapsed = now.getTime() - g.startedAt.getTime();
        const players = [room.hostId, room.guestId!];
        for (const p of players) {
          const won = g.gameMode === 'TURN_BASED' ? true : String(p) === userId;
          await recordResult(room._id, p, won, elapsed, session);
        }
      }
      return g;
    });

    if (updated) {
      return { game: updated, move: { playerId: userId, word, moveNumber: move.moveNumber, previousWord: move.previousWord, ladderKey: key, submittedAt: now }, completed: isWin };
    }
    // CAS missed: somebody else changed the game first. Loop → re-read → re-validate (yields NOT_YOUR_TURN / ALREADY_USED / GAME_NOT_ACTIVE).
  }
  throw conflict('MOVE_CONFLICT', 'The board changed while you were playing – try again.');
}

export async function abandonGame(gameId: Types.ObjectId) {
  return Game.findOneAndUpdate({ _id: gameId, status: 'ACTIVE' }, { $set: { status: 'ABANDONED', completedAt: new Date() } }, { returnDocument: 'after' }).lean<GameLean>();
}

export async function touchGame(roomId: Types.ObjectId) {
  await Game.updateOne({ roomId, status: 'ACTIVE' }, { $set: { lastActivityAt: new Date() } });
}

export async function listHistory(roomId: Types.ObjectId, limit = 20) {
  const games = await Game.find({ roomId, status: { $ne: 'ACTIVE' } }).sort({ startedAt: -1 }).limit(limit).lean();
  return games.map((g) => ({
    id: String(g._id), mode: g.gameMode, status: g.status, startWord: g.startWord, targetWord: g.targetWord, optimalMoves: g.optimalMoves,
    winnerId: g.winnerId ? String(g.winnerId) : null, solvedBy: g.solvedBy ? String(g.solvedBy) : null,
    startedAt: g.startedAt.toISOString(), completedAt: g.completedAt?.toISOString() ?? null,
    moveCount: g.moves.length,
  }));
}
