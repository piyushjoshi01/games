import { GAME_TYPES } from './index';

/** Everything a room can be created for: the word ladder plus every pluggable game. */
export const ROOM_GAME_TYPES = ['WORD_LADDER', ...GAME_TYPES] as const;
export type RoomGameType = (typeof ROOM_GAME_TYPES)[number];

export const ROOM_GAME_TITLES: Record<RoomGameType, string> = { WORD_LADDER: 'Word Ladder', KNOW_ME: 'How Well Do You Know Me?', UNO: 'Uno' };
