'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Heart, LogIn, Plus, Swords, Users } from 'lucide-react';
import { ApiError, api, clearSession, getLastSession, getSession, saveSession } from '@/lib/api';
import type { GameMode, RoomGameType, Session } from '@/lib/types';
import { GAME_INFO } from '@/lib/games';
import { Avatar, AVATARS } from '@/components/Avatar';

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [last, setLast] = useState<Session | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('heart');
  const [game, setGame] = useState<RoomGameType | null>(null);
  const invite = (params.get('join') ?? '').toUpperCase();
  const [mode, setMode] = useState<GameMode>('TURN_BASED');
  const [code, setCode] = useState((params.get('join') ?? '').toUpperCase().slice(0, 6));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<{ roomCode: string; status: string; gameType: RoomGameType }[]>([]);

  useEffect(() => {
    const s = getSession();
    setSession(s); setLast(getLastSession());
    try { setName(localStorage.getItem('lol.name') ?? ''); } catch { /* noop */ }
    setReady(true);
    if (s) api<{ rooms: { roomCode: string; status: string; gameType: RoomGameType }[] }>('/rooms/mine', { token: s.token }).then((r) => setMine(r.rooms)).catch((e) => {
      if (e instanceof ApiError && e.status === 401) { clearSession(); setSession(null); }
    });
  }, []);

  async function makeGuest(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api<Session>('/auth/guest', { body: { displayName: name.trim(), avatar } });
      saveSession(r); setSession(r);
      try { localStorage.setItem('lol.name', name.trim()); } catch { /* noop */ }
      if (code.length === 6) router.push(`/room/${code}`);
    } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }
  async function create() {
    if (!session) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ roomCode: string }>('/rooms', { token: session.token, body: { gameType: game, gameMode: mode } });
      router.push(`/room/${r.roomCode}`);
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !game) return;
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return setErr('Room codes are 6 letters/numbers.');
    setBusy(true); setErr('');
    try {
      await api('/rooms/check', { token: session.token, body: { roomCode: code, gameType: game } });
      router.push(`/room/${code}`);
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }

  if (!ready) return null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500 text-white shadow-lg shadow-rose-500/30"><Heart fill="currentColor" size={30} /></div>
        <h1 className="text-4xl font-extrabold tracking-tight">Closer</h1>
        <p className="mt-2 text-muted">Games that bring you <b>closer</b>, wherever you are. For long-distance couples and friends.</p>
      </motion.div>

      <div className="mt-8 space-y-4 rounded-3xl border border-line bg-card p-6 shadow-sm">
        {!session ? (
          <form onSubmit={makeGuest} className="space-y-4">
            {last && (
              <button type="button" onClick={() => { saveSession(last); setSession(last); if (code.length === 6) router.push(`/room/${code}`); }}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-rose-200 bg-rose-50 p-3 text-left transition hover:border-rose-400 dark:border-rose-900 dark:bg-rose-950/40">
                <Avatar name={last.user.displayName} avatar={last.user.avatar} />
                <span className="flex-1"><span className="block text-xs text-muted">Welcome back</span><b>Continue as {last.user.displayName}</b></span>
                <ArrowRight size={18} />
              </button>
            )}
            <div>
              <label htmlFor="name" className="mb-1 block text-sm font-medium">{last ? 'Or play as someone new' : "What should your partner call you?"}</label>
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} required placeholder="Your name" autoComplete="nickname"
                className="w-full rounded-xl border border-line bg-transparent px-4 py-3 text-lg outline-none focus:ring-2 focus:ring-rose-400" />
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Pick an avatar</legend>
              <div className="flex flex-wrap gap-2">
                {Object.keys(AVATARS).map((a) => (
                  <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={a}
                    className={`rounded-full p-0.5 ring-2 transition ${avatar === a ? 'ring-rose-500' : 'ring-transparent hover:ring-rose-200'}`}><Avatar name={a} avatar={a} size={38} /></button>
                ))}
              </div>
            </fieldset>
            <button disabled={busy || !name.trim()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-lg font-bold text-white transition hover:bg-rose-600 disabled:opacity-50">
              {code.length === 6 ? `Join room ${code}` : 'Let’s play'} <ArrowRight size={18} />
            </button>
          </form>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Avatar name={session.user.displayName} avatar={session.user.avatar} size={44} />
              <div className="flex-1"><p className="text-xs text-muted">Playing as</p><p className="font-bold">{session.user.displayName}</p></div>
              <button onClick={() => { clearSession(); setSession(null); }} className="text-sm text-muted underline-offset-2 hover:underline">Not you?</button>
            </div>

            {mine.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-medium">Your rooms</p>
                <div className="flex flex-wrap gap-2">
                  {mine.map((r) => <button key={r.roomCode} onClick={() => router.push(`/room/${r.roomCode}`)} className="rounded-lg border border-line px-3 py-1.5 font-mono text-sm font-bold tracking-widest hover:bg-rose-50 dark:hover:bg-rose-950">{r.roomCode}<span className="ml-2 font-sans text-xs font-normal tracking-normal text-muted">{GAME_INFO[r.gameType].title} · {r.status === 'WAITING' ? 'waiting' : 'in play'}</span></button>)}
                </div>
              </div>
            )}

            {/^[A-HJ-NP-Z2-9]{6}$/.test(invite) && (
              <button onClick={() => router.push(`/room/${invite}`)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 font-bold text-white hover:bg-rose-600">
                Join your invite: room {invite} <ArrowRight size={18} />
              </button>
            )}

            {!game ? (
              <div>
                <h2 className="mb-2 font-semibold">Choose a game</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(Object.keys(GAME_INFO) as RoomGameType[]).map((id) => {
                    const { title, desc, icon: Icon, accent } = GAME_INFO[id];
                    return (
                      <button key={id} onClick={() => { setGame(id); setErr(''); }} className="flex items-center gap-3 rounded-2xl border-2 border-line p-4 text-left transition hover:-translate-y-0.5 hover:border-rose-400 sm:flex-col sm:text-center">
                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow ${accent}`}><Icon size={24} /></span>
                        <span>
                          <span className="block font-semibold leading-tight">{title}</span>
                          <span className="text-xs text-muted">{desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold">{GAME_INFO[game].title}</h2>
                  <button onClick={() => { setGame(null); setErr(''); }} className="inline-flex shrink-0 items-center gap-1 text-sm text-muted hover:underline"><ArrowLeft size={14} /> Change game</button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col rounded-2xl border border-line p-4">
                    <h3 className="mb-2 flex items-center gap-2 font-semibold"><Plus size={16} /> Create a room</h3>
                    {game === 'WORD_LADDER' && (
                      <div className="mb-3 flex gap-1 rounded-xl bg-black/[0.04] p-1 dark:bg-white/5" role="radiogroup" aria-label="Game mode">
                        {([['TURN_BASED', 'Together', Users], ['COMPETITIVE', 'Race', Swords]] as const).map(([m, l, Icon]) => (
                          <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-sm font-medium ${mode === m ? 'bg-rose-500 text-white' : 'text-muted'}`}><Icon size={14} />{l}</button>
                        ))}
                      </div>
                    )}
                    <button onClick={create} disabled={busy} className="mt-auto w-full rounded-xl bg-rose-500 py-2.5 font-semibold text-white hover:bg-rose-600 disabled:opacity-50">Create</button>
                  </div>
                  <form onSubmit={join} className="rounded-2xl border border-line p-4">
                    <h3 className="mb-2 flex items-center gap-2 font-semibold"><LogIn size={16} /> Join your partner</h3>
                    <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ROOM CODE" aria-label="Room code"
                      className="mb-3 w-full rounded-xl border border-line bg-transparent px-3 py-2 text-center font-mono text-lg font-bold uppercase tracking-[0.3em] outline-none focus:ring-2 focus:ring-rose-400" />
                    <button disabled={busy} className="w-full rounded-xl border-2 border-rose-500 py-2 disabled:opacity-50 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950">Join</button>
                  </form>
                </div>
              </>
            )}
          </>
        )}
        {err && <p className="text-center text-sm text-red-600" role="alert">{err}</p>}
      </div>
      <p className="mt-6 text-center text-xs text-muted">Every move is checked by the server, so games are always fair.</p>
    </main>
  );
}

export default function Page() {
  return <Suspense><Home /></Suspense>;
}
