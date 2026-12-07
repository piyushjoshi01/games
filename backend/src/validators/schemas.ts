import { z } from 'zod';
import { ROOM_CODE_RE } from '../utils/roomCode';
import { GAME_TYPES } from '../games';
import { ROOM_GAME_TYPES } from '../games/room-games';

export const AVATARS = ['heart', 'star', 'moon', 'sun', 'flower', 'cat', 'dog', 'coffee', 'rocket', 'cloud'] as const;
const displayName = z.string().trim().min(1).max(24);
const avatar = z.enum(AVATARS).default('heart');
export const roomCode = z.string().trim().toUpperCase().regex(ROOM_CODE_RE, 'Invalid room code');
export const gameMode = z.enum(['TURN_BASED', 'COMPETITIVE']);
const difficulty = z.enum(['easy', 'medium', 'hard']);
const wordLength = z.number().int().min(3).max(6);

export const guestSchema = z.object({ displayName, avatar }).strict();
export const registerSchema = z.object({ email: z.email().max(254), password: z.string().min(8).max(128), displayName, avatar }).strict();
export const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) }).strict();

export const createRoomSchema = z.object({
  gameType: z.enum(ROOM_GAME_TYPES).default('WORD_LADDER'),
  gameMode: gameMode.default('TURN_BASED'), wordLength: wordLength.default(4), difficulty: difficulty.default('medium'),
}).strict();
export const checkRoomSchema = z.object({ roomCode, gameType: z.enum(ROOM_GAME_TYPES) }).strict();
export const codeParams = z.object({ code: roomCode });
export const joinRoomSchema = z.object({ roomCode }).strict();

export const startGameSchema = z.object({
  roomCode, gameMode: gameMode.optional(), wordLength: wordLength.optional(), difficulty: difficulty.optional(),
  challengeId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict();
export const submitWordSchema = z.object({ roomCode, word: z.string().trim().min(1).max(12) }).strict();
export const loveNoteSchema = z.object({ roomCode, message: z.string().min(1).max(500) }).strict();
export const roomOnlySchema = z.object({ roomCode }).strict();
export const typingSchema = z.object({ roomCode, typing: z.boolean() }).strict();
export const challengeSchema = z.object({
  startWord: z.string().trim().toLowerCase().regex(/^[a-z]{3,6}$/), targetWord: z.string().trim().toLowerCase().regex(/^[a-z]{3,6}$/),
  theme: z.string().max(60).optional(),
}).strict();
export const createRoomSocketSchema = createRoomSchema;

// `options` / `action` are validated again by the selected game's own strict schema.
export const startMatchSchema = z.object({ roomCode, gameType: z.enum(GAME_TYPES), options: z.record(z.string(), z.unknown()).optional() }).strict();
export const matchActionSchema = z.object({ roomCode, matchId: z.string().regex(/^[a-f\d]{24}$/i), action: z.record(z.string(), z.unknown()) }).strict();
export const readySchema = z.object({ roomCode, ready: z.boolean() }).strict();
