'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, Gamepad2, Play, Plus, Share2, Sparkles, Swords, Users } from 'lucide-react';
import type { Challenge, Difficulty, GameMode, RoomState } from '@/lib/types';
import type { StartOptions } from '@/lib/useRoom';
import { api } from '@/lib/api';
import { GAME_INFO } from '@/lib/games';

const LENGTHS = [3, 4, 5, 6];
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard'];

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap justify-center rounded-xl border border-line bg-background/70 p-1">
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} onClick={() => onChange(o.v)}
          className={`rounded-lg px-3 py-1.5 font-display text-sm font-bold uppercase transition ${o.v === value ? 'bg-primary text-white shadow shadow-primary/40' : 'text-muted hover:text-foreground'}`}>{o.label}</button>
      ))}
    </div>
  );
}

type Result = Promise<{ ok: boolean; error?: { message: string } }>;

export function Lobby({ state, token, online, onStart, onStartMatch, onReady, onRematch, hasLastGame }: {
  state: RoomState; token: string; online: Record<string, boolean>;
  onStart: (o: StartOptions) => Result; onStartMatch: (gameType: 'KNOW_ME' | 'UNO', options: object) => Result;
  onReady: (ready: boolean) => Result; onRematch: () => Result; hasLastGame: boolean;
}) {
  const { room } = state;
  const [mode, setMode] = useState<GameMode>(room.mode);
  const [len, setLen] = useState(room.settings.wordLength);
  const [diff, setDiff] = useState<Difficulty>(room.settings.difficulty);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pack, setPack] = useState<'couple' | 'friends'>(state.match?.type === 'KNOW_ME' ? state.match.data.pack : 'couple');
  const link = typeof window !== 'undefined' ? `${window.location.origin}/?join=${room.code}` : '';
  const info = GAME_INFO[room.gameType];
  const Icon = info.icon;

  async function run(p: () => Result) {
    setBusy(true); setErr('');
    const r = await p();
    setBusy(false);
    if (!r.ok) setErr(r.error?.message ?? 'Something went wrong');
  }
  const start = () => run(() => room.gameType === 'WORD_LADDER'
    ? onStart({ gameMode: mode, wordLength: len, difficulty: diff })
    : onStartMatch(room.gameType as 'KNOW_ME' | 'UNO', room.gameType === 'KNOW_ME' ? { pack } : {}));
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: 'Closer', text: `Face me at ${info.title} on Closer! Room ${room.code}`, url: link }); return; } catch { /* cancelled */ } }
    void copy();
  }

  const banner = (
    <div className={`flex items-center gap-3 rounded-t-2xl bg-gradient-to-r p-4 text-white ${info.accent}`}>
      <Icon size={26} />
      <div className="min-w-0 flex-1"><p className="eyebrow !text-[9px] !text-white/80">Selected game</p><p className="heading text-lg leading-tight sm:text-xl">{info.title}</p></div>
      <span className="chip hidden bg-black/35 sm:inline-flex">Private lobby</span>
    </div>
  );

  if (!room.guest) {
    return (
      <div className="panel overflow-hidden text-center">
        {banner}
        <div className="p-6">
          <h2 className="heading animate-pulse text-xl">Waiting for an opponent…</h2>
          <p className="mt-1 text-sm text-muted">Send this invitation code or link. They can join from any device.</p>
          <p className="my-5 font-mono text-4xl font-extrabold tracking-[0.25em] text-primary drop-shadow-[0_0_20px_rgb(79_140_255/0.6)] sm:text-5xl" aria-label={`Room code ${room.code.split('').join(' ')}`}>{room.code}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={copy} className="btn btn-ghost">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied!' : 'Copy invite link'}</button>
            <button onClick={share} className="btn btn-primary"><Share2 size={16} /> Share</button>
          </div>
        </div>
      </div>
    );
  }

  const me = state.you;
  const opponent = room.host.id === me ? room.guest : room.host;
  const iAmReady = room.ready.includes(me);
  const theyAreReady = room.ready.includes(opponent.id);
  const bothReady = iAmReady && theyAreReady;
  const theyVoted = room.rematchVotes.includes(opponent.id);
  const iVoted = room.rematchVotes.includes(me);

  return (
    <div className="space-y-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="panel overflow-hidden">
        {banner}
        <div className="space-y-4 p-4 text-center sm:p-5">
          <ul className="mx-auto max-w-md space-y-1 text-sm text-muted">{info.rules.map((r) => <li key={r}>{r}</li>)}</ul>

          {room.gameType === 'WORD_LADDER' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {([['COMPETITIVE', 'Head to head', 'Race on separate ladders. First to the target wins.', Swords], ['TURN_BASED', 'Co-op', 'Take turns on one ladder and beat it as a team.', Users]] as const).map(([m, title, desc, MIcon]) => (
                  <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
                    className={`rounded-xl border p-3 text-left transition hover:-translate-y-0.5 ${mode === m ? 'border-primary bg-primary/15 shadow-lg shadow-primary/20' : 'border-line hover:border-primary/60'}`}>
                    <span className="heading mb-1 flex items-center gap-2"><MIcon size={18} className="text-primary" /> {title}</span>
                    <span className="text-sm text-muted">{desc}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Seg label="Word length" value={len} onChange={setLen} options={LENGTHS.map((n) => ({ v: n, label: `${n} letters` }))} />
                <Seg label="Difficulty" value={diff} onChange={setDiff} options={DIFFS.map((d) => ({ v: d, label: d }))} />
              </div>
            </>
          )}
          {room.gameType === 'KNOW_ME' && <Seg label="Question pack" value={pack} onChange={setPack} options={[{ v: 'couple', label: 'Couple' }, { v: 'friends', label: 'Friends' }]} />}

          <p className="font-display text-sm font-semibold" role="status">
            {bothReady ? <span className="text-win">Both players ready — launch the match!</span>
              : theyAreReady ? <span className="text-primary">{opponent.displayName} is ready. Are you?</span>
              : iAmReady ? <span className="text-muted">Waiting for {opponent.displayName} to ready up{online[opponent.id] ? '…' : ' (offline)'}</span>
              : <span className="text-muted">Ready up when you are set.</span>}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button onClick={() => run(() => onReady(!iAmReady))} aria-pressed={iAmReady} className={`btn !py-3 ${iAmReady ? 'bg-win text-background' : 'btn-ghost'}`}><CheckCircle2 size={18} /> {iAmReady ? 'Ready!' : 'Ready up'}</button>
            <button disabled={busy} onClick={start} className={`btn btn-primary !px-10 !py-3 text-lg ${bothReady ? 'turn-glow' : ''}`}><Gamepad2 /> {busy ? 'Starting…' : 'Start match'}</button>
          </div>
          {hasLastGame && (
            <button disabled={iVoted} onClick={() => run(onRematch)} className="text-sm font-medium text-primary underline-offset-2 hover:underline disabled:text-muted">
              {iVoted ? 'Rematch requested — waiting…' : theyVoted ? `Accept ${opponent.displayName}'s rematch` : 'Or request a rematch of the last game'}
            </button>
          )}
          {err && <p className="text-sm text-defeat" role="alert">{err}</p>}
        </div>
      </motion.div>

      {room.gameType === 'WORD_LADDER' && <Challenges state={state} token={token} onPlay={(c) => run(() => onStart({ gameMode: mode, challengeId: c.id }))} />}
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
    <section className="panel p-4">
      <div className="flex items-center justify-between">
        <h3 className="heading flex items-center gap-2"><Sparkles size={16} className="text-gold" /> Custom challenges</h3>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-primary hover:bg-primary/10"><Plus size={14} /> Create</button>
      </div>
      {open && (
        <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
          <input value={s} onChange={(e) => setS(e.target.value.replace(/[^a-zA-Z]/g, ''))} placeholder="start word" maxLength={6} required className="field" aria-label="Start word" />
          <input value={t} onChange={(e) => setT(e.target.value.replace(/[^a-zA-Z]/g, ''))} placeholder="target word" maxLength={6} required className="field" aria-label="Target word" />
          <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="theme (optional)" maxLength={60} className="field" aria-label="Theme" />
          <button disabled={busy} className="btn btn-primary">{busy ? '…' : 'Add'}</button>
          {err && <p className="text-sm text-defeat sm:col-span-4" role="alert">{err}</p>}
        </form>
      )}
      <ul className="mt-3 space-y-2">
        {state.challenges.length === 0 && <li className="text-sm text-muted">No pending challenges. Set a puzzle for your opponent — we check it is solvable.</li>}
        {state.challenges.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-background/60 px-3 py-2">
            <span className="min-w-0 text-sm"><b className="font-mono uppercase">{c.startWord}</b> → <b className="font-mono uppercase text-win">{c.targetWord}</b>{c.theme && <span className="ml-2 text-muted">· {c.theme}</span>}<span className="ml-2 text-xs text-muted">by {nameOf(c.createdBy)} · {c.optimalMoves} moves</span></span>
            <button onClick={() => onPlay(c)} className="btn btn-ghost shrink-0 !px-3 !py-1 text-sm"><Play size={13} /> Play</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
