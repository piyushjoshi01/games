/**
 * Authoritative match results, streaks, personal bests and achievements.
 * Everything is derived on demand from the persisted Game / MatchSession documents (no counters kept in
 * memory or in the client), so both players always see the same numbers and a refresh changes nothing.
 */
import { Types } from 'mongoose';
import { Game, IGame, IMatchSession, MatchSession } from '../models';
import type { KnowMeState } from '../games/know-me/engine';
import { cardPoints, UnoState } from '../games/uno/engine';

export type GameKind = 'WORD_LADDER' | 'KNOW_ME' | 'UNO';
export interface Stat { label: string; value: string }
export interface PlayerLine { id: string; score: number; stats: Stat[] }
interface Best { key: string; label: string; value: number; lower: boolean }

export interface MatchRecord {
  id: string;
  roomId: string;
  kind: GameKind;
  variant: string;                         // short description: "Race · 4 letters"
  outcome: 'WIN' | 'DRAW' | 'COOP';
  winnerId: string | null;
  players: string[];
  scoreLabel: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  lines: PlayerLine[];
  bests: Record<string, Best | undefined>;  // candidate personal best per player
  feats: Record<string, string[]>;          // skill achievements earned in this match
}

type GameDoc = IGame & { _id: Types.ObjectId; players?: Types.ObjectId[] };
type MatchDoc = IMatchSession & { _id: Types.ObjectId };

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const base = (d: { _id: Types.ObjectId; roomId: Types.ObjectId; startedAt: Date; completedAt: Date | null }) => {
  const end = d.completedAt ?? d.startedAt;
  return { id: String(d._id), roomId: String(d.roomId), startedAt: d.startedAt.toISOString(), completedAt: end.toISOString(), durationMs: Math.max(0, end.getTime() - d.startedAt.getTime()) };
};

function ladderRecord(g: GameDoc, fallbackPlayers: string[]): MatchRecord {
  const coop = g.gameMode === 'TURN_BASED';
  const fromDoc = g.players?.length ? g.players.map(String)
    : !coop ? g.progress.map((p) => p.key)
    : [...new Set([...g.moves.map((m) => String(m.playerId)), ...fallbackPlayers])].slice(0, 2);
  const b = base(g);
  const winnerId = g.winnerId ? String(g.winnerId) : null;
  const lines: PlayerLine[] = [];
  const bests: MatchRecord['bests'] = {};
  const feats: MatchRecord['feats'] = {};
  for (const id of fromDoc) {
    const ladder = g.progress.find((p) => p.key === (coop ? 'shared' : id));
    const made = g.moves.filter((m) => String(m.playerId) === id).length;
    const word = ladder?.currentWord ?? g.startWord;
    const onTarget = [...word].filter((c, i) => c === g.targetWord[i]).length;
    lines.push({
      id,
      score: made,
      stats: coop
        ? [{ label: 'Your moves', value: String(made) }, { label: 'Team moves', value: String(ladder?.moveCount ?? 0) }, { label: 'Best possible', value: String(g.optimalMoves) }]
        : [{ label: 'Moves', value: String(made) }, { label: 'Letters on target', value: `${onTarget}/${g.wordLength}` }, { label: 'Best possible', value: String(g.optimalMoves) }],
    });
    if (coop || id === winnerId) {
      bests[id] = { key: `ladder:${g.gameMode}:${g.wordLength}`, label: `Fastest ${g.wordLength}-letter ${coop ? 'co-op clear' : 'race win'}`, value: b.durationMs, lower: true };
      feats[id] = (ladder?.moveCount ?? 0) <= g.optimalMoves ? ['flawless'] : [];
      if (b.durationMs <= 60_000) feats[id].push('speedrun');
    }
  }
  return {
    ...b, kind: 'WORD_LADDER', variant: `${coop ? 'Co-op' : 'Race'} · ${g.startWord.toUpperCase()} → ${g.targetWord.toUpperCase()}`,
    outcome: coop ? 'COOP' : 'WIN', winnerId, players: fromDoc, scoreLabel: 'Moves', lines, bests, feats,
  };
}

