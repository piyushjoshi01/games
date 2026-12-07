'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Hand, Megaphone, RotateCcw, Trophy } from 'lucide-react';
import type { PublicUser, UnoCardData, UnoColor, UnoMatch } from '@/lib/types';
import { Avatar } from '../Avatar';
import { CardBack, UNO_BG, UnoCard, cardName } from './UnoCard';

type Result = Promise<{ ok: boolean; error?: { message: string } }>;
const COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue'];
const ORDER = ['red', 'yellow', 'green', 'blue', 'wild'];

function describe(e: UnoMatch['data']['lastEvent'], me: string, partner: string) {
  const who = e.by === me ? 'You' : partner;
  const other = e.by === me ? partner : 'You';
  if (e.kind === 'start') return `${who} ${e.by === me ? 'go' : 'goes'} first.`;
  if (e.kind === 'draw') return `${who} drew a card.`;
  if (e.kind === 'pass') return `${who} passed.`;
  if (e.kind === 'uno') return `${who} shouted UNO!`;
  if (e.kind === 'catch') return `${who} caught ${other === 'You' ? 'you' : other} without calling UNO: +${e.drew} cards.`;
  const extra = e.drew ? ` ${other} drew ${e.drew}.` : e.value === 'skip' || e.value === 'reverse' ? ` ${who} ${e.by === me ? 'play' : 'plays'} again.` : '';
  return `${who} played a card.${extra}${e.calledUno ? ' UNO!' : ''}`;
}

export function UnoBoard({ match, me, partner, partnerOnline, onAction, onPlayAgain, onClose }: {
  match: UnoMatch; me: string; partner: PublicUser; partnerOnline: boolean;
  onAction: (action: object) => Result; onPlayAgain: () => Result; onClose: () => void;
}) {
  const d = match.data;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wild, setWild] = useState<UnoCardData | null>(null);
  const [shout, setShout] = useState(false);
  const active = match.status === 'ACTIVE';
  const myTurn = active && d.turn === me;
  const hand = [...d.hand].sort((a, b) => ORDER.indexOf(a.color) - ORDER.indexOf(b.color) || a.value.localeCompare(b.value));

  async function run(p: () => Result) {
    setBusy(true); setError('');
    const r = await p();
    setBusy(false);
    if (!r.ok) setError(r.error?.message ?? 'Something went wrong');
    return r.ok;
  }
  async function play(card: UnoCardData, color?: UnoColor) {
    if (card.color === 'wild' && !color) { setWild(card); return; }
    setWild(null);
    if (await run(() => onAction({ type: 'play', cardId: card.id, color, uno: d.hand.length === 2 && shout }))) setShout(false);
  }

  if (!active) {
    return (
      <div className="rounded-3xl border border-line bg-card p-8 text-center shadow-sm">
        <Trophy className="mx-auto mb-2 text-amber-500" size={36} />
        <h2 className="text-2xl font-bold">{match.status === 'ABANDONED' ? 'Game ended' : d.winner === me ? 'You win!' : `${partner.displayName} wins!`}</h2>
        {match.status === 'COMPLETED' && <p className="mt-1 text-sm text-muted">{d.winner === me ? `${partner.displayName} had ${d.opponentCount} cards left.` : `You had ${d.hand.length} cards left.`}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button disabled={busy} onClick={() => run(onPlayAgain)} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 font-semibold text-white hover:bg-rose-600 disabled:opacity-50"><RotateCcw size={16} /> Play again</button>
          <button onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 font-semibold">Back to lobby</button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-sm">
        <Avatar name={partner.displayName} avatar={partner.avatar} online={partnerOnline} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{partner.displayName}</p>
          <p className="text-xs text-muted">{d.opponentCount} {d.opponentCount === 1 ? 'card' : 'cards'}{!partnerOnline && ' · offline'}</p>
        </div>
        <div className="flex -space-x-5" aria-hidden>{Array.from({ length: Math.min(d.opponentCount, 7) }).map((_, i) => <CardBack key={i} small />)}</div>
      </div>

      <div className="rounded-3xl border border-line bg-card p-5 text-center shadow-sm">
        <div className="flex items-center justify-center gap-8">
          <button onClick={() => run(() => onAction({ type: 'draw' }))} disabled={!myTurn || busy || d.hasDrawn} aria-label={`Draw a card, ${d.drawPileCount} left`}
            className="rounded-xl transition enabled:hover:-translate-y-1 disabled:opacity-60"><CardBack /></button>
          <motion.div key={d.top.id} initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} aria-label={`Top card: ${cardName(d.top)}`}><UnoCard card={d.top} size="lg" /></motion.div>
        </div>
        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium">Colour in play: <span className={`h-4 w-4 rounded-full ${UNO_BG[d.color]}`} /> <span className="capitalize">{d.color}</span></p>
        <p className="mt-1 text-sm text-muted" role="status">{describe(d.lastEvent, me, partner.displayName)}</p>
        <p className={`mt-2 font-bold ${myTurn ? 'text-rose-500' : 'text-muted'}`}>{myTurn ? (d.hasDrawn ? 'Play the card you drew, or pass.' : 'Your turn') : `Waiting for ${partner.displayName}…`}</p>

        <div className="mt-3 flex min-h-10 flex-wrap justify-center gap-2">
          {d.hasDrawn && <button disabled={busy} onClick={() => run(() => onAction({ type: 'pass' }))} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 font-semibold"><Hand size={16} /> Pass</button>}
          {myTurn && d.hand.length === 2 && <button aria-pressed={shout} onClick={() => setShout((s) => !s)} className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2 font-bold ${shout ? 'border-amber-500 bg-amber-400 text-stone-900' : 'border-amber-400 text-amber-600'}`}><Megaphone size={16} /> {shout ? 'UNO ready!' : 'Say UNO with next card'}</button>}
          {d.canCallUno && <button disabled={busy} onClick={() => run(() => onAction({ type: 'uno' }))} className="rounded-xl bg-amber-400 px-5 py-2 font-black text-stone-900">UNO!</button>}
          {d.canCatch && <button disabled={busy} onClick={() => run(() => onAction({ type: 'catch' }))} className="rounded-xl bg-rose-500 px-5 py-2 font-bold text-white">Catch {partner.displayName}!</button>}
        </div>
        {error && <p className="mt-1 text-sm text-red-600" role="alert">{error}</p>}
      </div>

      {wild && (
        <div className="rounded-2xl border-2 border-rose-400 bg-card p-4 text-center" role="dialog" aria-label="Choose a colour">
          <p className="mb-2 font-semibold">Choose a colour</p>
          <div className="flex justify-center gap-3">
            {COLORS.map((c) => <button key={c} disabled={busy} onClick={() => play(wild, c)} aria-label={c} className={`h-12 w-12 rounded-full border-4 border-white shadow ${UNO_BG[c]}`} />)}
          </div>
          <button onClick={() => setWild(null)} className="mt-2 text-sm text-muted underline">Cancel</button>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Your hand · {d.hand.length}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {hand.map((c) => {
            const ok = d.playable.includes(c.id);
            return (
              <button key={c.id} onClick={() => play(c)} disabled={!ok || busy} aria-label={cardName(c)}
                className={`rounded-xl transition ${ok ? '-translate-y-2 hover:-translate-y-3' : myTurn ? 'opacity-45' : ''}`}><UnoCard card={c} /></button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
