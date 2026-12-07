'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { ArrowRight, Target, Timer, Users, Swords } from 'lucide-react';
import type { GameView, PublicUser } from '@/lib/types';
import { WordRow } from './WordRow';
import { Avatar } from './Avatar';

interface Props {
  game: GameView;
  me: string;
  me_user: PublicUser;
  partner: PublicUser;
  partnerOnline: boolean;
  partnerTyping: boolean;
  onSubmit: (word: string) => Promise<{ ok: boolean; error?: { code: string; message: string } }>;
  onTyping: (t: boolean) => void;
}

function useElapsed(startedAt: string, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function GameBoard({ game, me, me_user, partner, partnerOnline, partnerTyping, onSubmit, onTyping }: Props) {
  const competitive = game.mode === 'COMPETITIVE';
  const myLadder = competitive ? game.ladders.find((l) => l.ownerId === me) : game.ladders[0];
  const oppLadder = competitive ? game.ladders.find((l) => l.ownerId !== me) : undefined;
  const words = myLadder?.words ?? [game.startWord];
  const current = words[words.length - 1];
  const active = game.status === 'ACTIVE';
  const myTurn = !competitive && game.currentTurn === me;
  const canPlay = active && (competitive || myTurn);
  const elapsed = useElapsed(game.startedAt, active);

  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const shakeCtl = useAnimationControls();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listEnd = useRef<HTMLDivElement>(null);

  useEffect(() => { setDraft(''); setError(''); }, [current, game.id]);
  useEffect(() => { if (canPlay) inputRef.current?.focus(); }, [canPlay, current]);
  useEffect(() => { listEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [words.length]);

  function fail(msg: string) {
    setError(msg);
    void shakeCtl.start({ x: [0, -9, 9, -6, 6, 0], transition: { duration: 0.4 } });
    inputRef.current?.select();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canPlay || busy) return;
    const w = draft.trim().toLowerCase();
    if (w.length !== game.wordLength) return fail(`Word must be ${game.wordLength} letters.`);
    setBusy(true); setError('');
    const r = await onSubmit(w);
    setBusy(false);
    if (!r.ok) fail(r.error?.message ?? 'Move rejected');
    else { setDraft(''); onTyping(false); }
  }

  const status = !active ? '' : competitive
    ? 'Race! First to reach the goal wins.'
    : myTurn ? 'Your turn — change one letter.' : `Waiting for ${partner.displayName}…`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 font-medium text-rose-800 dark:bg-rose-950 dark:text-rose-100">
          {competitive ? <Swords size={14} /> : <Users size={14} />} {competitive ? 'Head to head' : 'Together'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted"><Timer size={14} /> {elapsed}</span>
        <span className="text-muted">Best possible: {game.optimalMoves} moves</span>
      </div>

      {/* goal */}
      <div className="rounded-2xl border border-line bg-card p-4 text-center shadow-sm">
        <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <Target size={14} /> Get from <b className="text-foreground">{game.startWord}</b> <ArrowRight size={12} /> <b className="text-emerald-600">{game.targetWord}</b>
        </p>
        <div className="mx-auto flex max-w-md flex-col items-center gap-2">
          <div className="max-h-[42vh] w-full space-y-2 overflow-y-auto py-1" role="list" aria-label="Your ladder">
            <AnimatePresence initial={false}>
              {words.map((w, i) => (
                <div role="listitem" key={`${i}-${w}`}><WordRow word={w} prev={i > 0 ? words[i - 1] : undefined} variant={i === 0 ? 'start' : w === game.targetWord ? 'target' : 'move'} animate={i > 0} /></div>
              ))}
            </AnimatePresence>
            <div ref={listEnd} />
          </div>
          {active && <WordRow word={game.targetWord} variant="goal" size="sm" animate={false} />}
        </div>
      </div>

      {/* input */}
      {active && (
        <form onSubmit={submit} className="mx-auto max-w-md">
          <motion.div animate={shakeCtl}>
            <label htmlFor="word" className="mb-2 block text-center text-sm font-medium">{status}</label>
            <div className="relative" onClick={() => inputRef.current?.focus()}>
              <div className="flex justify-center gap-1.5" aria-hidden>
                {Array.from({ length: game.wordLength }).map((_, i) => {
                  const ch = draft[i];
                  const changed = ch !== undefined && ch !== current[i];
                  return (
                    <span key={i} className={`flex h-12 w-12 items-center justify-center rounded-lg border-2 font-mono text-2xl font-bold uppercase transition ${ch ? (changed ? 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100' : 'border-rose-300 bg-white text-rose-900 dark:bg-[#3a2231] dark:text-rose-50') : i === draft.length && canPlay ? 'border-rose-400' : 'border-line'} ${!canPlay ? 'opacity-50' : ''}`}>{ch ?? ''}</span>
                  );
                })}
              </div>
              <input
                id="word" ref={inputRef} value={draft} disabled={!canPlay} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="text"
                maxLength={game.wordLength} aria-label={`Next word, ${game.wordLength} letters`}
                onChange={(e) => { const v = e.target.value.replace(/[^a-zA-Z]/g, '').toLowerCase(); setDraft(v); setError(''); onTyping(v.length > 0); }}
                onBlur={() => onTyping(false)}
                className="absolute inset-0 h-full w-full cursor-text opacity-0"
              />
            </div>
          </motion.div>
          <div className="mt-2 min-h-5 text-center text-sm text-red-600" role="alert">{error}</div>
          <button type="submit" disabled={!canPlay || busy || draft.length !== game.wordLength} className="mx-auto mt-1 flex items-center gap-2 rounded-xl bg-rose-500 px-6 py-2.5 font-semibold text-white shadow transition hover:bg-rose-600 disabled:opacity-40">
            Climb <ArrowRight size={16} />
          </button>
        </form>
      )}

      {/* opponent / partner */}
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-sm">
        <Avatar name={partner.displayName} avatar={partner.avatar} online={partnerOnline} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{partner.displayName}</p>
          <p className="text-xs text-muted">
            {!partnerOnline ? 'Offline — they can pick up where they left off'
              : partnerTyping ? <span className="text-rose-500">typing…</span>
              : competitive ? `${oppLadder?.moveCount ?? 0} moves so far` : myTurn ? 'Waiting on you' : 'Thinking…'}
          </p>
          {competitive && (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-rose-100 dark:bg-rose-950">
              <motion.div className="h-full bg-rose-500" animate={{ width: `${Math.min(100, ((oppLadder?.moveCount ?? 0) / Math.max(1, game.optimalMoves)) * 100)}%` }} />
            </div>
          )}
        </div>
        <span className="text-xs text-muted">you: {me_user.displayName}</span>
      </div>
    </div>
  );
}
