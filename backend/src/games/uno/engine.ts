import { randomInt } from 'crypto';
import { z } from 'zod';
import type { GameModule } from '../types';
import { AppError, forbidden } from '../../utils/errors';

export const COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export type Color = (typeof COLORS)[number];
export type Value = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
export interface Card { id: number; color: Color | 'wild'; value: Value }

export const HAND_SIZE = 7;

export interface UnoState {
  players: [string, string];
  hands: Record<string, Card[]>;
  drawPile: Card[];
  discard: Card[];          // last element is the top card
  color: Color;             // colour in play (matters after a wild)
  turn: string;
  drawnCardId: number | null; // set after drawing a playable card: play it or pass
  catchable: string | null;   // player holding one card who did not call UNO
  winner: string | null;
  counts?: Record<string, { played: number; drawn: number }>; // absent on games started before this field
  lastEvent: { by: string; kind: 'start' | 'play' | 'draw' | 'pass' | 'uno' | 'catch'; value?: Value; drew?: number; calledUno?: boolean };
}

export function buildDeck(): Card[] {
  const cards: Omit<Card, 'id'>[] = [];
  for (const color of COLORS) {
    cards.push({ color, value: '0' });
    for (const value of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'] as const) cards.push({ color, value }, { color, value });
  }
  for (let i = 0; i < 4; i++) cards.push({ color: 'wild', value: 'wild' }, { color: 'wild', value: 'wild4' });
  return cards.map((c, id) => ({ id, ...c }));
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Draw up to n cards, recycling the discard pile (except its top card) when the draw pile runs out. */
function drawCards(s: UnoState, playerId: string, n: number): Card[] {
  const drawn: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (!s.drawPile.length) {
      if (s.discard.length <= 1) break; // every other card is in someone's hand
      s.drawPile = shuffle(s.discard.slice(0, -1));
      s.discard = s.discard.slice(-1);
    }
    drawn.push(s.drawPile.pop()!);
  }
  s.hands[playerId].push(...drawn);
  if (s.counts?.[playerId]) s.counts[playerId].drawn += drawn.length;
  return drawn;
}

/** Standard round scoring: face value, 20 for action cards, 50 for wilds. */
export const cardPoints = (c: Card) => (c.color === 'wild' ? 50 : /^\d$/.test(c.value) ? Number(c.value) : 20);

export function canPlay(card: Card, s: Pick<UnoState, 'color' | 'discard'>, hand: Card[]): boolean {
  const top = s.discard[s.discard.length - 1];
  // Wild Draw Four is only legal when you hold nothing of the colour in play.
  if (card.value === 'wild4') return !hand.some((c) => c.color === s.color);
  if (card.value === 'wild') return true;
  return card.color === s.color || card.value === top.value;
}

export const unoOptions = z.object({}).strict();
export const unoAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('play'), cardId: z.number().int().min(0).max(107), color: z.enum(COLORS).optional(), uno: z.boolean().optional() }).strict(),
  z.object({ type: z.literal('draw') }).strict(),
  z.object({ type: z.literal('pass') }).strict(),
  z.object({ type: z.literal('uno') }).strict(),
  z.object({ type: z.literal('catch') }).strict(),
]);

const reject = (code: string, message: string) => new AppError(409, code, message);

