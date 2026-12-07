import { randomInt } from 'crypto';
import { dictionary } from './dictionary.service';
import { verifyLadder } from './wordValidation.service';
import { badRequest } from '../utils/errors';

export type Difficulty = 'easy' | 'medium' | 'hard';
const RANGES: Record<Difficulty, [number, number]> = { easy: [3, 4], medium: [4, 6], hard: [6, 10] };

export interface Puzzle { startWord: string; targetWord: string; optimalMoves: number; solution: string[] }

const pick = <T>(arr: T[]): T => arr[randomInt(arr.length)];

/**
 * Generates a puzzle by BFS over the dictionary word graph. A puzzle is only returned after its
 * solution path has been independently re-verified, so every puzzle is guaranteed solvable.
 */
export function generatePuzzle(length: number, difficulty: Difficulty): Puzzle {
  const commons = dictionary.commonWords(length);
  if (commons.length < 20) throw badRequest('UNSUPPORTED_LENGTH', `Word length ${length} is not supported.`);
  const [minD, maxD] = RANGES[difficulty];
  let best: Puzzle | null = null;

  for (let attempt = 0; attempt < 400; attempt++) {
    const start = pick(commons);
    // Prefer ladders made only of familiar words; fall back to the full dictionary later on.
    const common = attempt < 250;
    const { dist, parent } = dictionary.distancesFrom(start, maxD, common ? (w) => dictionary.isCommon(w) : undefined);
    const candidates: string[] = [];
    for (const w of commons) {
      const d = dist.get(w);
      if (d !== undefined && d >= minD && d <= maxD) candidates.push(w);
    }
    if (!candidates.length) continue;
    const target = pick(candidates);
    const solution = [target];
    while (solution[0] !== start) solution.unshift(parent.get(solution[0])!);
    if (!verifyLadder(solution)) continue; // defensive: should never happen
    const optimal = dictionary.shortestPath(start, target);
    if (!optimal) continue;
    const puzzle = { startWord: start, targetWord: target, optimalMoves: optimal.length - 1, solution };
    if (puzzle.optimalMoves >= Math.max(2, minD - 1)) return puzzle;
    best = best ?? puzzle;
  }
  if (best) return best;
  throw badRequest('PUZZLE_GENERATION_FAILED', 'Could not generate a puzzle; try different settings.');
}

/** Validates a user-authored challenge and proves it is solvable. */
export function verifyCustomChallenge(startRaw: string, targetRaw: string): Puzzle {
  const startWord = startRaw.trim().toLowerCase();
  const targetWord = targetRaw.trim().toLowerCase();
  if (startWord === targetWord) throw badRequest('SAME_WORD', 'Start and target must differ.');
  if (startWord.length !== targetWord.length) throw badRequest('LENGTH_MISMATCH', 'Words must have the same length.');
  if (!dictionary.has(startWord)) throw badRequest('NOT_IN_DICTIONARY', `"${startWord}" isn't in our dictionary.`);
  if (!dictionary.has(targetWord)) throw badRequest('NOT_IN_DICTIONARY', `"${targetWord}" isn't in our dictionary.`);
  const solution = dictionary.shortestPath(startWord, targetWord);
  if (!solution || !verifyLadder(solution)) throw badRequest('UNSOLVABLE', 'No word ladder connects those two words.');
  return { startWord, targetWord, optimalMoves: solution.length - 1, solution };
}
