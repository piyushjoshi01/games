export type GameMode = 'TURN_BASED' | 'COMPETITIVE';
export type RoomGameType = 'WORD_LADDER' | 'KNOW_ME';
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface PublicUser { id: string; displayName: string; avatar: string }
export interface Session { token: string; user: PublicUser }

export interface LadderView { key: string; ownerId: string | null; words: string[] | null; moveCount: number; currentWord: string | null }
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
/** A pluggable game. Add new `type` / `data` shapes here as games are added. */
export interface MatchView {
  id: string; type: 'KNOW_ME'; status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED'; startedAt: string;
  scores: Record<string, number>; data: KnowMeData;
}

export interface RoomState {
  you: string;
  room: {
    id: string; code: string; gameType: RoomGameType; mode: GameMode; status: 'WAITING' | 'ACTIVE' | 'COMPLETED';
    settings: { wordLength: number; difficulty: Difficulty };
    host: PublicUser; guest: PublicUser | null; rematchVotes: string[]; expiresAt: string;
  };
  game: GameView | null;
  match: MatchView | null;
  stats: PlayerStats[];
  notes: Note[];
  challenges: Challenge[];
  presence?: Record<string, boolean>;
}
