'use client';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Clock, Crown, Flame, Handshake, Medal, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import type { PublicUser, RoomState } from '@/lib/types';
import { clock } from '@/lib/format';
import { play } from '@/lib/sound';
import { Avatar } from './Avatar';
import { CountUp } from './ui';

type Result = NonNullable<RoomState['result']>;

function Confetti() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const colors = ['#ffd166', '#4f8cff', '#9b6bff', '#ffffff', '#3ddc97'];
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 90 }).map((_, i) => (
        <motion.span key={i} className="absolute top-0 block rounded-[2px]"
          style={{ left: `${(i * 37.7) % 100}%`, width: 6 + (i % 4) * 2, height: 10 + (i % 3) * 4, background: colors[i % colors.length] }}
          initial={{ y: -30, rotate: 0, opacity: 1 }}
          animate={{ y: '105vh', x: ((i % 9) - 4) * 22, rotate: (i % 2 ? 1 : -1) * (360 + i * 7), opacity: [1, 1, 0] }}
          transition={{ duration: 2.4 + (i % 7) * 0.3, delay: (i % 15) * 0.07, ease: 'easeIn' }} />
      ))}
    </div>
  );
}

const rise = (delay: number, on: boolean) => ({ initial: on ? { opacity: 0, y: 24 } : false, animate: { opacity: 1, y: 0 }, transition: { delay: on ? delay : 0, duration: 0.35 } }) as const;

/**
 * The end-of-match moment. Everything shown comes from the server's `result`.
 * `intro` is true only the first time this player sees this match: freeze → dim → title → winner → stats.
 */
