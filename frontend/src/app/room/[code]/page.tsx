'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { Check, Copy, Home, LogOut, WifiOff } from 'lucide-react';
import { getSession } from '@/lib/api';
import type { Session } from '@/lib/types';
import { useRoom } from '@/lib/useRoom';
import { Lobby } from '@/components/Lobby';
import { GameBoard } from '@/components/GameBoard';
import { KnowMeBoard } from '@/components/games/KnowMeBoard';
import { UnoBoard } from '@/components/games/UnoBoard';
import { GAME_INFO } from '@/lib/games';
import { ResultOverlay } from '@/components/ResultOverlay';
import { StatsPanel } from '@/components/StatsPanel';
import { LoveNotes } from '@/components/LoveNotes';
import { HeartBurst, Toasts } from '@/components/Toasts';

export default function RoomPage() {
  const { code: raw } = useParams<{ code: string }>();
  const code = String(raw).toUpperCase();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const [dismissedGame, setDismissedGame] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace(`/?join=${code}`); return; }
    setSession(s); setChecked(true);
  }, [code, router]);

  const room = useRoom(code, session?.token ?? null);
  const { state, connected, fatal } = room;

  if (!checked) return null;

  if (fatal) {
    return (
      <main className="mx-auto flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-bold">{fatal.code === 'ROOM_FULL' ? 'This room is full' : fatal.code === 'NOT_FOUND' ? "We can't find that room" : 'Something went wrong'}</h1>
        <p className="max-w-sm text-muted">{fatal.code === 'ROOM_FULL' ? 'Two players are already in this room.' : fatal.code === 'NOT_FOUND' ? 'Check the code, or ask your partner for a fresh link. Rooms nobody joins expire after a couple of hours.' : fatal.message}</p>
        <button onClick={() => router.push('/')} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 font-semibold text-white"><Home size={16} /> Back home</button>
      </main>
    );
  }
  if (!state || !session) {
    return <main className="flex flex-1 items-center justify-center text-muted" role="status">Connecting to room {code}…</main>;
  }

  const me = state.you;
  const { room: r, game, match } = state;
  const players = [r.host, ...(r.guest ? [r.guest] : [])];
  const partner = players.find((p) => p.id !== me) ?? null;
  const meUser = players.find((p) => p.id === me)!;
  const presence = state.presence ?? {};
  const active = game?.status === 'ACTIVE';
  const finished = !!game && game.status !== 'ACTIVE';
  const showResult = finished && dismissedGame !== game!.id;

  const showMatch = !!match && !!partner && (match.status === 'ACTIVE' || dismissedGame !== match.id);

  async function leave() {
    if (!confirm(active || match?.status === 'ACTIVE' ? 'Leave the room? Your current game will end.' : 'Leave this room?')) return;
    await room.leave();
    router.push('/');
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/?join=${r.code}`); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ }
  }

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
      <Toasts toasts={room.toasts} />
      <HeartBurst burst={room.loveBurst} />
      {!connected && (
        <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-amber-400 py-1.5 text-sm font-semibold text-amber-950" role="alert"><WifiOff size={14} /> Connection lost — reconnecting…</div>
      )}

      <header className="mb-5 flex items-center justify-between gap-3">
        <button onClick={() => router.push('/')} className="inline-flex items-center gap-2 font-bold" aria-label="Home"><span className="text-rose-500">♥</span> Closer</button>
        <span className={`hidden truncate rounded-full bg-gradient-to-r px-3 py-1 text-xs font-semibold text-white sm:inline-block ${GAME_INFO[r.gameType].accent}`}>{GAME_INFO[r.gameType].title}</span>
        <div className="flex items-center gap-2">
          <button onClick={copyCode} className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-1.5 font-mono text-sm font-bold tracking-widest" title="Copy invite link" aria-label={`Room code ${r.code}, copy invite link`}>
            {r.code} {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} className="text-muted" />}
          </button>
          <button onClick={leave} className="rounded-lg p-2 text-muted hover:bg-black/5" aria-label="Leave room" title="Leave room"><LogOut size={18} /></button>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <main>
          {showMatch && match?.type === 'KNOW_ME' && partner ? (
            <KnowMeBoard
              key={match.id} match={match} me={me} partner={partner} partnerOnline={!!presence[partner.id]}
              onChoose={(round, choice) => room.matchAction(match.id, { round, choice })}
              onPlayAgain={(pack) => room.startMatch('KNOW_ME', { pack })}
              onClose={() => setDismissedGame(match.id)}
            />
          ) : showMatch && match?.type === 'UNO' && partner ? (
            <UnoBoard
              key={match.id} match={match} me={me} partner={partner} partnerOnline={!!presence[partner.id]}
              onAction={(action) => room.matchAction(match.id, action)}
              onPlayAgain={() => room.startMatch('UNO', {})}
              onClose={() => setDismissedGame(match.id)}
            />
          ) : active && game && partner ? (
            <GameBoard
              key={game.id} game={game} me={me} me_user={meUser} partner={partner}
              partnerOnline={!!presence[partner.id]} partnerTyping={room.partnerTyping}
              onSubmit={room.submitWord} onTyping={room.sendTyping}
            />
          ) : (
            <Lobby state={state} token={session.token} onStart={room.startGame} onStartMatch={room.startMatch} onRematch={() => void room.requestRematch()} hasLastGame={finished} />
          )}
        </main>
        <aside className="space-y-4">
          <StatsPanel showLadderStats={r.gameType === 'WORD_LADDER'} record={state.record} players={players} stats={state.stats} me={me} presence={presence} />
          <LoveNotes notes={state.notes} me={me} partnerName={partner?.displayName ?? ''} disabled={!partner} onSend={room.sendNote} />
        </aside>
      </div>

      <AnimatePresence>
        {showResult && game && (
          <ResultOverlay key={game.id} game={game} me={me} players={players} rematchVotes={r.rematchVotes}
            onRematch={() => void room.requestRematch()} onClose={() => setDismissedGame(game.id)} />
        )}
      </AnimatePresence>
    </div>
  );
}
