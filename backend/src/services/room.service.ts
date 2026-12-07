import { Types } from 'mongoose';
import { env } from '../config/env';
import { GameRoom, IGameRoom, Game, GameMode } from '../models';
import { abandonMatches } from './match.service';
import { ROOM_GAME_TITLES, RoomGameType } from '../games/room-games';
import { AppError, conflict, forbidden, notFound } from '../utils/errors';
import { generateRoomCode } from '../utils/roomCode';

const minutes = (m: number) => m * 60 * 1000;
const hours = (h: number) => h * 60 * 60 * 1000;

export const isMember = (room: Pick<IGameRoom, 'hostId' | 'guestId'>, userId: string) =>
  String(room.hostId) === userId || (room.guestId !== null && String(room.guestId) === userId);

export async function createRoom(userId: string, opts: { gameType: string; gameMode: GameMode; wordLength: number; difficulty: 'easy' | 'medium' | 'hard' }) {
  const open = await GameRoom.countDocuments({ hostId: userId, status: 'WAITING' });
  if (open >= 5) throw new AppError(429, 'TOO_MANY_ROOMS', 'You already have several rooms waiting for a partner.');
  for (let i = 0; i < 8; i++) {
    try {
      return await GameRoom.create({
        roomCode: generateRoomCode(),
        hostId: userId,
        gameType: opts.gameType,
        gameMode: opts.gameMode,
        settings: { wordLength: opts.wordLength, difficulty: opts.difficulty },
        expiresAt: new Date(Date.now() + minutes(env.WAITING_ROOM_TTL_MINUTES)),
      });
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e; // duplicate roomCode → retry
    }
  }
  throw new AppError(500, 'ROOM_CODE_FAILED', 'Could not allocate a room code.');
}

export async function findByCode(code: string) {
  const room = await GameRoom.findOne({ roomCode: code }).lean();
  if (!room) throw notFound('Room not found');
  return room;
}

/** A room plays only the game it was created for. */
export function assertRoomGame(room: Pick<IGameRoom, 'gameType'>, gameType: string) {
  if ((room.gameType ?? 'WORD_LADDER') !== gameType) throw conflict('WRONG_GAME', 'This room was created for a different game.');
}

/**
 * Pre-join check for a typed code: does it belong to the game the player picked, and can they enter?
 * Read-only, so a mismatch never takes the guest seat.
 */
export async function checkJoinable(code: string, userId: string, gameType: RoomGameType) {
  const room = await GameRoom.findOne({ roomCode: code }).lean();
  if (!room || room.status === 'COMPLETED') throw notFound('No open room has that code.');
  const actual = (room.gameType ?? 'WORD_LADDER') as RoomGameType;
  if (actual !== gameType) {
    throw conflict('WRONG_GAME', `That code is for a ${ROOM_GAME_TITLES[actual]} room, so it can’t be used for ${ROOM_GAME_TITLES[gameType]} — use “Change game” to join it.`);
  }
  if (!isMember(room, userId) && room.guestId) throw conflict('ROOM_FULL', 'This room already has two players.');
}

/** Room lookup that only succeeds for the two players. Non-members get a 404 so codes can't be probed. */
export async function getRoomForMember(code: string, userId: string) {
  const room = await GameRoom.findOne({ roomCode: code }).lean();
  if (!room || !isMember(room, userId)) throw notFound('Room not found');
  return room;
}

/** Idempotent: members re-joining just get the room back; a stranger can only take the single free guest seat. */
export async function joinRoom(code: string, userId: string): Promise<{ room: IGameRoom & { _id: Types.ObjectId }; newlyJoined: boolean }> {
  const existing = await GameRoom.findOne({ roomCode: code }).lean();
  if (!existing || existing.status === 'COMPLETED' && !isMember(existing, userId)) throw notFound('Room not found');
  if (isMember(existing, userId)) {
    if (existing.status === 'COMPLETED') throw conflict('ROOM_CLOSED', 'This room has expired.');
    return { room: existing, newlyJoined: false };
  }
  // atomic seat claim – two strangers racing for the seat: exactly one wins
  const room = await GameRoom.findOneAndUpdate(
    { _id: existing._id, guestId: null, status: 'WAITING' },
    { $set: { guestId: userId, status: 'ACTIVE', updatedAt: new Date(), expiresAt: new Date(Date.now() + hours(env.ACTIVE_ROOM_TTL_HOURS)) } },
    { returnDocument: 'after' },
  ).lean();
  if (!room) throw conflict('ROOM_FULL', 'This room already has two players.');
  return { room, newlyJoined: true };
}

export async function touchRoom(roomId: Types.ObjectId | string) {
  await GameRoom.updateOne({ _id: roomId, status: 'ACTIVE' }, { $set: { updatedAt: new Date(), expiresAt: new Date(Date.now() + hours(env.ACTIVE_ROOM_TTL_HOURS)) } });
}

export async function listMyRooms(userId: string) {
  return GameRoom.find({ status: { $ne: 'COMPLETED' }, $or: [{ hostId: userId }, { guestId: userId }] })
    .sort({ updatedAt: -1 }).limit(10).lean();
}

/** Guest leaving frees the seat; host leaving closes the room. Any active game is abandoned. */
export async function leaveRoom(code: string, userId: string) {
  const room = await getRoomForMember(code, userId);
  await Game.updateMany({ roomId: room._id, status: 'ACTIVE' }, { $set: { status: 'ABANDONED', completedAt: new Date() } });
  await abandonMatches(room._id);
  if (String(room.hostId) === userId) {
    await GameRoom.updateOne({ _id: room._id }, { $set: { status: 'COMPLETED', rematchVotes: [], ready: [], updatedAt: new Date() } });
  } else {
    await GameRoom.updateOne(
      { _id: room._id },
      { $set: { guestId: null, status: 'WAITING', rematchVotes: [], ready: [], updatedAt: new Date(), expiresAt: new Date(Date.now() + minutes(env.WAITING_ROOM_TTL_MINUTES)) } },
    );
  }
  return room;
}

export async function addRematchVote(roomId: Types.ObjectId, userId: string) {
  const room = await GameRoom.findOneAndUpdate({ _id: roomId }, { $addToSet: { rematchVotes: userId } }, { returnDocument: 'after' }).lean();
  return room!;
}

export async function updateSettings(roomId: Types.ObjectId, userId: string, s: { gameMode?: GameMode; wordLength?: number; difficulty?: 'easy' | 'medium' | 'hard' }) {
  const set: Record<string, unknown> = {};
  if (s.gameMode) set.gameMode = s.gameMode;
  if (s.wordLength) set['settings.wordLength'] = s.wordLength;
  if (s.difficulty) set['settings.difficulty'] = s.difficulty;
  if (!Object.keys(set).length) return;
  const r = await GameRoom.updateOne({ _id: roomId, $or: [{ hostId: userId }, { guestId: userId }] }, { $set: set });
  if (!r.matchedCount) throw forbidden();
}

/** Lobby ready check. Courtesy state shared by both players; cleared whenever a match starts. */
export async function setReady(roomId: Types.ObjectId, userId: string, ready: boolean) {
  await GameRoom.updateOne({ _id: roomId }, ready ? { $addToSet: { ready: userId } } : { $pull: { ready: new Types.ObjectId(userId) } });
}
