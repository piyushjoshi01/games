import type { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import type { ZodType } from 'zod';
import { Types } from 'mongoose';
import { clientOrigins, env } from '../config/env';
import { logger } from '../config/logger';
import { GameRoom, IGameRoom, User } from '../models';
import { AppError, forbidden, notFound, badRequest } from '../utils/errors';
import { SlidingWindowLimiter } from '../utils/rateLimiter';
import { getUser, verifyToken, toPublicUser } from '../services/auth.service';
import * as rooms from '../services/room.service';
import * as games from '../services/game.service';
import * as matches from '../services/match.service';
import * as notes from '../services/notes.service';
import { buildRoomState, gameView, loadRoomData, projectRoomState } from '../services/state.service';
import type { RoomGameType } from '../games/room-games';
import { startSweeper } from '../services/maintenance.service';
import { realtime } from './realtime';
import * as S from '../validators/schemas';

type RoomLean = IGameRoom & { _id: Types.ObjectId };
const channel = (code: string) => `room:${code}`;

const EVENT_LIMITS: Record<string, [number, number]> = {
  submit_word: [12, 5000], send_love_note: [6, 10000], typing: [30, 5000], create_room: [6, 60000], join_room: [20, 30000],
  start_game: [6, 10000], start_match: [6, 10000], match_action: [20, 5000], request_rematch: [6, 10000], set_ready: [20, 10000], leave_room: [6, 10000],
};

export async function initSockets(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: clientOrigins },
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });

  // ---- authentication: every connection must present a valid JWT for an existing user ----
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string') throw new Error('UNAUTHORIZED');
      const userId = verifyToken(token);
      const user = await getUser(userId);
      socket.data.userId = userId;
      socket.data.user = toPublicUser(user);
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  // ---- helpers ----
  async function usersInRoom(code: string) {
    const sockets = await io.in(channel(code)).fetchSockets();
    return { sockets, online: new Set(sockets.map((s) => s.data.userId as string)) };
  }

  /** Send a payload built per viewer to every socket in the room (and only that room). */
  async function emitPerViewer(code: string, event: string, build: (viewerId: string) => unknown | Promise<unknown>) {
    const { sockets } = await usersInRoom(code);
    const cache = new Map<string, unknown>();
    for (const s of sockets) {
      const uid = s.data.userId as string;
      if (!cache.has(uid)) cache.set(uid, await build(uid));
      s.emit(event, cache.get(uid));
    }
  }

  async function broadcastState(roomId: Types.ObjectId | string, code: string) {
    const { online } = await usersInRoom(code);
    const presence = Object.fromEntries([...online].map((id) => [id, true]));
    const data = await loadRoomData(roomId); // read once per broadcast, then project per player
    await emitPerViewer(code, 'game_state_updated', (uid) => ({ roomCode: code, ...projectRoomState(data, uid), presence }));
  }

  async function requireMember(socket: Socket, code: string): Promise<RoomLean> {
    const room = await GameRoom.findOne({ roomCode: code }).lean<RoomLean>();
    if (!room || !rooms.isMember(room, socket.data.userId)) throw notFound('Room not found');
    if (room.status === 'COMPLETED') throw new AppError(409, 'ROOM_CLOSED', 'This room has been closed.');
    return room;
  }

  const limiter = new SlidingWindowLimiter(60, 10_000);
  const eventLimiters = new Map<string, SlidingWindowLimiter>(Object.entries(EVENT_LIMITS).map(([k, [n, w]]) => [k, new SlidingWindowLimiter(n, w)]));

  function on<T>(socket: Socket, event: string, schema: ZodType<T>, handler: (p: T) => Promise<unknown>) {
    socket.on(event, async (raw: unknown, ack?: unknown) => {
      const cb = typeof ack === 'function' ? (ack as (r: unknown) => void) : () => {};
      try {
        const key = `${socket.data.userId}:${event}`;
        if (!limiter.allow(socket.data.userId) || (eventLimiters.get(event) && !eventLimiters.get(event)!.allow(key))) {
          throw new AppError(429, 'RATE_LIMITED', 'Slow down a little.');
        }
        const parsed = schema.safeParse(raw ?? {});
        if (!parsed.success) throw badRequest('VALIDATION_ERROR', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
        const data = await handler(parsed.data);
        cb({ ok: true, data });
      } catch (e) {
        if (e instanceof games.MoveRejected) {
          const word = (raw as { word?: string })?.word;
          socket.emit('invalid_word', { roomCode: (raw as { roomCode?: string })?.roomCode, word, code: e.moveCode, message: e.message });
        }
        if (e instanceof AppError) cb({ ok: false, error: { code: e.code, message: e.message } });
        else { logger.error({ err: e, event }, 'socket handler failed'); cb({ ok: false, error: { code: 'INTERNAL', message: 'Something went wrong' } }); }
      }
    });
  }

  // ---- connection ----
  io.on('connection', (socket) => {
    const uid: string = socket.data.userId;
    socket.join(`user:${uid}`);
    logger.debug({ uid, id: socket.id }, 'socket connected');

    on(socket, 'create_room', S.createRoomSocketSchema, async (p) => {
      const room = await rooms.createRoom(uid, p);
      await socket.join(channel(room.roomCode));
      const state = await buildRoomState(room._id, uid);
      socket.emit('room_created', { roomCode: room.roomCode, state });
      return { roomCode: room.roomCode, state };
    });

    on(socket, 'join_room', S.joinRoomSchema, async ({ roomCode }) => {
      const { online: before } = await usersInRoom(roomCode);
      const { room, newlyJoined } = await rooms.joinRoom(roomCode, uid);
      await socket.join(channel(roomCode));
      await rooms.touchRoom(room._id); await games.touchGame(room._id);
      if (newlyJoined || !before.has(uid)) {
        socket.to(channel(roomCode)).emit('player_joined', { roomCode, player: socket.data.user, reconnected: !newlyJoined });
        if (!newlyJoined) await games.logEvent(room._id, 'PLAYER_RECONNECTED', uid);
        else await games.logEvent(room._id, 'PLAYER_JOINED', uid);
      }
      await broadcastState(room._id, roomCode);
      return { roomCode, state: { ...(await buildRoomState(room._id, uid)), presence: Object.fromEntries([...(await usersInRoom(roomCode)).online].map((id) => [id, true])) } };
    });

    on(socket, 'start_game', S.startGameSchema, async ({ roomCode, ...opts }) => {
      const room = await requireMember(socket, roomCode);
      const game = await games.startGame(room, uid, opts);
      await games.logEvent(room._id, 'GAME_STARTED', uid, game._id, { mode: game.gameMode, start: game.startWord, target: game.targetWord });
      await emitPerViewer(roomCode, 'game_started', (viewer) => ({ roomCode, game: gameView(game, viewer) }));
      if (game.gameMode === 'TURN_BASED') io.to(channel(roomCode)).emit('turn_changed', { roomCode, gameId: String(game._id), currentTurn: String(game.currentTurn) });
      await broadcastState(room._id, roomCode);
      return { gameId: String(game._id) };
    });

    // ---- pluggable games (shared by every game registered in games/) ----
    on(socket, 'start_match', S.startMatchSchema, async ({ roomCode, gameType, options }) => {
      const room = await requireMember(socket, roomCode);
      const match = await matches.startMatch(room, gameType, options);
      await games.logEvent(room._id, 'MATCH_STARTED', uid, match._id, { gameType });
      await broadcastState(room._id, roomCode);
      return { matchId: String(match._id) };
    });

    on(socket, 'match_action', S.matchActionSchema, async ({ roomCode, matchId, action }) => {
      const room = await requireMember(socket, roomCode);
      const match = await matches.applyAction(room, uid, matchId, action);
      await rooms.touchRoom(room._id);
      if (match.status === 'COMPLETED') await games.logEvent(room._id, 'MATCH_COMPLETED', uid, match._id, { gameType: match.gameType });
      await broadcastState(room._id, roomCode);
      return { completed: match.status === 'COMPLETED' };
    });

    on(socket, 'submit_word', S.submitWordSchema, async ({ roomCode, word }) => {
      const room = await requireMember(socket, roomCode);
      const out = await games.submitMove(room, uid, word);
      const competitive = out.game.gameMode === 'COMPETITIVE';
      await emitPerViewer(roomCode, 'move_submitted', (viewer) => ({
        roomCode, gameId: String(out.game._id), ladderKey: out.move.ladderKey, playerId: uid, moveNumber: out.move.moveNumber,
        word: competitive && viewer !== uid && !out.completed ? null : out.move.word,
        previousWord: competitive && viewer !== uid && !out.completed ? null : out.move.previousWord,
        submittedAt: out.move.submittedAt.toISOString(),
      }));
      if (out.completed) {
        await games.logEvent(room._id, 'GAME_COMPLETED', uid, out.game._id, { mode: out.game.gameMode });
        await emitPerViewer(roomCode, 'game_completed', (viewer) => ({
          roomCode, game: gameView(out.game, viewer), winnerId: out.game.winnerId ? String(out.game.winnerId) : null, solvedBy: uid,
        }));
      } else if (out.game.gameMode === 'TURN_BASED') {
        io.to(channel(roomCode)).emit('turn_changed', { roomCode, gameId: String(out.game._id), currentTurn: String(out.game.currentTurn) });
      }
      await broadcastState(room._id, roomCode);
      return { moveNumber: out.move.moveNumber, completed: out.completed };
    });

    on(socket, 'send_love_note', S.loveNoteSchema, async ({ roomCode, message }) => {
      const room = await requireMember(socket, roomCode);
      if (!room.guestId) throw forbidden('Your partner has not joined yet.');
      const note = await notes.addNote(room._id, uid, message);
      io.to(channel(roomCode)).emit('love_note_received', { roomCode, note });
      return { note };
    });

    on(socket, 'set_ready', S.readySchema, async ({ roomCode, ready }) => {
      const room = await requireMember(socket, roomCode);
      await rooms.setReady(room._id, uid, ready);
      await broadcastState(room._id, roomCode);
      return {};
    });

    // Works for every game: when both players have asked, a new match of the same kind starts.
    on(socket, 'request_rematch', S.roomOnlySchema, async ({ roomCode }) => {
      const room = await requireMember(socket, roomCode);
      const gameType = (room.gameType ?? 'WORD_LADDER') as RoomGameType;
      const last = gameType === 'WORD_LADDER' ? await games.getLatestGame(room._id) : await matches.getLatestMatch(room._id);
      if (!last) throw new AppError(409, 'NO_PREVIOUS_GAME', 'Play a game first.');
      if (last.status === 'ACTIVE') throw new AppError(409, 'GAME_ALREADY_ACTIVE', 'A game is already in progress.');
      const updated = await rooms.addRematchVote(room._id, uid);
      const votes = new Set(updated.rematchVotes.map(String));
      await games.logEvent(room._id, 'REMATCH_REQUESTED', uid, last._id);
      if (updated.guestId && votes.has(String(updated.hostId)) && votes.has(String(updated.guestId))) {
        try {
          if (gameType === 'WORD_LADDER') {
            const game = await games.startGame(updated as RoomLean, uid, { gameMode: updated.gameMode });
            await emitPerViewer(roomCode, 'game_started', (viewer) => ({ roomCode, game: gameView(game, viewer), rematch: true }));
            if (game.gameMode === 'TURN_BASED') io.to(channel(roomCode)).emit('turn_changed', { roomCode, gameId: String(game._id), currentTurn: String(game.currentTurn) });
          } else {
            const options = gameType === 'KNOW_ME' ? { pack: ((last as matches.MatchLean).state as { pack: string }).pack } : {};
            await matches.startMatch(updated as RoomLean, gameType, options);
          }
        } catch (e) {
          if (!(e instanceof AppError && e.code === 'GAME_ALREADY_ACTIVE')) throw e; // the other player's request already started it
        }
      }
      await broadcastState(room._id, roomCode);
      return { votes: [...votes] };
    });

    on(socket, 'leave_room', S.roomOnlySchema, async ({ roomCode }) => {
      const room = await rooms.leaveRoom(roomCode, uid);
      await socket.leave(channel(roomCode));
      await games.logEvent(room._id, 'PLAYER_LEFT', uid);
      io.to(channel(roomCode)).emit('player_disconnected', { roomCode, playerId: uid, reason: 'left' });
      // the leaver's other sockets in the room must leave too
      for (const s of (await usersInRoom(roomCode)).sockets) if (s.data.userId === uid) s.leave(channel(roomCode));
      await broadcastState(room._id, roomCode);
      return {};
    });

    on(socket, 'typing', S.typingSchema, async ({ roomCode, typing }) => {
      if (!socket.rooms.has(channel(roomCode))) throw forbidden();
      socket.to(channel(roomCode)).emit('opponent_typing', { roomCode, playerId: uid, typing });
      return {};
    });

    socket.on('disconnecting', () => {
      const codes = [...socket.rooms].filter((r) => r.startsWith('room:')).map((r) => r.slice(5));
      setImmediate(async () => {
        for (const code of codes) {
          try {
            const { online } = await usersInRoom(code);
            if (online.has(uid)) continue; // still connected from another tab/device
            io.to(channel(code)).emit('player_disconnected', { roomCode: code, playerId: uid, reason: 'disconnected' });
            const room = await GameRoom.findOne({ roomCode: code }).select('_id status').lean();
            if (room && room.status !== 'COMPLETED') {
              await games.logEvent(room._id, 'PLAYER_DISCONNECTED', uid);
              await broadcastState(room._id, code);
            }
          } catch (err) { logger.warn({ err }, 'disconnect handling failed'); }
        }
      });
    });
  });

  // ---- hooks for REST + sweeper ----
  realtime.playerJoined = (room, userId) => {
    void (async () => {
      const u = await User.findById(userId).lean();
      if (u) io.to(channel(room.roomCode)).emit('player_joined', { roomCode: room.roomCode, player: toPublicUser(u), reconnected: false });
      await broadcastState(room._id, room.roomCode);
    })().catch((err) => logger.warn({ err }, 'playerJoined push failed'));
  };
  realtime.stateChanged = (code) => {
    void (async () => {
      const room = await GameRoom.findOne({ roomCode: code }).select('_id').lean();
      if (room) await broadcastState(room._id, code);
    })().catch((err) => logger.warn({ err }, 'stateChanged push failed'));
  };
  const pushByRoomId = (roomId: string) => {
    void (async () => {
      const room = await GameRoom.findById(roomId).select('_id roomCode').lean();
      if (room) await broadcastState(room._id, room.roomCode);
    })().catch((err) => logger.warn({ err }, 'sweeper push failed'));
  };
  const stopSweeper = startSweeper({ onGameAbandoned: pushByRoomId, onRoomClosed: pushByRoomId });

  return { io, close: async () => { stopSweeper(); await io.close(); } };
}
