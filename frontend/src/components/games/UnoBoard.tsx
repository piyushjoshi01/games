'use client';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Hand, Megaphone } from 'lucide-react';
import { play as sfx } from '@/lib/sound';
import type { PublicUser, UnoCardData, UnoColor, UnoMatch } from '@/lib/types';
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

export function UnoBoard({ match, me, partner, onAction }: {
  match: UnoMatch; me: string; partner: PublicUser;
  onAction: (action: object) => Result;
}) {
  const d = match.data;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wild, setWild] = useState<UnoCardData | null>(null);
  const [shout, setShout] = useState(false);
  const active = match.status === 'ACTIVE';
  const myTurn = active && d.turn === me;
  const hand = [...d.hand].sort((a, b) => ORDER.indexOf(a.color) - ORDER.indexOf(b.color) || a.value.localeCompare(b.value));

  const seenTop = useRef(d.top.id);
  useEffect(() => { if (seenTop.current !== d.top.id) { seenTop.current = d.top.id; sfx('step'); } }, [d.top.id]);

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

  return (
    <div className="space-y-4">
      <div className="flex min-h-14 items-center justify-center -space-x-4" role="img" aria-label={`${partner.displayName} holds ${d.opponentCount} cards`}>
        {Array.from({ length: Math.min(d.opponentCount, 12) }).map((_, i) => <motion.span key={i} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}><CardBack small /></motion.span>)}
        {d.opponentCount > 12 && <span className="pl-6 font-display font-bold">+{d.opponentCount - 12}</span>}
      </div>

      <div className={`panel relative overflow-hidden p-5 text-center ${myTurn ? 'turn-glow !border-primary' : ''}`}>
        <div className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${UNO_BG[d.color]}`} />
        <div className="flex items-center justify-center gap-8">
          <button onClick={() => run(() => onAction({ type: 'draw' }))} disabled={!myTurn || busy || d.hasDrawn} aria-label={`Draw a card, ${d.drawPileCount} left`}
            className="rounded-xl transition enabled:hover:-translate-y-1 disabled:opacity-60"><CardBack /></button>
          <motion.div key={d.top.id} initial={{ scale: 1.5, rotate: -25, y: -50, opacity: 0 }} animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} aria-label={`Top card: ${cardName(d.top)}`}><UnoCard card={d.top} size="lg" /></motion.div>
        </div>
        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium">Colour in play: <span className={`h-4 w-4 rounded-full ${UNO_BG[d.color]}`} /> <span className="capitalize">{d.color}</span></p>
        <p className="mt-1 text-sm text-muted" role="status">{describe(d.lastEvent, me, partner.displayName)}</p>
        <p className={`heading mt-2 text-lg ${myTurn ? 'text-primary' : 'text-muted'}`}>{!active ? 'Final table' : myTurn ? (d.hasDrawn ? 'Play the drawn card, or pass' : 'Your turn') : `Waiting for ${partner.displayName}…`}</p>

        <div className="mt-3 flex min-h-10 flex-wrap justify-center gap-2">
          {d.hasDrawn && <button disabled={busy} onClick={() => run(() => onAction({ type: 'pass' }))} className="btn btn-ghost"><Hand size={16} /> Pass</button>}
          {myTurn && d.hand.length === 2 && <button aria-pressed={shout} onClick={() => setShout((s) => !s)} className={`btn border-2 border-gold ${shout ? 'bg-gold text-background' : 'text-gold'}`}><Megaphone size={16} /> {shout ? 'UNO ready!' : 'Say UNO with next card'}</button>}
          {d.canCallUno && <button disabled={busy} onClick={() => run(() => onAction({ type: 'uno' }))} className="btn btn-gold turn-glow">UNO!</button>}
          {d.canCatch && <button disabled={busy} onClick={() => run(() => onAction({ type: 'catch' }))} className="btn bg-defeat text-white">Catch {partner.displayName}!</button>}
        </div>
        {error && <p className="mt-1 text-sm text-defeat" role="alert">{error}</p>}
      </div>

      {wild && (
        <div className="panel !border-secondary p-4 text-center" role="dialog" aria-label="Choose a colour">
          <p className="heading mb-2">Choose a colour</p>
          <div className="flex justify-center gap-3">
            {COLORS.map((c) => <button key={c} disabled={busy} onClick={() => play(wild, c)} aria-label={c} className={`h-12 w-12 rounded-full border-4 border-white shadow ${UNO_BG[c]}`} />)}
          </div>
          <button onClick={() => setWild(null)} className="mt-2 text-sm text-muted underline">Cancel</button>
        </div>
      )}

      <div>
        <p className="eyebrow mb-2">Your hand · {d.hand.length}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {hand.map((c) => {
            const ok = d.playable.includes(c.id);
            return (
              <button key={c.id} onClick={() => play(c)} disabled={!ok || busy} aria-label={cardName(c)}
                className={`rounded-xl transition ${ok ? '-translate-y-2 shadow-[0_0_18px_rgb(79_140_255/0.75)] hover:-translate-y-4' : myTurn ? 'opacity-40' : ''}`}><UnoCard card={c} /></button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
