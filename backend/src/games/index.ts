import type { ZodType } from 'zod';
import type { GameModule } from './types';
import { knowMe, knowMeAction, knowMeOptions } from './know-me/engine';

interface Registration { module: GameModule<any, any, any>; options: ZodType; action: ZodType }

/** To add a game: write a GameModule + zod schemas, register it here, and add its screen on the frontend. */
export const GAME_TYPES = ['KNOW_ME'] as const;
export type GameType = (typeof GAME_TYPES)[number];

export const GAMES: Record<GameType, Registration> = {
  KNOW_ME: { module: knowMe, options: knowMeOptions, action: knowMeAction },
};
