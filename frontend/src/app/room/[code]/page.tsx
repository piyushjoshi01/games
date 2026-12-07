'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Check, Copy, Home, LogOut, Trophy, WifiOff } from 'lucide-react';
import { getSession } from '@/lib/api';
import type { PublicUser, RoomState, Session } from '@/lib/types';
import { useRoom } from '@/lib/useRoom';
import { GAME_INFO } from '@/lib/games';
import { Lobby } from '@/components/Lobby';
import { GameBoard } from '@/components/GameBoard';
import { KnowMeBoard, Reveal } from '@/components/games/KnowMeBoard';
import { UnoBoard } from '@/components/games/UnoBoard';
import { UnoCard } from '@/components/games/UnoCard';
import { MatchIntro } from '@/components/MatchIntro';
import { ResultScreen } from '@/components/ResultScreen';
import { Versus, type PlayerCardData } from '@/components/PlayerCard';
import { SeriesPanel } from '@/components/SeriesPanel';
import { Chat } from '@/components/Chat';
import { Toasts } from '@/components/Toasts';
import { WordRow } from '@/components/WordRow';
import { Logo, SoundToggle, Spinner } from '@/components/ui';

/** Per-player memory of finished matches, so the celebration plays once and a closed result stays closed. */
function useResultGate(userId: string | undefined, resultId: string | undefined) {
  const [gate, setGate] = useState<{ id: string; open: boolean; intro: boolean } | null>(null);
  const key = userId && resultId ? `closer.result.${userId}.${resultId}` : null;
  const read = () => { try { return localStorage.getItem(key!); } catch { return null; } };
  const write = (v: string) => { try { localStorage.setItem(key!, v); } catch { /* storage blocked */ } };

  if (key && gate?.id !== resultId) {
    const seen = read(); // decided once per match, during render
    setGate({ id: resultId!, open: seen !== 'closed', intro: seen === null });
  }
  const current = gate && gate.id === resultId ? gate : null;
  useEffect(() => { if (current?.open && key) write('seen'); }); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    open: !!current?.open,
    intro: !!current?.intro,
    close: () => { if (current) { write('closed'); setGate({ ...current, open: false }); } },
    reopen: () => { if (current) setGate({ ...current, open: true, intro: false }); },
  };
}

function playerCards(state: RoomState, presence: Record<string, boolean>, typing: boolean, showBoard: boolean) {
  const { room, game, match, result } = state;
  const players = [room.host, ...(room.guest ? [room.guest] : [])];
  const me = players.find((p) => p.id === state.you)!;
  const opponent = players.find((p) => p.id !== state.you) ?? null;
  const ladder = showBoard && game && room.gameType === 'WORD_LADDER' ? game : null;
  const coop = ladder ? ladder.mode === 'TURN_BASED' : false;

  // what each side has achieved so far in the match on screen
  const live = (p: PublicUser): { score?: number; scoreLabel?: string; progress?: number; progressLabel?: string; rank?: number; turn?: boolean; done?: boolean; thinking?: boolean } => {
    const mine = p.id === state.you;
    if (ladder) {
      const l = coop ? ladder.ladders[0] : ladder.ladders.find((x) => x.ownerId === p.id);
      if (!l) return {};
      const done = l.matched === ladder.wordLength;
      return {
        score: l.moveCount, scoreLabel: coop ? 'Team moves' : 'Moves', progress: l.matched / ladder.wordLength,
        progressLabel: `${l.matched}/${ladder.wordLength} letters on target`, rank: coop ? undefined : l.matched, done,
        turn: coop && ladder.status === 'ACTIVE' && ladder.currentTurn === p.id,
        thinking: !mine && typing && ladder.status === 'ACTIVE',
      };
    }
    if (showBoard && match?.type === 'UNO') {
      const cards = mine ? match.data.hand.length : match.data.opponentCount;
      return {
        score: cards, scoreLabel: cards === 1 ? 'Card' : 'Cards', progress: (7 - cards) / 7, progressLabel: cards === 0 ? 'Hand emptied' : cards === 1 ? 'One card left!' : `${cards} cards to shed`,
        rank: -cards, done: cards === 0, turn: match.status === 'ACTIVE' && match.data.turn === p.id,
      };
    }
    if (showBoard && match?.type === 'KNOW_ME') {
      const { revealed, totalRounds, round } = match.data;
      const score = match.scores[p.id] ?? 0;
      const chosen = mine ? round?.myChoice != null : !!round?.partnerHasChosen;
      return {
        score, scoreLabel: 'Correct', progress: (revealed.length + (chosen ? 1 : 0)) / totalRounds,
        progressLabel: !round ? 'Quiz complete' : chosen ? 'Answer locked in' : 'Deciding…', rank: score,
        done: !round, turn: !!round && !chosen && match.status === 'ACTIVE',
      };
    }
    return {};
  };

  const a = live(me);
  const b = opponent ? live(opponent) : {};
  const card = (p: PublicUser, d: typeof a, other: typeof a): PlayerCardData => {
    const winner = showBoard && !!result?.winnerId && result.winnerId === p.id;
    const inMatch = d.score !== undefined;
    return {
      user: p, isMe: p.id === state.you,
      online: p.id === state.you ? true : !!presence[p.id],
      totals: state.profiles[p.id], seriesWins: state.series.wins[p.id] ?? 0,
      score: d.score, scoreLabel: d.scoreLabel, progress: d.progress, progressLabel: d.progressLabel,
      leading: !result && d.rank !== undefined && other.rank !== undefined && d.rank > other.rank,
      status: winner ? 'winner' : inMatch ? (d.thinking ? 'thinking' : d.done ? 'done' : d.turn ? 'turn' : 'playing') : room.ready.includes(p.id) ? 'ready' : 'idle',
    };
  };
  return { me: card(me, a, b), opponent: opponent ? card(opponent, b, a) : null, coop };
}

