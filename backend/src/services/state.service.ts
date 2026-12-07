import { Types } from 'mongoose';
import { GameRoom, IGame, IGameRoom, User } from '../models';
import { toPublicUser, PublicUser } from './auth.service';
import { getLatestGame } from './game.service';
import { getRoomStats } from './stats.service';
import { listNotes } from './notes.service';
import { listChallenges } from './challenge.service';
import { getLatestMatch, matchView, roomRecord } from './match.service';

type GameLean = IGame & { _id: Types.ObjectId };

export interface LadderView { key: string; ownerId: string | null; words: string[] | null; moveCount: number; currentWord: string | null }
export interface GameView {
  id: string; mode: string; status: string; startWord: string; targetWord: string; wordLength: number; optimalMoves: number;
  currentTurn: string | null; winnerId: string | null; solvedBy: string | null; startedAt: string; completedAt: string | null;
  ladders: LadderView[];
}

/** Per-viewer projection of a game. In COMPETITIVE play the opponent's words stay hidden until the game ends. */
export function gameView(game: GameLean, viewerId: string): GameView {
  const finished = game.status !== 'ACTIVE';
  const ladders: LadderView[] = game.progress.map((p) => {
    const ownerId = p.key === 'shared' ? null : p.key;
    const visible = finished || ownerId === null || ownerId === viewerId;
    return { key: p.key, ownerId, words: visible ? p.usedWords : null, moveCount: p.moveCount, currentWord: visible ? p.currentWord : null };
  });
  return {
    id: String(game._id), mode: game.gameMode, status: game.status, startWord: game.startWord, targetWord: game.targetWord,
    wordLength: game.wordLength, optimalMoves: game.optimalMoves, currentTurn: game.currentTurn ? String(game.currentTurn) : null,
    winnerId: game.winnerId ? String(game.winnerId) : null, solvedBy: game.solvedBy ? String(game.solvedBy) : null,
    startedAt: game.startedAt.toISOString(), completedAt: game.completedAt ? game.completedAt.toISOString() : null, ladders,
  };
}

export interface RoomState {
  you: string;
  room: {
    id: string; code: string; gameType: string; mode: string; status: string; settings: IGameRoom['settings'];
    host: PublicUser; guest: PublicUser | null; rematchVotes: string[]; expiresAt: string;
  };
  game: GameView | null;               // latest word ladder, if it is the most recent game in the room
  match: ReturnType<typeof matchView> | null; // latest pluggable game, if it is the most recent
  record: Awaited<ReturnType<typeof roomRecord>>; // results of pluggable games in this room
  stats: Array<{ playerId: string; gamesPlayed: number; gamesWon: number; bestCompletionTime: number | null; currentStreak: number; longestWinningStreak: number }>;
  notes: Awaited<ReturnType<typeof listNotes>>;
  challenges: Awaited<ReturnType<typeof listChallenges>>;
  serverTime: string;
}

export async function buildRoomState(roomId: Types.ObjectId | string, viewerId: string): Promise<RoomState> {
  const room = await GameRoom.findById(roomId).lean();
  if (!room) throw new Error('room vanished');
  const ids = [room.hostId, room.guestId].filter(Boolean) as Types.ObjectId[];
  const [users, game, match, record, stats, notes, challenges] = await Promise.all([
    User.find({ _id: { $in: ids } }).lean(),
    getLatestGame(room._id),
    getLatestMatch(room._id),
    roomRecord(room._id),
    getRoomStats(room._id),
    listNotes(room._id),
    listChallenges(room._id),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const pub = (id: Types.ObjectId | null): PublicUser | null => {
    const u = id ? byId.get(String(id)) : undefined;
    return u ? toPublicUser(u) : null;
  };
  const ladderIsNewer = !!game && (!match || game.startedAt >= match.startedAt);
  return {
    you: viewerId,
    room: {
      id: String(room._id), code: room.roomCode, gameType: room.gameType ?? 'WORD_LADDER', mode: room.gameMode, status: room.status, settings: room.settings,
      host: pub(room.hostId)!, guest: pub(room.guestId), rematchVotes: room.rematchVotes.map(String), expiresAt: room.expiresAt.toISOString(),
    },
    game: ladderIsNewer ? gameView(game, viewerId) : null,
    match: !ladderIsNewer && match ? matchView(match, viewerId) : null,
    record,
    stats: stats.map((s) => ({
      playerId: String(s.playerId), gamesPlayed: s.gamesPlayed, gamesWon: s.gamesWon, bestCompletionTime: s.bestCompletionTime,
      currentStreak: s.currentStreak, longestWinningStreak: s.longestWinningStreak,
    })),
    notes,
    challenges,
    serverTime: new Date().toISOString(),
  };
}
