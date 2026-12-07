import type { Request, Response } from 'express';
import * as rooms from '../services/room.service';
import * as games from '../services/game.service';
import * as challenges from '../services/challenge.service';
import * as notes from '../services/notes.service';
import { buildRoomState } from '../services/state.service';
import { realtime } from '../sockets/realtime';

export async function create(req: Request, res: Response) {
  const room = await rooms.createRoom(req.userId, req.body);
  res.status(201).json({ roomCode: room.roomCode, state: await buildRoomState(room._id, req.userId) });
}
export async function join(req: Request, res: Response) {
  const { room, newlyJoined } = await rooms.joinRoom(req.body.roomCode, req.userId);
  if (newlyJoined) realtime.playerJoined(room, req.userId);
  res.json({ roomCode: room.roomCode, state: await buildRoomState(room._id, req.userId) });
}
export async function check(req: Request, res: Response) {
  await rooms.checkJoinable(req.body.roomCode, req.userId, req.body.gameType);
  res.json({ ok: true });
}
export async function mine(req: Request, res: Response) {
  const list = await rooms.listMyRooms(req.userId);
  res.json({ rooms: list.map((r) => ({ roomCode: r.roomCode, gameType: r.gameType ?? 'WORD_LADDER', status: r.status, gameMode: r.gameMode, updatedAt: r.updatedAt })) });
}
export async function get(req: Request, res: Response) {
  const room = await rooms.getRoomForMember(String(req.params.code), req.userId);
  res.json({ state: await buildRoomState(room._id, req.userId) });
}
export async function history(req: Request, res: Response) {
  const room = await rooms.getRoomForMember(String(req.params.code), req.userId);
  res.json({ games: await games.listHistory(room._id) });
}
export async function listNotes(req: Request, res: Response) {
  const room = await rooms.getRoomForMember(String(req.params.code), req.userId);
  res.json({ notes: await notes.listNotes(room._id, 100) });
}
export async function listChallenges(req: Request, res: Response) {
  const room = await rooms.getRoomForMember(String(req.params.code), req.userId);
  res.json({ challenges: await challenges.listChallenges(room._id) });
}
export async function createChallenge(req: Request, res: Response) {
  const room = await rooms.getRoomForMember(String(req.params.code), req.userId);
  const challenge = await challenges.createChallenge(room._id, req.userId, req.body);
  realtime.stateChanged(room.roomCode);
  res.status(201).json({ challenge });
}
