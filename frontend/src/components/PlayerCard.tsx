'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Crown, Swords, Users, WifiOff } from 'lucide-react';
import type { PublicUser, Totals } from '@/lib/types';
import { Avatar } from './Avatar';
import { Progress } from './ui';

export type CardStatus = 'turn' | 'ready' | 'done' | 'winner' | 'playing' | 'thinking' | 'idle';
export interface PlayerCardData {
  user: PublicUser;
  isMe: boolean;
  online: boolean;
  totals?: Totals;
  seriesWins: number;
  score?: number;
  scoreLabel?: string;
  progress?: number;
  progressLabel?: string;
  leading?: boolean;
  status: CardStatus;
}

const STATUS: Record<CardStatus, { text: string; cls: string }> = {
  turn: { text: 'Their move', cls: 'bg-primary text-white' },
  ready: { text: 'Ready', cls: 'bg-win text-background' },
  done: { text: 'Finished', cls: 'bg-secondary text-white' },
  winner: { text: 'Winner', cls: 'bg-gold text-background' },
  playing: { text: 'In match', cls: 'bg-raised text-foreground' },
  thinking: { text: 'Typing…', cls: 'bg-secondary text-white' },
  idle: { text: 'Not ready', cls: 'bg-raised text-muted' },
};

function PlayerCard({ p, side }: { p: PlayerCardData; side: 'left' | 'right' }) {
  const right = side === 'right';
  const s = STATUS[p.status];
  const text = p.status === 'turn' && p.isMe ? 'Your move' : s.text;
  const winner = p.status === 'winner';
  return (
    <div data-testid={p.isMe ? 'card-me' : 'card-opponent'}
      className={`panel relative min-w-0 flex-1 p-3 transition-colors sm:p-4 ${winner ? '!border-gold' : p.status === 'turn' ? 'turn-glow !border-primary' : ''} ${!p.online ? '!border-defeat/60' : ''}`}>
      {/* phones: avatar and score share a row to keep the board on screen */}
      <div className={`grid grid-cols-2 items-center justify-items-center gap-x-2 gap-y-1 text-center sm:flex sm:gap-3 ${right ? 'sm:flex-row-reverse sm:text-right' : 'sm:flex-row sm:text-left'}`}>
        <span className={`relative ${p.score === undefined ? 'col-span-2' : ''}`}>
          <Avatar name={p.user.displayName} avatar={p.user.avatar} size={48} online={p.online} ring={winner || p.leading ? 'gold' : p.isMe ? 'primary' : undefined} />
          <AnimatePresence>
            {(p.leading || winner) && (
              <motion.span initial={{ scale: 0, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} className="absolute -top-4 left-1/2 -translate-x-1/2 text-gold"><Crown size={20} fill="currentColor" aria-label={winner ? 'winner' : 'in the lead'} /></motion.span>
            )}
          </AnimatePresence>
        </span>
        <div className="order-last col-span-2 w-full min-w-0 flex-1 sm:order-none">
          <p className="heading truncate text-sm sm:text-base">{p.user.displayName}{p.isMe && <span className="ml-1 text-[10px] text-primary">YOU</span>}</p>
          <p className="text-[11px] text-muted">{p.totals ? `${p.totals.wins}W · ${p.totals.losses}L` : '0W · 0L'}{(p.totals?.streak ?? 0) > 1 && <span className="text-gold"> · 🔥{p.totals!.streak}</span>}</p>
          <span className={`chip mt-1 ${p.online ? s.cls : 'bg-defeat text-white'}`}>
            {!p.online ? <><WifiOff size={11} /> Disconnected</> : <>{p.status === 'ready' && <CheckCircle2 size={11} />}{text}</>}
          </span>
        </div>
        {p.score !== undefined && (
          <div className="text-center">
            <motion.p key={p.score} initial={{ scale: 1.7, color: '#4f8cff' }} animate={{ scale: 1, color: '#f2f5ff' }} className="font-display text-3xl font-bold leading-none tabular-nums sm:text-4xl">{p.score}</motion.p>
            <p className="eyebrow !text-[9px]">{p.scoreLabel}</p>
          </div>
        )}
      </div>
      {p.progress !== undefined && (
        <div className="mt-2 sm:mt-3">
          <Progress value={p.progress} tone={p.leading || winner ? 'gold' : p.isMe ? 'primary' : 'secondary'} label={`${p.user.displayName} progress`} />
          <p className="mt-1 hidden truncate text-center text-[11px] text-muted sm:block">{p.progressLabel}</p>
        </div>
      )}
    </div>
  );
}

/** Both players, facing off. */
export function Versus({ left, right, coop, seriesLabel, empty }: { left: PlayerCardData; right: PlayerCardData | null; coop?: boolean; seriesLabel: string; empty?: React.ReactNode }) {
  return (
    <section aria-label="Players" className="flex items-stretch gap-2 sm:gap-3">
      <PlayerCard p={left} side="left" />
      <div className="flex w-12 shrink-0 flex-col items-center justify-center gap-1 sm:w-20">
        {coop ? <Users className="text-secondary" /> : <Swords className="text-secondary" />}
        <span className="heading text-lg italic text-foreground">{coop ? 'TEAM' : 'VS'}</span>
        {right && !coop && <span className="font-display text-sm font-bold tabular-nums text-gold" title="Head-to-head wins">{left.seriesWins}–{right.seriesWins}</span>}
        <span className="eyebrow hidden !text-[9px] sm:block">{seriesLabel}</span>
      </div>
      {right ? <PlayerCard p={right} side="right" /> : <div className="panel flex min-w-0 flex-1 items-center justify-center border-dashed p-3 text-center">{empty}</div>}
    </section>
  );
}