export function ResultScreen({ result, me, players, series, rematchVotes, intro, onRematch, onClose, children }: {
  result: Result; me: string; players: PublicUser[]; series: RoomState['series']; rematchVotes: string[]; intro: boolean;
  onRematch: () => Promise<{ ok: boolean; error?: { message: string } }>; onClose: () => void; children?: React.ReactNode;
}) {
  const [frozen, setFrozen] = useState(intro);
  const [anim] = useState(intro);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  const coop = result.outcome === 'COOP';
  const draw = result.outcome === 'DRAW';
  const won = result.winnerId === me;
  const celebrate = won || coop;
  const outcome = coop ? 'CLEARED' : draw ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT';
  const opponent = players.find((p) => p.id !== me)!;
  const self = players.find((p) => p.id === me)!;
  const hero = draw || coop || won ? self : opponent;
  const mine = result.lines.find((l) => l.id === me);
  const theirs = result.lines.find((l) => l.id === opponent.id);
  const progress = result.progress[me];
  const voted = rematchVotes.includes(me);
  const theyVoted = rematchVotes.includes(opponent.id);

  useEffect(() => {
    if (!anim) return;
    play('complete');
    const t = setTimeout(() => { setFrozen(false); play(celebrate ? 'victory' : draw ? 'complete' : 'defeat'); }, 900);
    return () => clearTimeout(t);
  }, [anim, celebrate, draw]);

  if (frozen) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center" role="status">
        <motion.p initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="heading -rotate-3 rounded-xl border-4 border-foreground bg-background/85 px-8 py-3 text-3xl italic">Match over</motion.p>
      </div>
    );
  }

  const tone = celebrate ? 'text-gold drop-shadow-[0_0_30px_rgb(255_209_102/0.7)]' : draw ? 'text-primary' : 'text-defeat drop-shadow-[0_0_24px_rgb(255_92_112/0.45)]';
  const message = coop ? 'Team objective complete.' : draw ? 'Dead even. Settle it with a rematch.' : won ? 'Match won.' : `${hero.displayName} takes this one. One more round?`;

  return (
    <motion.div initial={anim ? { opacity: 0 } : false} animate={{ opacity: 1 }} role="dialog" aria-modal="true" aria-label={`Match result: ${outcome}`}
      className="fixed inset-0 z-40 overflow-y-auto bg-background/95 backdrop-blur-md">
      <div className={`pointer-events-none fixed inset-0 ${celebrate ? 'bg-[radial-gradient(ellipse_at_top,rgb(255_209_102/0.22),transparent_60%)]' : draw ? 'bg-[radial-gradient(ellipse_at_top,rgb(79_140_255/0.2),transparent_60%)]' : 'bg-[radial-gradient(ellipse_at_top,rgb(255_92_112/0.16),transparent_60%)]'}`} />
      {celebrate && anim && <Confetti />}
      <button onClick={onClose} className="fixed right-3 top-3 z-10 rounded-lg border border-line bg-card p-2 text-muted hover:text-foreground" aria-label="Close result"><X size={18} /></button>

      <div className="relative mx-auto flex min-h-full w-full max-w-lg flex-col items-center px-4 py-8 text-center">
        <motion.p {...rise(0.05, anim)} className="eyebrow">{result.variant}</motion.p>
        <motion.h2 data-testid="outcome" initial={anim ? { scale: celebrate ? 3 : 1.3, opacity: 0, letterSpacing: '0.4em' } : false} animate={{ scale: 1, opacity: 1, letterSpacing: '0.08em' }}
          transition={{ type: 'spring', stiffness: 170, damping: 16 }} className={`heading text-6xl italic sm:text-7xl ${tone}`}>{outcome}</motion.h2>

        <motion.div {...rise(0.35, anim)} className="mt-6 flex flex-col items-center">
          <motion.span initial={anim ? { y: -60, opacity: 0, rotate: -25 } : false} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: anim ? 0.55 : 0, type: 'spring', stiffness: 220, damping: 12 }}
            className={draw ? 'text-primary' : 'text-gold'}>
            {draw ? <Handshake size={40} /> : <Crown size={44} fill="currentColor" />}
          </motion.span>
          <div className="mt-1 flex gap-3">
            <Avatar name={hero.displayName} avatar={hero.avatar} size={96} ring={draw ? 'primary' : 'gold'} />
            {(coop || draw) && <Avatar name={opponent.displayName} avatar={opponent.avatar} size={96} ring={draw ? 'primary' : 'gold'} />}
          </div>
          <p className="heading mt-3 text-2xl">{coop || draw ? `${self.displayName} & ${opponent.displayName}` : hero.displayName}</p>
          <p className={`mt-1 inline-flex items-center gap-2 font-display font-semibold ${celebrate ? 'text-gold' : 'text-muted'}`}>{celebrate && <Trophy size={16} />} {message}</p>
        </motion.div>

        {/* final score */}
        <motion.div {...rise(0.6, anim)} className="panel mt-6 grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 p-4">
          {[self, null, opponent].map((p) => p === null ? (
            <div key="mid" className="px-2"><p className="eyebrow !text-[9px]">{result.scoreLabel}</p><p className="heading text-muted">–</p></div>
          ) : (
            <div key={p.id} className="min-w-0">
              <p className={`font-display text-5xl font-bold tabular-nums ${result.winnerId === p.id ? 'text-gold' : ''}`}><CountUp value={(p.id === me ? mine : theirs)?.score ?? 0} delay={anim ? 0.7 : 0} /></p>
              <p className="truncate text-xs text-muted">{p.id === me ? 'You' : p.displayName}</p>
            </div>
          ))}
        </motion.div>

        {/* side by side performance */}
        <motion.div {...rise(0.8, anim)} className="panel mt-3 w-full divide-y divide-line text-sm">
          <p className="flex items-center justify-center gap-2 py-2 font-display font-bold"><Clock size={14} className="text-primary" /> Match time {clock(result.durationMs)}</p>
          {mine?.stats.map((s) => {
            const other = theirs?.stats.find((x) => x.label === s.label);
            return (
              <div key={s.label} className="grid grid-cols-[1fr_1.4fr_1fr] items-center py-2">
                <b className="font-display text-base tabular-nums">{s.value}</b>
                <span className="eyebrow !text-[10px]">{s.label}</span>
                <b className="font-display text-base tabular-nums text-muted">{other?.value ?? '–'}</b>
              </div>
            );
          })}
        </motion.div>

        {/* only what was actually earned in this match */}
        <motion.div {...rise(1.05, anim)} className="mt-3 w-full space-y-2">
          {progress?.personalBest && (
            <p className="flex items-center justify-center gap-2 rounded-xl border border-gold bg-gold/10 py-2.5 font-display font-bold uppercase tracking-widest text-gold"><Sparkles size={16} /> New personal best · {progress.personalBest.value}<span className="sr-only"> ({progress.personalBest.label})</span></p>
          )}
          {won && (progress?.streak ?? 0) > 1 && <p className="flex items-center justify-center gap-2 font-display font-bold uppercase tracking-wider text-gold"><Flame size={16} /> {progress!.streak} match win streak</p>}
          {progress?.unlocked.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-xl border border-secondary bg-secondary/15 px-4 py-2 text-left">
              <Medal className="shrink-0 text-gold" />
              <span><span className="eyebrow block !text-[9px]">Achievement unlocked</span><b className="font-display">{a.title}</b> <span className="text-xs text-muted">{a.desc}</span></span>
            </div>
          ))}
          <p className="text-xs text-muted">Head to head: you {series.wins[me] ?? 0} · {opponent.displayName} {series.wins[opponent.id] ?? 0} · {series.played} {series.played === 1 ? 'match' : 'matches'} played</p>
        </motion.div>

        <motion.div {...rise(1.2, anim)} className="mt-5 flex w-full flex-col gap-2 sm:flex-row">
          <button disabled={voted} onClick={async () => { const r = await onRematch(); setError(r.ok ? '' : r.error?.message ?? 'Could not request a rematch'); }} className={`btn flex-1 ${celebrate ? 'btn-gold' : 'btn-primary'}`}>
            <RotateCcw size={16} /> {voted ? 'Waiting for opponent…' : theyVoted ? 'Accept rematch' : 'Rematch'}
          </button>
          <button onClick={onClose} className="btn btn-ghost flex-1">Back to lobby</button>
        </motion.div>
        {theyVoted && !voted && <p className="mt-2 font-display text-sm font-bold text-primary" role="status">{opponent.displayName} wants a rematch!</p>}
        {error && <p className="mt-2 text-sm text-defeat" role="alert">{error}</p>}

        {children && (
          <div className="mt-5 w-full">
            <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="eyebrow inline-flex items-center gap-1 hover:text-foreground">Match breakdown <ChevronDown size={14} className={open ? 'rotate-180' : ''} /></button>
            {open && <div className="mt-3">{children}</div>}
          </div>
        )}
      </div>
    </motion.div>
  );
}