function matchRecord(m: MatchDoc): MatchRecord {
  const b = base(m);
  const lines: PlayerLine[] = [];
  const bests: MatchRecord['bests'] = {};
  const feats: MatchRecord['feats'] = {};
  if (m.gameType === 'UNO') {
    const s = m.state as UnoState;
    const winnerId = s.winner;
    for (const id of s.players) {
      const opp = s.players.find((p) => p !== id)!;
      const points = id === winnerId ? s.hands[opp].reduce((n, c) => n + cardPoints(c), 0) : 0;
      const c = s.counts?.[id];
      lines.push({ id, score: points, stats: [{ label: 'Cards left', value: String(s.hands[id].length) }, ...(c ? [{ label: 'Cards played', value: String(c.played) }, { label: 'Cards drawn', value: String(c.drawn) }] : [])] });
      if (id === winnerId) {
        bests[id] = { key: 'uno', label: 'Biggest Uno round', value: points, lower: false };
        feats[id] = s.hands[opp].length >= 7 ? ['dominator'] : [];
      }
    }
    return { ...b, kind: 'UNO', variant: 'Uno', outcome: 'WIN', winnerId, players: [...s.players], scoreLabel: 'Points', lines, bests, feats };
  }
  const s = m.state as KnowMeState;
  const correct = Object.fromEntries(s.players.map((p) => [p, s.rounds.filter((r) => r.subjectId !== p && r.answer !== null && r.answer === r.guess).length]));
  for (const id of s.players) {
    const asked = s.rounds.filter((r) => r.subjectId !== id).length;
    lines.push({ id, score: correct[id], stats: [{ label: 'Correct guesses', value: `${correct[id]}/${asked}` }, { label: 'Accuracy', value: `${asked ? Math.round((correct[id] / asked) * 100) : 0}%` }] });
    bests[id] = { key: 'quiz', label: 'Best quiz score', value: correct[id], lower: false };
    feats[id] = asked > 0 && correct[id] === asked ? ['mindreader'] : [];
  }
  const [x, y] = s.players;
  const winnerId = correct[x] === correct[y] ? null : correct[x] > correct[y] ? x : y;
  return { ...b, kind: 'KNOW_ME', variant: `Quiz · ${s.pack} pack`, outcome: winnerId ? 'WIN' : 'DRAW', winnerId, players: [...s.players], scoreLabel: 'Correct', lines, bests, feats };
}

const LIMIT = 500;
const byTime = (a: MatchRecord, b: MatchRecord) => a.completedAt.localeCompare(b.completedAt);

export async function userRecords(userId: string): Promise<MatchRecord[]> {
  const uid = new Types.ObjectId(userId);
  const [games, matches] = await Promise.all([
    Game.find({ status: 'COMPLETED', $or: [{ players: uid }, { 'moves.playerId': uid }, { 'progress.key': userId }] }).sort({ completedAt: -1 }).limit(LIMIT).lean<GameDoc[]>(),
    MatchSession.find({ status: 'COMPLETED', 'state.players': userId }).sort({ completedAt: -1 }).limit(LIMIT).lean<MatchDoc[]>(),
  ]);
  return [...games.map((g) => ladderRecord(g, [userId])), ...matches.map(matchRecord)].sort(byTime);
}

export async function roomRecords(roomId: Types.ObjectId, players: string[]): Promise<MatchRecord[]> {
  const [games, matches] = await Promise.all([
    Game.find({ roomId, status: 'COMPLETED' }).sort({ completedAt: -1 }).limit(100).lean<GameDoc[]>(),
    MatchSession.find({ roomId, status: 'COMPLETED' }).sort({ completedAt: -1 }).limit(100).lean<MatchDoc[]>(),
  ]);
  return [...games.map((g) => ladderRecord(g, players)), ...matches.map(matchRecord)].sort(byTime);
}

