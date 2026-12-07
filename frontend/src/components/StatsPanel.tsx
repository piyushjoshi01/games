import { Flame, Trophy, Timer } from 'lucide-react';
import type { PlayerStats, PublicUser } from '@/lib/types';
import { Avatar } from './Avatar';

export const fmtTime = (ms: number | null) => {
  if (ms == null) return '–';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function StatsPanel({ players, stats, me, presence, showLadderStats, record }: { players: PublicUser[]; stats: PlayerStats[]; me: string; presence: Record<string, boolean>; showLadderStats: boolean; record: { played: number; wins: Record<string, number> } }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Scoreboard</h2>
      <ul className="space-y-3">
        {players.map((p) => {
          const s = stats.find((x) => x.playerId === p.id);
          return (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar name={p.displayName} avatar={p.avatar} online={!!presence[p.id]} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.displayName}{p.id === me && <span className="ml-1 text-xs font-normal text-muted">(you)</span>}</p>
                {showLadderStats && <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><Trophy size={12} />{s?.gamesWon ?? 0}/{s?.gamesPlayed ?? 0} won</span>
                  <span className="inline-flex items-center gap-1"><Flame size={12} />{s?.currentStreak ?? 0} streak (best {s?.longestWinningStreak ?? 0})</span>
                  <span className="inline-flex items-center gap-1"><Timer size={12} />{fmtTime(s?.bestCompletionTime ?? null)}</span>
                </p>}
                {!showLadderStats && <p className="flex items-center gap-1 text-xs text-muted"><Trophy size={12} />{record.wins[p.id] ?? 0}/{record.played} won</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
