import { dictionary, MIN_LEN, MAX_LEN } from './dictionary.service';

export type MoveErrorCode =
  | 'GAME_NOT_ACTIVE'
  | 'NOT_YOUR_TURN'
  | 'INVALID_CHARACTERS'
  | 'WRONG_LENGTH'
  | 'NOT_ONE_LETTER_CHANGE'
  | 'NOT_IN_DICTIONARY'
  | 'ALREADY_USED'
  | 'MOVE_LIMIT_REACHED';

export type ValidationResult = { ok: true; word: string } | { ok: false; code: MoveErrorCode; message: string };

export interface MoveContext {
  gameStatus: string;
  gameMode: 'TURN_BASED' | 'COMPETITIVE';
  currentTurn: string | null;   // playerId whose turn it is (TURN_BASED)
  playerId: string;             // who is submitting
  previousWord: string;         // last word of the ladder this move extends
  usedWords: string[];          // every word already in that ladder (incl. start)
  moveCount: number;
}

export const MAX_MOVES_PER_LADDER = 60;

export function differsByOneLetter(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > 1) return false;
  return diff === 1;
}

export function normalizeWord(raw: string): string { return raw.trim().toLowerCase(); }

/** Authoritative move validation. Pure (no I/O) so it can be unit-tested; every check runs on the server. */
export function validateMove(rawWord: string, ctx: MoveContext): ValidationResult {
  const fail = (code: MoveErrorCode, message: string): ValidationResult => ({ ok: false, code, message });
  const word = normalizeWord(rawWord);

  if (ctx.gameStatus !== 'ACTIVE') return fail('GAME_NOT_ACTIVE', 'This game is not active.');
  if (ctx.gameMode === 'TURN_BASED' && ctx.currentTurn !== ctx.playerId) return fail('NOT_YOUR_TURN', "It's not your turn yet.");
  if (!/^[a-z]+$/.test(word)) return fail('INVALID_CHARACTERS', 'Use letters A–Z only.');
  if (word.length < MIN_LEN || word.length > MAX_LEN || word.length !== ctx.previousWord.length) {
    return fail('WRONG_LENGTH', `Word must be ${ctx.previousWord.length} letters.`);
  }
  if (!differsByOneLetter(word, ctx.previousWord)) return fail('NOT_ONE_LETTER_CHANGE', 'Change exactly one letter.');
  if (ctx.usedWords.includes(word)) return fail('ALREADY_USED', 'That word was already used.');
  if (!dictionary.has(word)) return fail('NOT_IN_DICTIONARY', `"${word}" isn't in our dictionary.`);
  if (ctx.moveCount >= MAX_MOVES_PER_LADDER) return fail('MOVE_LIMIT_REACHED', 'Move limit reached.');
  return { ok: true, word };
}

export function verifyLadder(words: string[]): boolean {
  if (words.length < 2) return false;
  const seen = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    if (!dictionary.has(words[i]) || seen.has(words[i])) return false;
    seen.add(words[i]);
    if (i > 0 && !differsByOneLetter(words[i - 1], words[i])) return false;
  }
  return true;
}
