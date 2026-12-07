import { History, Timer } from 'lucide-react';
import type { PlayerStats, PublicUser, RoomState } from '@/lib/types';
import { GAME_INFO } from '@/lib/games';
import { clock } from '@/lib/format';

export function SeriesPanel({ series, players, me, stats, showLadderStats }: { series: RoomState['series']; players: PublicUser[]; me: string; stats: PlayerStats[]; showLadderStats: boolean }) {
  const name = (id: string) => (id === me ? 'You' : players.find((p) => p.id === id)?.displayName ?? 'Opponent');
  return (
    <section className="panel p-4">
      <h2 className="eyebrow mb-3 flex items-center gap-2"><History size={14} className="text-primary" /> Match history</h2>
      {showLadderStats && stats.some((s) => s.bestCompletionTime != null) && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 text-xs text-muted">
          <Timer size={12} /> Best times here:
          {players.map((p) => <span key={p.id}>{name(p.id)} <b className="text-foreground">{clock(stats.find((s) => s.playerId === p.id)?.bestCompletionTime)}</b></span>)}
        </p>
      )}
      {series.history.length === 0 ? <p className="text-sm text-muted">No finished matches between you two yet.</p> : (
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {series.history.map((h) => {
            const tag = h.outcome === 'COOP' ? ['CO-OP', 'bg-secondary text-white'] : h.outcome === 'DRAW' ? ['DRAW', 'bg-raised text-foreground'] : h.winnerId === me ? ['WIN', 'bg-gold text-background'] : ['LOSS', 'bg-defeat text-white'];
            const mine = h.lines.find((l) => l.id === me)?.score;
            const theirs = h.lines.find((l) => l.id !== me)?.score;
            return (
              <li key={h.id} className="flex items-center gap-2 rounded-lg bg-background/60 px-2 py-1.5 text-xs">
                <span className={`chip w-14 shrink-0 justify-center ${tag[1]}`}>{tag[0]}</span>
                <span className="min-w-0 flex-1 truncate"><b>{GAME_INFO[h.kind].title}</b> <span className="text-muted">{h.variant}</span></span>
                <span className="shrink-0 text-right tabular-nums text-muted">{mine}–{theirs} <span className="block">{clock(h.durationMs)}</span></span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
