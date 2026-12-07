'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { ArrowRight, CheckCircle2, Flag, Swords, Target, Timer, Users } from 'lucide-react';
import type { GameView, PublicUser } from '@/lib/types';
import { clock } from '@/lib/format';
import { play } from '@/lib/sound';
import { WordRow } from './WordRow';

interface Props {
  game: GameView;
  me: string;
  partner: PublicUser;
  onSubmit: (word: string) => Promise<{ ok: boolean; error?: { code: string; message: string } }>;
  onTyping: (t: boolean) => void;
}

function useElapsed(startedAt: string, endedAt: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (endedAt) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [endedAt]);
  return clock((endedAt ? new Date(endedAt).getTime() : now) - new Date(startedAt).getTime());
}

export function GameBoard({ game, me, partner, onSubmit, onTyping }: Props) {
  const competitive = game.mode === 'COMPETITIVE';
  const myLadder = competitive ? game.ladders.find((l) => l.ownerId === me) : game.ladders[0];
  const words = myLadder?.words ?? [game.startWord];
  const current = words[words.length - 1];
  const active = game.status === 'ACTIVE';
  const myTurn = !competitive && game.currentTurn === me;
  const canPlay = active && (competitive || myTurn);
  const elapsed = useElapsed(game.startedAt, game.completedAt);

  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [praise, setPraise] = useState(0);
  const shakeCtl = useAnimationControls();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const seenWords = useRef(words.length);

  useEffect(() => { setDraft(''); setError(''); }, [current, game.id]);
  useEffect(() => { if (canPlay) inputRef.current?.focus({ preventScroll: true }); }, [canPlay, current]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); // scroll the ladder only, not the page
    if (words.length > seenWords.current) { play('step'); setPraise((n) => n + 1); }
    seenWords.current = words.length;
  }, [words.length]);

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

  // live "is this a legal step?" hint; the server remains the judge of whether it is a real word
  const changedCount = [...draft].filter((c, i) => c !== current[i]).length;
  const shape = draft.length < game.wordLength ? null : changedCount === 1;
  const matched = [...current].filter((c, i) => c === game.targetWord[i]).length;
  const status = competitive ? 'Race to the target' : myTurn ? 'Your turn — change one letter' : `Waiting for ${partner.displayName}…`;

  return (
    <div className="space-y-4">
      <div className="panel grid grid-cols-3 divide-x divide-line text-center">
        <div className="py-2"><p className="eyebrow !text-[9px]"><Timer size={10} className="mr-1 inline" />Time</p><p className="font-display text-2xl font-bold tabular-nums">{elapsed}</p></div>
        <div className="py-2"><p className="eyebrow !text-[9px]">{competitive ? <Swords size={10} className="mr-1 inline" /> : <Users size={10} className="mr-1 inline" />}{competitive ? 'Your moves' : 'Team moves'}</p><p className="font-display text-2xl font-bold tabular-nums">{myLadder?.moveCount ?? 0}</p></div>
        <div className="py-2"><p className="eyebrow !text-[9px]"><Flag size={10} className="mr-1 inline" />Best possible</p><p className="font-display text-2xl font-bold tabular-nums">{game.optimalMoves}</p></div>
      </div>

      <div className="panel p-4 text-center">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
          <div><p className="eyebrow !text-[9px]">Start</p><WordRow word={game.startWord} variant="start" size="sm" animate={false} /></div>
          <ArrowRight className="mt-4 text-muted" size={18} />
          <div><p className="eyebrow !text-[9px] !text-gold"><Target size={10} className="mr-1 inline" />Target</p><WordRow word={game.targetWord} variant="goal" size="sm" animate={false} /></div>
        </div>
        <div className="relative rounded-xl border border-line bg-background/60 py-3">
          <div ref={listRef} className="max-h-[38vh] space-y-2 overflow-y-auto px-1 py-1" role="list" aria-label="Your ladder">
            {words.map((w, i) => (
              <div role="listitem" key={`${i}-${w}`}><WordRow word={w} target={game.targetWord} prev={i > 0 ? words[i - 1] : undefined} variant={i === 0 ? 'start' : w === game.targetWord ? 'target' : 'move'} animate={i > 0} /></div>
            ))}
          </div>
          {praise > 0 && active && (
            <motion.p key={praise} initial={{ opacity: 0, y: 10, scale: 0.8 }} animate={{ opacity: [0, 1, 1, 0], y: -14, scale: 1 }} transition={{ duration: 1.3 }}
              className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 font-display text-sm font-bold uppercase text-win"><CheckCircle2 size={16} /> Valid</motion.p>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">{matched}/{game.wordLength} letters locked on target</p>
      </div>

      {active && (
        <form onSubmit={submit} className="panel mx-auto p-4">
          <motion.div animate={shakeCtl}>
            <label htmlFor="word" className={`heading mb-3 block text-center text-sm ${canPlay ? 'text-primary' : 'text-muted'}`}>{status}</label>
            <div className="relative" onClick={() => inputRef.current?.focus()}>
              <div className="flex justify-center gap-1.5" aria-hidden>
                {Array.from({ length: game.wordLength }).map((_, i) => {
                  const ch = draft[i];
                  const changed = ch !== undefined && ch !== current[i];
                  return (
                    <span key={i} className={`relative flex h-12 w-10 items-center justify-center rounded-lg border-2 font-mono text-2xl font-bold uppercase transition sm:w-12 ${ch ? (changed ? 'border-primary bg-primary/20 shadow-[0_0_14px_rgb(79_140_255/0.55)]' : 'border-line bg-raised') : i === draft.length && canPlay ? 'border-primary' : 'border-line'} ${!canPlay ? 'opacity-50' : ''}`}>
                      {ch ?? <span className="text-muted/35">{current[i]}</span>}
                    </span>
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
          <div className="mt-2 min-h-5 text-center text-sm" role="alert">
            {error ? <span className="text-defeat">{error}</span>
              : shape === true ? <span className="text-win">One letter changed — submit it!</span>
              : shape === false ? <span className="text-gold">Change exactly one letter of {current.toUpperCase()}.</span> : null}
          </div>
          <button type="submit" disabled={!canPlay || busy || draft.length !== game.wordLength} className="btn btn-primary mx-auto mt-1 flex !px-10">
            Climb <ArrowRight size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
