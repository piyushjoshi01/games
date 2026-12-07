import { randomInt } from 'crypto';
import { z } from 'zod';
import type { GameModule } from '../types';
import { PACKS, Pack, Question } from './questions';
import { AppError, forbidden } from '../../utils/errors';

export const ROUNDS = 6; // even, so each player is the subject equally often

export interface Round { question: Question; subjectId: string; answer: number | null; guess: number | null }
export interface KnowMeState { pack: Pack; players: [string, string]; current: number; rounds: Round[] }

export const knowMeOptions = z.object({ pack: z.enum(['couple', 'friends']).default('couple') }).strict();
export const knowMeAction = z.object({ round: z.number().int().min(0).max(ROUNDS - 1), choice: z.number().int().min(0).max(3) }).strict();

function sample<T>(items: T[], n: number): T[] {
  const pool = [...items];
  return Array.from({ length: n }, () => pool.splice(randomInt(pool.length), 1)[0]);
}

export const knowMe: GameModule<KnowMeState, z.infer<typeof knowMeOptions>, z.infer<typeof knowMeAction>> = {
  type: 'KNOW_ME',

  create(players, { pack }) {
    const first = randomInt(2);
    return {
      pack, players, current: 0,
      rounds: sample(PACKS[pack], ROUNDS).map((question, i) => ({ question, subjectId: players[(first + i) % 2], answer: null, guess: null })),
    };
  },

  apply(state, playerId, { round, choice }) {
    if (!state.players.includes(playerId)) throw forbidden('You are not part of this game.');
    if (round !== state.current) throw new AppError(409, 'STALE_ROUND', 'That question has already finished.');
    const r = state.rounds[state.current];
    const field = r.subjectId === playerId ? 'answer' : 'guess';
    if (r[field] !== null) throw new AppError(409, 'ALREADY_ANSWERED', 'You already locked in your choice.');
    const updated: Round = { ...r, [field]: choice };
    const rounds = state.rounds.map((x, i) => (i === state.current ? updated : x));
    const roundDone = updated.answer !== null && updated.guess !== null;
    const current = roundDone ? state.current + 1 : state.current;
    return { state: { ...state, rounds, current }, completed: current >= rounds.length };
  },

  view(state, viewerId, finished) {
    const revealed = state.rounds.slice(0, state.current).map((r) => ({
      selfPrompt: r.question.self, aboutPrompt: r.question.about, options: r.question.options, subjectId: r.subjectId, answer: r.answer, guess: r.guess, correct: r.answer === r.guess,
    }));
    const r = finished ? undefined : state.rounds[state.current];
    const mine = r?.subjectId === viewerId;
    return {
      pack: state.pack,
      totalRounds: state.rounds.length,
      roundIndex: state.current,
      revealed,
      // Future questions are never sent, and the partner's pick stays server-side until both have chosen.
      round: r ? {
        subjectId: r.subjectId,
        selfPrompt: r.question.self,
        aboutPrompt: r.question.about,
        options: r.question.options,
        myChoice: mine ? r.answer : r.guess,
        partnerHasChosen: (mine ? r.guess : r.answer) !== null,
      } : null,
    };
  },

  scores(state) {
    const out: Record<string, number> = Object.fromEntries(state.players.map((p) => [p, 0]));
    for (const r of state.rounds.slice(0, state.current)) {
      if (r.answer === r.guess) out[state.players.find((p) => p !== r.subjectId)!] += 1;
    }
    return out;
  },
};
