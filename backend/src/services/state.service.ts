import { Types } from 'mongoose';
import { GameRoom, IGame, User } from '../models';
import { toPublicUser, PublicUser } from './auth.service';
import { getLatestGame } from './game.service';
import { getRoomStats } from './stats.service';
import { listNotes } from './notes.service';
import { listChallenges } from './challenge.service';
import { getLatestMatch, matchView } from './match.service';
import { analyze, publicRecord, roomRecords, userRecords } from './results.service';

type GameLean = IGame & { _id: Types.ObjectId };

export interface LadderView { matched: number; key: string; ownerId: string | null; words: string[] | null; moveCount: number; currentWord: string | null }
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
    const matched = [...p.currentWord].filter((c, i) => c === game.targetWord[i]).length; // progress only, no letters
    return { matched, key: p.key, ownerId, words: visible ? p.usedWords : null, moveCount: p.moveCount, currentWord: visible ? p.currentWord : null };
  });
  return {
    id: String(game._id), mode: game.gameMode, status: game.status, startWord: game.startWord, targetWord: game.targetWord,
    wordLength: game.wordLength, optimalMoves: game.optimalMoves, currentTurn: game.currentTurn ? String(game.currentTurn) : null,
    winnerId: game.winnerId ? String(game.winnerId) : null, solvedBy: game.solvedBy ? String(game.solvedBy) : null,
    startedAt: game.startedAt.toISOString(), completedAt: game.completedAt ? game.completedAt.toISOString() : null, ladders,
  };
}

/** Everything about a room that is the same for both players, read once. */
export async function loadRoomData(roomId: Types.ObjectId | string) {
  const room = await GameRoom.findById(roomId).lean();
  if (!room) throw new Error('room vanished');
  const ids = [room.hostId, room.guestId].filter(Boolean) as Types.ObjectId[];
  const playerIds = ids.map(String);
  const [users, game, match, inRoom, histories, stats, notes, challenges] = await Promise.all([
    User.find({ _id: { $in: ids } }).lean(),
    getLatestGame(room._id),
    getLatestMatch(room._id),
    roomRecords(room._id, playerIds),
    Promise.all(playerIds.map(async (id) => [id, analyze(await userRecords(id), id)] as const)),
    getRoomStats(room._id),
    listNotes(room._id),
    listChallenges(room._id),
  ]);
  return { room, users, game, match, inRoom, analyses: new Map(histories), stats, notes, challenges };
}

export function projectRoomState(data: Awaited<ReturnType<typeof loadRoomData>>, viewerId: string) {
  const { room, users, game, match, inRoom, analyses, stats, notes, challenges } = data;
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const pub = (id: Types.ObjectId | null): PublicUser | null => {
    const u = id ? byId.get(String(id)) : undefined;
    return u ? toPublicUser(u) : null;
  };
  const players = [room.hostId, room.guestId].filter(Boolean).map(String);
  const others = inRoom.filter((r) => r.kind !== 'WORD_LADDER'); // original `record` field: quiz/Uno matches in this room
  const legacyRecord = {
    played: others.length,
    wins: Object.fromEntries(players.map((p) => [p, others.filter((r) => r.winnerId === p).length]).filter(([, n]) => n)),
  };
  const together = inRoom.filter((r) => players.length === 2 && players.every((p) => r.players.includes(p)));
  const ladderIsNewer = !!game && (!match || game.startedAt >= match.startedAt);
  const current = ladderIsNewer ? game : match;
  const finished = current?.status === 'COMPLETED' ? together.find((r) => r.id === String(current._id)) : undefined;
  return {
    you: viewerId,
    room: {
      id: String(room._id), code: room.roomCode, gameType: room.gameType ?? 'WORD_LADDER', mode: room.gameMode, status: room.status,
      settings: room.settings, host: pub(room.hostId)!, guest: pub(room.guestId), rematchVotes: room.rematchVotes.map(String),
      ready: (room.ready ?? []).map(String), expiresAt: room.expiresAt.toISOString(),
    },
    game: ladderIsNewer ? gameView(game!, viewerId) : null,   // latest word ladder, if it is the most recent game here
    match: !ladderIsNewer && match ? matchView(match, viewerId) : null, // latest pluggable game, if it is the most recent
    // Result of the match on screen: identical for both players, rebuilt from the database on every load.
    result: finished ? { ...publicRecord(finished), progress: Object.fromEntries(finished.players.map((p) => [p, analyses.get(p)?.perMatch.get(finished.id) ?? null])) } : null,
    series: {
      played: together.length,
      wins: Object.fromEntries(players.map((p) => [p, together.filter((r) => r.winnerId === p).length])),
      draws: together.filter((r) => r.outcome === 'DRAW').length,
      coop: together.filter((r) => r.outcome === 'COOP').length,
      history: together.slice(-15).reverse().map(publicRecord),
    },
    profiles: Object.fromEntries(players.map((p) => [p, analyses.get(p)!.totals])),
    record: legacyRecord,
    stats: stats.map((s) => ({
      playerId: String(s.playerId), gamesPlayed: s.gamesPlayed, gamesWon: s.gamesWon, bestCompletionTime: s.bestCompletionTime,
      currentStreak: s.currentStreak, longestWinningStreak: s.longestWinningStreak,
    })),
    notes,
    challenges,
    serverTime: new Date().toISOString(),
  };
}

export async function buildRoomState(roomId: Types.ObjectId | string, viewerId: string) {
  return projectRoomState(await loadRoomData(roomId), viewerId);
}
export type RoomState = ReturnType<typeof projectRoomState>;
