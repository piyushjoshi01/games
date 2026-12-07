'use client';
import { useState } from 'react';
import { Check, Copy, Gamepad2, Heart, Share2, Sparkles, Swords, Users, Plus, MessageCircleQuestion, ArrowDownUp } from 'lucide-react';
import type { Challenge, Difficulty, GameMode, RoomState } from '@/lib/types';
import type { StartOptions } from '@/lib/useRoom';
import { api } from '@/lib/api';
import { Avatar } from './Avatar';

const LENGTHS = [3, 4, 5, 6];
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard'];

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-black/[0.03] p-1 dark:bg-white/5">
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} onClick={() => onChange(o.v)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${o.v === value ? 'bg-rose-500 text-white shadow' : 'text-muted hover:text-foreground'}`}>{o.label}</button>
      ))}
    </div>
  );
}

type Result = Promise<{ ok: boolean; error?: { message: string } }>;
type Picked = 'LADDER' | 'KNOW_ME';

export function Lobby({ state, token, onStart, onStartQuiz, onRematch, hasLastGame }: {
  state: RoomState; token: string; onStart: (o: StartOptions) => Result; onStartQuiz: (pack: 'couple' | 'friends') => Result; onRematch: () => void; hasLastGame: boolean;
}) {
  const { room, challenges } = state;
  const [mode, setMode] = useState<GameMode>(room.mode);
  const [len, setLen] = useState(room.settings.wordLength);
  const [diff, setDiff] = useState<Difficulty>(room.settings.difficulty);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState<Picked>(state.match ? 'KNOW_ME' : 'LADDER');
  const [pack, setPack] = useState<'couple' | 'friends'>(state.match?.data.pack ?? 'couple');
  const link = typeof window !== 'undefined' ? `${window.location.origin}/?join=${room.code}` : '';

  async function start(o: StartOptions) {
    setBusy(true); setErr('');
    const r = await onStart(o);
    setBusy(false);
    if (!r.ok) setErr(r.error?.message ?? 'Could not start');
  }
  async function startQuiz() {
    setBusy(true); setErr('');
    const r = await onStartQuiz(pack);
    setBusy(false);
    if (!r.ok) setErr(r.error?.message ?? 'Could not start');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: 'Closer', text: `Play with me on Closer! Room ${room.code}`, url: link }); return; } catch { /* cancelled */ } }
    void copy();
  }

  if (!room.guest) {
    return (
      <div className="rounded-3xl border border-line bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-rose-100 text-rose-500"><Heart fill="currentColor" /></div>
        <h2 className="text-xl font-bold">Waiting for your partner…</h2>
        <p className="mt-1 text-sm text-muted">Send them this code or link. They can join from any device, anywhere.</p>
        <p className="my-5 font-mono text-5xl font-extrabold tracking-[0.25em] text-rose-500" aria-label={`Room code ${room.code.split('').join(' ')}`}>{room.code}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button onClick={copy} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 font-medium hover:bg-black/5">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied!' : 'Copy invite link'}</button>
          <button onClick={share} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 font-medium text-white hover:bg-rose-600"><Share2 size={16} /> Share</button>
        </div>
      </div>
    );
  }

  const picker = (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Choose a game">
      {([['LADDER', 'Word Ladder', 'Climb from word to word', ArrowDownUp], ['KNOW_ME', 'How Well Do You Know Me?', 'Answer and guess', MessageCircleQuestion]] as const).map(([id, title, desc, Icon]) => (
        <button key={id} role="radio" aria-checked={picked === id} onClick={() => { setPicked(id); setErr(''); }}
          className={`rounded-2xl border-2 bg-card p-4 text-left shadow-sm transition ${picked === id ? 'border-rose-500' : 'border-line hover:border-rose-300'}`}>
          <Icon size={20} className="mb-1 text-rose-500" />
          <span className="block font-semibold leading-tight">{title}</span>
          <span className="text-xs text-muted">{desc}</span>
        </button>
      ))}
    </div>
  );

  if (picked === 'KNOW_ME') {
    return (
      <div className="space-y-5">
        {picker}
        <div className="rounded-3xl border border-line bg-card p-6 text-center shadow-sm">
          <h2 className="text-xl font-bold">How Well Do You Know Me?</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Six questions. One of you answers about yourself, the other guesses, and you both see the result. Take your time — it can wait until your partner is back.</p>
          <div className="my-4"><Seg label="Question pack" value={pack} onChange={setPack} options={[{ v: 'couple', label: 'Couple' }, { v: 'friends', label: 'Friends' }]} /></div>
          <button disabled={busy} onClick={startQuiz} className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-8 py-3 text-lg font-bold text-white shadow-lg shadow-rose-500/30 hover:bg-rose-600 disabled:opacity-60">
            <Gamepad2 /> {busy ? 'Starting…' : 'Start the quiz'}
          </button>
          {err && <p className="mt-2 text-sm text-red-600" role="alert">{err}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {picker}
      <div className="rounded-3xl border border-line bg-card p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-center gap-3">
          <Avatar name={room.host.displayName} avatar={room.host.avatar} size={48} />
          <Heart className="text-rose-500" fill="currentColor" />
          <Avatar name={room.guest.displayName} avatar={room.guest.avatar} size={48} />
        </div>
        <h2 className="text-center text-xl font-bold">{room.host.displayName} & {room.guest.displayName}</h2>
        <p className="mb-5 text-center text-sm text-muted">Pick how you want to play.</p>

        <div className="grid gap-3 sm:grid-cols-2">
          {([['TURN_BASED', 'Together', 'Take turns building one ladder. You both win when it reaches the goal.', Users], ['COMPETITIVE', 'Head to head', 'Race on separate ladders. First to the goal wins.', Swords]] as const).map(([m, title, desc, Icon]) => (
            <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
              className={`rounded-2xl border-2 p-4 text-left transition ${mode === m ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40' : 'border-line hover:border-rose-300'}`}>
              <span className="mb-1 flex items-center gap-2 font-semibold"><Icon size={18} className="text-rose-500" /> {title}</span>
              <span className="text-sm text-muted">{desc}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          <Seg label="Word length" value={len} onChange={setLen} options={LENGTHS.map((n) => ({ v: n, label: `${n} letters` }))} />
          <Seg label="Difficulty" value={diff} onChange={setDiff} options={DIFFS.map((d) => ({ v: d, label: d[0].toUpperCase() + d.slice(1) }))} />
        </div>

        <div className="mt-6 flex flex-col items-center gap-2">
          <button disabled={busy} onClick={() => start({ gameMode: mode, wordLength: len, difficulty: diff })}
            className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-8 py-3 text-lg font-bold text-white shadow-lg shadow-rose-500/30 transition hover:bg-rose-600 disabled:opacity-60">
            <Gamepad2 /> {busy ? 'Starting…' : 'Start a new game'}
          </button>
          {hasLastGame && <button onClick={onRematch} className="text-sm font-medium text-rose-600 underline-offset-2 hover:underline">or request a rematch of the last game</button>}
          {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        </div>
      </div>

      <Challenges state={state} token={token} onPlay={(c) => start({ gameMode: mode, challengeId: c.id })} />
    </div>
  );
}

function Challenges({ state, token, onPlay }: { state: RoomState; token: string; onPlay: (c: Challenge) => void }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(''); const [t, setT] = useState(''); const [theme, setTheme] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const nameOf = (id: string) => (state.room.host.id === id ? state.room.host : state.room.guest)?.displayName ?? '?';

  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await api(`/rooms/${state.room.code}/challenges`, { method: 'POST', token, body: { startWord: s.trim().toLowerCase(), targetWord: t.trim().toLowerCase(), theme: theme.trim() || undefined } });
      setS(''); setT(''); setTheme(''); setOpen(false);
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  return (
    <section className="rounded-3xl border border-line bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-semibold"><Sparkles size={16} className="text-amber-500" /> Challenges for each other</h3>
        <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"><Plus size={14} /> Create</button>
      </div>
      {open && (
        <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
          <input value={s} onChange={(e) => setS(e.target.value.replace(/[^a-zA-Z]/g, ''))} placeholder="start word" maxLength={6} required className="rounded-xl border border-line bg-transparent px-3 py-2 outline-none focus:ring-2 focus:ring-rose-400" aria-label="Start word" />
          <input value={t} onChange={(e) => setT(e.target.value.replace(/[^a-zA-Z]/g, ''))} placeholder="target word" maxLength={6} required className="rounded-xl border border-line bg-transparent px-3 py-2 outline-none focus:ring-2 focus:ring-rose-400" aria-label="Target word" />
          <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="theme (optional)" maxLength={60} className="rounded-xl border border-line bg-transparent px-3 py-2 outline-none focus:ring-2 focus:ring-rose-400" aria-label="Theme" />
          <button disabled={busy} className="rounded-xl bg-rose-500 px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? '…' : 'Add'}</button>
          {err && <p className="text-sm text-red-600 sm:col-span-4" role="alert">{err}</p>}
        </form>
      )}
      <ul className="mt-3 space-y-2">
        {state.challenges.length === 0 && <li className="text-sm text-muted">No pending challenges. Make a puzzle for your partner — we check it is solvable!</li>}
        {state.challenges.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-black/[0.03] px-3 py-2 dark:bg-white/5">
            <span className="min-w-0 text-sm"><b className="font-mono uppercase">{c.startWord}</b> → <b className="font-mono uppercase text-emerald-600">{c.targetWord}</b>{c.theme && <span className="ml-2 text-muted">· {c.theme}</span>}<span className="ml-2 text-xs text-muted">by {nameOf(c.createdBy)} · {c.optimalMoves} moves</span></span>
            <button onClick={() => onPlay(c)} className="shrink-0 rounded-lg bg-rose-500 px-3 py-1 text-sm font-medium text-white hover:bg-rose-600">Play</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