export const ACHIEVEMENTS = [
  { id: 'first_win', title: 'First Victory', desc: 'Win a head-to-head match' },
  { id: 'streak_3', title: 'Hat Trick', desc: 'Win 3 in a row' },
  { id: 'streak_5', title: 'Unstoppable', desc: 'Win 5 in a row' },
  { id: 'wins_10', title: 'Veteran', desc: '10 total victories' },
  { id: 'matches_10', title: 'Regular', desc: 'Finish 10 matches' },
  { id: 'matches_50', title: 'Marathon', desc: 'Finish 50 matches' },
  { id: 'flawless', title: 'Flawless Climb', desc: 'Solve a ladder in the fewest moves' },
  { id: 'speedrun', title: 'Speedrunner', desc: 'Clear a ladder within a minute' },
  { id: 'dominator', title: 'Dominator', desc: 'Win Uno while they hold 7+ cards' },
  { id: 'mindreader', title: 'Mind Reader', desc: 'Guess every quiz answer' },
] as const;

export interface Totals { matches: number; wins: number; losses: number; draws: number; coop: number; winPct: number; streak: number; bestStreak: number }
export interface MatchProgress { streak: number; unlocked: { id: string; title: string; desc: string }[]; personalBest: { label: string; value: string } | null }

/** Replay one player's history in order; yields totals plus what each match newly earned them. */
export function analyze(records: MatchRecord[], userId: string) {
  const t: Totals = { matches: 0, wins: 0, losses: 0, draws: 0, coop: 0, winPct: 0, streak: 0, bestStreak: 0 };
  const unlockedAt = new Map<string, string>();
  const bests = new Map<string, number>();
  const perMatch = new Map<string, MatchProgress>();
  for (const r of records) {
    if (!r.players.includes(userId)) continue;
    t.matches++;
    // streaks and W/L only count head-to-head matches; co-op and draws leave them untouched
    if (r.outcome === 'COOP') t.coop++;
    else if (r.outcome === 'DRAW') t.draws++;
    else if (r.winnerId === userId) { t.wins++; t.streak++; t.bestStreak = Math.max(t.bestStreak, t.streak); }
    else { t.losses++; t.streak = 0; }

    const earned: string[] = [...(r.feats[userId] ?? [])];
    if (t.wins >= 1) earned.push('first_win');
    if (t.streak >= 3) earned.push('streak_3');
    if (t.streak >= 5) earned.push('streak_5');
    if (t.wins >= 10) earned.push('wins_10');
    if (t.matches >= 10) earned.push('matches_10');
    if (t.matches >= 50) earned.push('matches_50');
    const unlocked = ACHIEVEMENTS.filter((a) => earned.includes(a.id) && !unlockedAt.has(a.id));
    unlocked.forEach((a) => unlockedAt.set(a.id, r.completedAt));

    let personalBest: MatchProgress['personalBest'] = null;
    const b = r.bests[userId];
    if (b) {
      const prev = bests.get(b.key);
      const better = prev === undefined || (b.lower ? b.value < prev : b.value > prev);
      // a first-ever result sets the bar but is not announced as a "new" best
      if (prev !== undefined && better) personalBest = { label: b.label, value: b.lower ? clock(b.value) : String(b.value) };
      if (better) bests.set(b.key, b.value);
    }
    perMatch.set(r.id, { streak: t.streak, unlocked: [...unlocked], personalBest });
  }
  const decided = t.wins + t.losses;
  t.winPct = decided ? Math.round((t.wins / decided) * 100) : 0;
  return { totals: t, perMatch, achievements: ACHIEVEMENTS.map((a) => ({ ...a, unlockedAt: unlockedAt.get(a.id) ?? null })) };
}

export const publicRecord = ({ bests: _b, feats: _f, ...r }: MatchRecord) => r;