export const uno: GameModule<UnoState, z.infer<typeof unoOptions>, z.infer<typeof unoAction>> = {
  type: 'UNO',

  create(players) {
    const deck = shuffle(buildDeck());
    const hands = Object.fromEntries(players.map((p) => [p, deck.splice(0, HAND_SIZE)]));
    // open with a number card so nobody is penalised before the first turn
    const first = deck.findIndex((c) => c.color !== 'wild' && /^\d$/.test(c.value));
    const [top] = deck.splice(first, 1);
    const turn = players[randomInt(2)];
    const counts = Object.fromEntries(players.map((p) => [p, { played: 0, drawn: 0 }]));
    return { players, hands, counts, drawPile: deck, discard: [top], color: top.color as Color, turn, drawnCardId: null, catchable: null, winner: null, lastEvent: { by: turn, kind: 'start' } };
  },

  apply(state, playerId, action) {
    if (!state.players.includes(playerId)) throw forbidden('You are not part of this game.');
    const s = structuredClone(state);
    const opponent = s.players.find((p) => p !== playerId)!;
    const done = () => ({ state: s, completed: s.winner !== null });

    // UNO calls and catches can happen out of turn
    if (action.type === 'uno') {
      if (s.catchable !== playerId) throw reject('NOTHING_TO_CALL', 'There is nothing to call right now.');
      s.catchable = null;
      s.lastEvent = { by: playerId, kind: 'uno' };
      return done();
    }
    if (action.type === 'catch') {
      if (s.catchable !== opponent) throw reject('TOO_LATE', 'Too late to catch that one.');
      const drew = drawCards(s, opponent, 2).length;
      s.catchable = null;
      s.lastEvent = { by: playerId, kind: 'catch', drew };
      return done();
    }

    if (s.turn !== playerId) throw reject('NOT_YOUR_TURN', "It's not your turn yet.");

    if (action.type === 'pass') {
      if (s.drawnCardId === null) throw reject('DRAW_FIRST', 'Draw a card before passing.');
      s.drawnCardId = null;
      s.turn = opponent;
      s.lastEvent = { by: playerId, kind: 'pass' };
      return done();
    }

    if (action.type === 'draw') {
      if (s.drawnCardId !== null) throw reject('ALREADY_DREW', 'Play the card you drew, or pass.');
      s.catchable = null; // the chance to catch ends once the next move is made
      const [card] = drawCards(s, playerId, 1);
      if (card && canPlay(card, s, s.hands[playerId])) s.drawnCardId = card.id;
      else s.turn = opponent;
      s.lastEvent = { by: playerId, kind: 'draw', drew: card ? 1 : 0 };
      return done();
    }

    const hand = s.hands[playerId];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) throw reject('NOT_IN_HAND', "You don't have that card.");
    if (s.drawnCardId !== null && s.drawnCardId !== card.id) throw reject('ONLY_DRAWN_CARD', 'You can only play the card you just drew.');
    if (!canPlay(card, s, hand)) {
      throw reject('ILLEGAL_CARD', card.value === 'wild4' ? 'Wild +4 is only allowed when you have no card of the current colour.' : 'That card does not match the colour or number.');
    }
    if (card.color === 'wild' && !action.color) throw reject('CHOOSE_COLOR', 'Choose a colour for your wild card.');

    s.hands[playerId] = hand.filter((c) => c.id !== card.id);
    s.discard.push(card);
    if (s.counts?.[playerId]) s.counts[playerId].played += 1;
    s.color = card.color === 'wild' ? action.color! : card.color;
    s.drawnCardId = null;

    const penalty = card.value === 'draw2' ? 2 : card.value === 'wild4' ? 4 : 0;
    const drew = penalty ? drawCards(s, opponent, penalty).length : 0;
    // with two players, skip / reverse / draw cards all give you another turn
    const goAgain = penalty > 0 || card.value === 'skip' || card.value === 'reverse';
    s.turn = goAgain ? playerId : opponent;

    const left = s.hands[playerId].length;
    s.catchable = left === 1 && !action.uno ? playerId : null;
    if (left === 0) s.winner = playerId;
    s.lastEvent = { by: playerId, kind: 'play', value: card.value, drew, calledUno: left === 1 && !!action.uno };
    return done();
  },

  view(s, viewerId, finished) {
    const opponent = s.players.find((p) => p !== viewerId)!;
    const hand = s.hands[viewerId] ?? [];
    const myTurn = !finished && s.turn === viewerId;
    const playable = myTurn
      ? hand.filter((c) => (s.drawnCardId === null || s.drawnCardId === c.id) && canPlay(c, s, hand)).map((c) => c.id)
      : [];
    // Only my own cards leave the server; the opponent and the draw pile are counts.
    return {
      hand,
      playable,
      opponentCount: s.hands[opponent]?.length ?? 0,
      drawPileCount: s.drawPile.length,
      top: s.discard[s.discard.length - 1],
      color: s.color,
      turn: finished ? null : s.turn,
      hasDrawn: myTurn && s.drawnCardId !== null,
      canCallUno: !finished && s.catchable === viewerId,
      canCatch: !finished && s.catchable === opponent,
      winner: s.winner,
      lastEvent: s.lastEvent,
    };
  },

  scores(s) {
    return Object.fromEntries(s.players.map((p) => [p, s.winner === p ? 1 : 0]));
  },
};
