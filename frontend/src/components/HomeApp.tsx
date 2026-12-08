'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Flame, LogIn, Lock, Medal, Plus, Swords, Users } from 'lucide-react';
import { ApiError, api, clearSession, getLastSession, getSession, saveSession } from '@/lib/api';
import type { GameMode, Profile, RoomGameType, Session } from '@/lib/types';
import { GAME_INFO } from '@/lib/games';
import { clock } from '@/lib/format';
import { Avatar, AVATARS } from '@/components/Avatar';
import { CountUp, Logo, SoundToggle, Spinner } from '@/components/ui';

type MyRoom = { roomCode: string; status: string; gameType: RoomGameType };

function ProfilePanel({ session, profile, onSwitch }: { session: Session; profile: Profile | null; onSwitch: () => void }) {
  const t = profile?.totals;
  const unlocked = profile?.achievements.filter((a) => a.unlockedAt).length ?? 0;
  return (
    <aside className="space-y-4">
      <section className="panel p-4" aria-label="Your profile">
        <div className="flex items-center gap-3">
          <Avatar name={session.user.displayName} avatar={session.user.avatar} size={56} ring="primary" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow !text-[9px]">Player</p>
            <p className="heading truncate text-xl">{session.user.displayName}</p>
            <button onClick={onSwitch} className="text-xs text-muted underline-offset-2 hover:text-primary hover:underline">Not you?</button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-4 gap-2 text-center lg:grid-cols-2">
          {([['Wins', t?.wins, '', 'text-gold'], ['Matches', t?.matches, '', ''], ['Win rate', t?.winPct, '%', 'text-primary'], ['Streak', t?.streak, '', 'text-secondary']] as const).map(([label, v, suffix, cls]) => (
            <div key={label} className="rounded-xl bg-background/60 py-2">
              <dd className={`font-display text-2xl font-bold tabular-nums ${cls}`}>{v === undefined ? '–' : <><CountUp value={v} />{suffix}</>}</dd>
              <dt className="eyebrow !text-[9px]">{label}</dt>
            </div>
          ))}
        </dl>
        {t && t.bestStreak > 1 && <p className="mt-2 flex items-center justify-center gap-1 text-xs text-muted"><Flame size={12} className="text-gold" /> Best streak {t.bestStreak}</p>}
      </section>

      {profile && (
        <section className="panel p-4">
          <h2 className="eyebrow mb-3 flex items-center gap-2"><Medal size={14} className="text-gold" /> Achievements {unlocked}/{profile.achievements.length}</h2>
          <ul className="grid grid-cols-2 gap-2">
            {profile.achievements.map((a) => (
              <li key={a.id} title={a.desc} className={`rounded-lg border px-2 py-1.5 ${a.unlockedAt ? 'border-gold/70 bg-gold/10' : 'border-line opacity-55'}`}>
                <p className="flex items-center gap-1 font-display text-xs font-bold">{a.unlockedAt ? <Medal size={12} className="shrink-0 text-gold" /> : <Lock size={11} className="shrink-0" />}<span className="truncate">{a.title}</span></p>
                <p className="text-[10px] leading-tight text-muted">{a.desc}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {profile && profile.recent.length > 0 && (
        <section className="panel p-4">
          <h2 className="eyebrow mb-2">Recent matches</h2>
          <ul className="space-y-1.5 text-xs">
            {profile.recent.map((m) => {
              const tag = m.outcome === 'COOP' ? ['CO-OP', 'bg-secondary text-white'] : m.outcome === 'DRAW' ? ['DRAW', 'bg-raised'] : m.winnerId === session.user.id ? ['WIN', 'bg-gold text-background'] : ['LOSS', 'bg-defeat text-white'];
              return (
                <li key={m.id} className="flex items-center gap-2">
                  <span className={`chip w-14 justify-center ${tag[1]}`}>{tag[0]}</span>
                  <span className="min-w-0 flex-1 truncate">{GAME_INFO[m.kind].title}</span>
                  <span className="tabular-nums text-muted">{clock(m.durationMs)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}

export function HomeApp() {
  const router = useRouter();
  const params = useSearchParams();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [last, setLast] = useState<Session | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('heart');
  // game pages link here with ?game=… so their Play button lands on that game
  const wanted = params.get('game') as RoomGameType | null;
  const [game, setGame] = useState<RoomGameType | null>(wanted && Object.hasOwn(GAME_INFO, wanted) ? wanted : null);
  const invite = (params.get('join') ?? '').toUpperCase();
  const [mode, setMode] = useState<GameMode>('COMPETITIVE');
  const [code, setCode] = useState((params.get('join') ?? '').toUpperCase().slice(0, 6));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<MyRoom[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    setSession(getSession()); setLast(getLastSession());
    try { setName(localStorage.getItem('lol.name') ?? ''); } catch { /* noop */ }
    setReady(true);
  }, []);

  useEffect(() => {
    setMine([]); setProfile(null);
    if (!session) return;
    let live = true;
    const expired = (e: unknown) => { if (live && e instanceof ApiError && e.status === 401) { clearSession(); setSession(null); } };
    api<{ rooms: MyRoom[] }>('/rooms/mine', { token: session.token }).then((r) => live && setMine(r.rooms)).catch(expired);
    api<Profile>('/profile', { token: session.token }).then((p) => live && setProfile(p)).catch(expired);
    return () => { live = false; };
  }, [session]);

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

  if (!ready) return <Spinner label="Loading arena" />;

  const error = err && <p className="mt-3 text-center text-sm text-defeat" role="alert">{err}</p>;

  if (!session) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <Logo />
          <h2 className="heading mt-4 text-4xl italic leading-tight">Enter the <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">arena</span></h2>
          <p className="mt-2 text-muted">{game ? `Pick a nickname to play ${GAME_INFO[game].title} with a friend.` : 'Private two-player matches. Real opponents, live scores, one winner.'}</p>
        </motion.div>
        <form onSubmit={makeGuest} className="panel mt-6 space-y-4 p-5">
          {last && (
            <button type="button" onClick={() => { saveSession(last); setSession(last); if (code.length === 6) router.push(`/room/${code}`); }}
              className="flex w-full items-center gap-3 rounded-xl border border-primary/60 bg-primary/10 p-3 text-left transition hover:border-primary">
              <Avatar name={last.user.displayName} avatar={last.user.avatar} />
              <span className="flex-1"><span className="eyebrow block !text-[9px]">Welcome back</span><b>Continue as {last.user.displayName}</b></span>
              <ArrowRight size={18} />
            </button>
          )}
          <div>
            <label htmlFor="name" className="eyebrow mb-1 block">{last ? 'Or create a new player' : 'Your nickname'}</label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} required placeholder="Nickname" autoComplete="nickname" className="field text-lg" />
          </div>
          <fieldset>
            <legend className="eyebrow mb-2">Pick an avatar</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(AVATARS).map(([a, { label }]) => (
                <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={label}
                  className={`rounded-xl p-0.5 ring-2 transition hover:-translate-y-0.5 ${avatar === a ? 'ring-primary' : 'ring-transparent'}`}><Avatar name={label} avatar={a} size={40} /></button>
              ))}
            </div>
          </fieldset>
          <button disabled={busy || !name.trim()} className="btn btn-primary w-full !py-3 text-lg">
            {code.length === 6 ? `Join room ${code}` : 'Enter arena'} <ArrowRight size={18} />
          </button>
        </form>
        {error}
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
      <header className="mb-5 flex items-center justify-between"><Logo /><SoundToggle /></header>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* on phones the games come first, the profile follows */}
        <div className="order-2 lg:order-1"><ProfilePanel session={session} profile={profile} onSwitch={() => { clearSession(); setSession(null); setGame(null); }} /></div>

        <div className="order-1 min-w-0 space-y-5 lg:order-2">
          {/^[A-HJ-NP-Z2-9]{6}$/.test(invite) && (
            <button onClick={() => router.push(`/room/${invite}`)} className="btn btn-primary turn-glow w-full !py-3">Join your invite: room {invite} <ArrowRight size={18} /></button>
          )}

          {mine.length > 0 && (
            <section>
              <h2 className="eyebrow mb-2">Your open rooms</h2>
              <div className="flex flex-wrap gap-2">
                {mine.map((r) => (
                  <button key={r.roomCode} onClick={() => router.push(`/room/${r.roomCode}`)} className="panel px-3 py-2 text-left transition hover:-translate-y-0.5 hover:border-primary">
                    <span className="font-mono text-sm font-bold tracking-widest">{r.roomCode}</span>
                    <span className="ml-2 text-xs text-muted">{GAME_INFO[r.gameType].title} · {r.status === 'WAITING' ? 'waiting' : 'in play'}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {!game ? (
            <section>
              <h2 className="heading mb-3 text-2xl italic">Choose a game</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {(Object.keys(GAME_INFO) as RoomGameType[]).map((id, i) => {
                  const g = GAME_INFO[id];
                  const Icon = g.icon;
                  return (
                    <motion.button key={id} data-testid={`game-${id}`} onClick={() => { setGame(id); setErr(''); }} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} whileHover={{ y: -6 }} whileTap={{ scale: 0.97 }}
                      className="panel group flex flex-col overflow-hidden text-left hover:border-primary hover:shadow-primary/25">
                      <span className={`relative flex h-28 items-center justify-center gap-1.5 bg-gradient-to-br ${g.accent}`} aria-hidden>
                        {g.art.map((c, n) => <span key={n} className="flex h-11 w-9 items-center justify-center rounded-md bg-white/95 font-display text-lg font-bold text-background shadow-lg transition group-hover:-translate-y-1" style={{ rotate: `${(n - 1.5) * 6}deg`, transitionDelay: `${n * 40}ms` }}>{c}</span>)}
                        <Icon className="absolute right-3 top-3 text-white/80" size={20} />
                      </span>
                      <span className="flex flex-1 flex-col gap-2 p-4">
                        <span className="heading text-lg leading-tight">{g.title}</span>
                        <span className="text-sm text-muted">{g.desc}</span>
                        <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                          <span className="chip bg-raised"><Users size={11} /> 2 players · live</span>
                          <span className="chip bg-raised">{g.modes}</span>
                          <span className="chip bg-raised">{g.difficulty}</span>
                        </span>
                        <span className="btn btn-primary mt-2 !py-2">Play <ArrowRight size={16} /></span>
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          ) : (
            <motion.section key={game} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              <div className={`panel flex items-center justify-between gap-3 bg-gradient-to-r p-4 ${GAME_INFO[game].accent}`}>
                <h2 className="heading text-2xl italic text-white">{GAME_INFO[game].title}</h2>
                <button onClick={() => { setGame(null); setErr(''); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/30 px-3 py-1.5 text-sm text-white hover:bg-black/50"><ArrowLeft size={14} /> Change game</button>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-muted">{GAME_INFO[game].rules.map((r) => <li key={r}>▸ {r}</li>)}</ul>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="panel flex flex-col p-4">
                  <h2 className="heading mb-3 flex items-center gap-2"><Plus size={16} className="text-primary" /> Create a room</h2>
                  {game === 'WORD_LADDER' && (
                    <div className="mb-3 flex gap-1 rounded-xl bg-background/70 p-1" role="radiogroup" aria-label="Game mode">
                      {([['COMPETITIVE', 'Race', Swords], ['TURN_BASED', 'Co-op', Users]] as const).map(([m, l, Icon]) => (
                        <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 font-display text-sm font-bold uppercase ${mode === m ? 'bg-primary text-white' : 'text-muted'}`}><Icon size={14} />{l}</button>
                      ))}
                    </div>
                  )}
                  <button onClick={create} disabled={busy} className="btn btn-primary mt-auto w-full">Create private room</button>
                </div>
                <form onSubmit={join} className="panel p-4">
                  <h2 className="heading mb-3 flex items-center gap-2"><LogIn size={16} className="text-secondary" /> Join with a code</h2>
                  <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ROOM CODE" aria-label="Room code" className="field mb-3 text-center font-mono text-lg font-bold uppercase tracking-[0.3em]" />
                  <button disabled={busy} className="btn btn-ghost w-full">Join match</button>
                </form>
              </div>
            </motion.section>
          )}
          {error}
        </div>
      </div>
    </main>
  );
}