export default function RoomPage() {
  const { code: raw } = useParams<{ code: string }>();
  const code = String(raw).toUpperCase();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace(`/?join=${code}`); return; }
    setSession(s); setChecked(true);
  }, [code, router]);

  const room = useRoom(code, session?.token ?? null);
  const { state, connected, fatal } = room;
  const gate = useResultGate(state?.you, state?.result?.id);

  if (!checked) return <Spinner label="Loading" />;

  if (fatal) {
    return (
      <main className="mx-auto flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="heading text-2xl">{fatal.code === 'ROOM_FULL' ? 'This room is full' : fatal.code === 'NOT_FOUND' ? "We can't find that room" : 'Something went wrong'}</h1>
        <p className="max-w-sm text-muted">{fatal.code === 'ROOM_FULL' ? 'Two players are already in this room.' : fatal.code === 'NOT_FOUND' ? 'Check the code, or ask your opponent for a fresh link. Rooms nobody joins expire after a couple of hours.' : fatal.message}</p>
        <button onClick={() => router.push('/')} className="btn btn-primary"><Home size={16} /> Back home</button>
      </main>
    );
  }
  if (!state || !session) return <Spinner label={`Connecting to room ${code}…`} />;

  const me = state.you;
  const { room: r, game, match, result } = state;
  const players = [r.host, ...(r.guest ? [r.guest] : [])];
  const partner = players.find((p) => p.id !== me) ?? null;
  const presence = state.presence ?? {};
  const current = game ?? match;
  const active = current?.status === 'ACTIVE';
  const finished = !!current && !active;
  const showResult = !!result && !!partner && gate.open && result.players.includes(partner.id);
  // the finished board stays up (frozen) behind the result screen
  const showBoard = !!partner && !!current && (active || showResult);
  const cards = playerCards(state, presence, room.partnerTyping, showBoard);
  const fresh = !!current && active && new Date(state.serverTime).getTime() - new Date(current.startedAt).getTime() < 4000;

  async function leave() {
    if (!confirm(active ? 'Leave the room? Your current game will end.' : 'Leave this room?')) return;
    await room.leave();
    router.push('/');
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/?join=${r.code}`); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ }
  }

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 sm:px-4">
      <Toasts toasts={room.toasts} />
      {current && active && <MatchIntro matchKey={current.id} fresh={fresh} title={GAME_INFO[r.gameType].title} />}
      {!connected && (
        <div className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-gold py-1.5 text-sm font-semibold text-background" role="alert"><WifiOff size={14} /> Connection lost — reconnecting…</div>
      )}

      <header className="mb-4 flex items-center justify-between gap-2">
        <button onClick={() => router.push('/')} aria-label="Home"><Logo /></button>
        <span className={`chip hidden truncate bg-gradient-to-r text-white sm:inline-flex ${GAME_INFO[r.gameType].accent}`}>{GAME_INFO[r.gameType].title}</span>
        <div className="flex items-center gap-1.5">
          <button onClick={copyCode} className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-1.5 font-mono text-sm font-bold tracking-widest hover:border-primary" title="Copy invite link" aria-label={`Room code ${r.code}, copy invite link`}>
            {r.code} {copied ? <Check size={14} className="text-win" /> : <Copy size={14} className="text-muted" />}
          </button>
          <SoundToggle />
          <button onClick={leave} className="rounded-lg border border-line bg-card p-2 text-muted hover:border-defeat hover:text-defeat" aria-label="Leave room" title="Leave room"><LogOut size={16} /></button>
        </div>
      </header>

      <Versus left={cards.me} right={cards.opponent} coop={cards.coop} seriesLabel={state.series.played ? 'series' : 'first match'}
        empty={<div><p className="heading animate-pulse text-muted">Open slot</p><p className="text-xs text-muted">Invite an opponent</p></div>} />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <main className="min-w-0">
          {!showBoard && finished && current?.status === 'ABANDONED' && <p className="panel mb-3 !border-gold/60 px-4 py-2 text-sm text-gold" role="status">The last match was abandoned before it finished.</p>}
          {!showBoard && result && partner && (
            <button onClick={gate.reopen} className="panel mb-3 flex w-full items-center gap-3 px-4 py-2.5 text-left hover:border-gold">
              <Trophy size={18} className="shrink-0 text-gold" />
              <span className="min-w-0 flex-1 truncate text-sm"><b>Last match:</b> {result.outcome === 'COOP' ? 'cleared together' : result.outcome === 'DRAW' ? 'draw' : result.winnerId === me ? 'you won' : `${partner.displayName} won`}</span>
              <span className="eyebrow !text-primary">View result</span>
            </button>
          )}

          {showBoard && partner && match?.type === 'KNOW_ME' ? (
            <KnowMeBoard key={match.id} match={match} me={me} partner={partner} partnerOnline={!!presence[partner.id]} onChoose={(round, choice) => room.matchAction(match.id, { round, choice })} />
          ) : showBoard && partner && match?.type === 'UNO' ? (
            <UnoBoard key={match.id} match={match} me={me} partner={partner} onAction={(action) => room.matchAction(match.id, action)} />
          ) : showBoard && partner && game ? (
            <GameBoard key={game.id} game={game} me={me} partner={partner} onSubmit={room.submitWord} onTyping={room.sendTyping} />
          ) : (
            <Lobby state={state} token={session.token} online={presence} onStart={room.startGame} onStartMatch={room.startMatch} onReady={room.setReady} onRematch={room.requestRematch} hasLastGame={finished} />
          )}
        </main>
        <aside className="space-y-4">
          {partner && <SeriesPanel series={state.series} players={players} me={me} stats={state.stats} showLadderStats={r.gameType === 'WORD_LADDER'} />}
          <Chat notes={state.notes} me={me} partnerName={partner?.displayName ?? ''} disabled={!partner} onSend={room.sendNote} />
        </aside>
      </div>

      {showResult && result && (
        <ResultScreen key={result.id} result={result} me={me} players={players} series={state.series} rematchVotes={r.rematchVotes} intro={gate.intro} onRematch={room.requestRematch} onClose={gate.close}>
          {game?.status === 'COMPLETED' ? (
            <div className="flex flex-wrap justify-center gap-4">
              {game.ladders.map((l) => l.words && (
                <div key={l.key} className="space-y-1.5">
                  <p className="eyebrow">{l.ownerId === null ? 'Team ladder' : l.ownerId === me ? 'You' : partner!.displayName}</p>
                  {l.words.map((w, i) => <WordRow key={i} word={w} size="sm" target={game.targetWord} prev={i ? l.words![i - 1] : undefined} variant={i === 0 ? 'start' : w === game.targetWord ? 'target' : 'move'} animate={false} />)}
                </div>
              ))}
            </div>
          ) : match?.type === 'UNO' ? (
            <div>
              <p className="eyebrow mb-2">Your final hand · {partner!.displayName} held {match.data.opponentCount}</p>
              <div className="flex flex-wrap justify-center gap-2">{match.data.hand.length ? match.data.hand.map((c) => <UnoCard key={c.id} card={c} />) : <p className="text-sm text-win">Empty. Clean finish.</p>}</div>
            </div>
          ) : match?.type === 'KNOW_ME' ? (
            <div className="space-y-2">{match.data.revealed.map((x, i) => <Reveal key={i} r={x} me={me} partnerName={partner!.displayName} />)}</div>
          ) : null}
        </ResultScreen>
      )}
    </div>
  );
}
