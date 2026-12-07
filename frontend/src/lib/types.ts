export type GameMode = 'TURN_BASED' | 'COMPETITIVE';
export type RoomGameType = 'WORD_LADDER' | 'KNOW_ME' | 'UNO';
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface PublicUser { id: string; displayName: string; avatar: string }
export interface Session { token: string; user: PublicUser }

export interface LadderView { matched: number; key: string; ownerId: string | null; words: string[] | null; moveCount: number; currentWord: string | null }
export interface GameView {
  id: string; mode: GameMode; status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED'; startWord: string; targetWord: string; wordLength: number;
  optimalMoves: number; currentTurn: string | null; winnerId: string | null; solvedBy: string | null;
  startedAt: string; completedAt: string | null; ladders: LadderView[];
}
export interface Note { id: string; senderId: string; message: string; createdAt: string }
export interface Challenge { id: string; createdBy: string; startWord: string; targetWord: string; optimalMoves: number; theme: string; status: string }
export interface PlayerStats { playerId: string; gamesPlayed: number; gamesWon: number; bestCompletionTime: number | null; currentStreak: number; longestWinningStreak: number }

export interface KnowMeData {
  pack: 'couple' | 'friends';
  totalRounds: number;
  roundIndex: number;
  revealed: { selfPrompt: string; aboutPrompt: string; options: string[]; subjectId: string; answer: number; guess: number; correct: boolean }[];
  round: null | { subjectId: string; selfPrompt: string; aboutPrompt: string; options: string[]; myChoice: number | null; partnerHasChosen: boolean };
}
export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export interface UnoCardData { id: number; color: UnoColor | 'wild'; value: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4' }
export interface UnoData {
  hand: UnoCardData[]; playable: number[]; opponentCount: number; drawPileCount: number; top: UnoCardData; color: UnoColor;
  turn: string | null; hasDrawn: boolean; canCallUno: boolean; canCatch: boolean; winner: string | null;
  lastEvent: { by: string; kind: 'start' | 'play' | 'draw' | 'pass' | 'uno' | 'catch'; value?: UnoCardData['value']; drew?: number; calledUno?: boolean };
}

/** A pluggable game. Add a new member to `MatchView` for each game. */
interface MatchBase { id: string; status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED'; startedAt: string; scores: Record<string, number> }
export type KnowMeMatch = MatchBase & { type: 'KNOW_ME'; data: KnowMeData };
export type UnoMatch = MatchBase & { type: 'UNO'; data: UnoData };
export type MatchView = KnowMeMatch | UnoMatch;

export interface RoomState {
  you: string;
  room: {
    id: string; code: string; gameType: RoomGameType; mode: GameMode; status: 'WAITING' | 'ACTIVE' | 'COMPLETED';
    settings: { wordLength: number; difficulty: Difficulty };
    host: PublicUser; guest: PublicUser | null; rematchVotes: string[]; ready: string[]; expiresAt: string;
  };
  game: GameView | null;
  match: MatchView | null;
  record: { played: number; wins: Record<string, number> };
  result: (MatchResult & { progress: Record<string, MatchProgress | null> }) | null;
  series: { played: number; wins: Record<string, number>; draws: number; coop: number; history: MatchResult[] };
  profiles: Record<string, Totals>;
  serverTime: string;
  stats: PlayerStats[];
  notes: Note[];
  challenges: Challenge[];
  presence?: Record<string, boolean>;
}

/** Computed by the server from persisted matches. */
export interface MatchResult {
  id: string; kind: RoomGameType; variant: string; outcome: 'WIN' | 'DRAW' | 'COOP'; winnerId: string | null; players: string[];
  scoreLabel: string; startedAt: string; completedAt: string; durationMs: number;
  lines: { id: string; score: number; stats: { label: string; value: string }[] }[];
}
export interface Totals { matches: number; wins: number; losses: number; draws: number; coop: number; winPct: number; streak: number; bestStreak: number }
export interface Achievement { id: string; title: string; desc: string; unlockedAt?: string | null }
export interface MatchProgress { streak: number; unlocked: Achievement[]; personalBest: { label: string; value: string } | null }
export interface Profile { totals: Totals; achievements: Achievement[]; recent: MatchResult[] }
