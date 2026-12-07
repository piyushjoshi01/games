/** Uno: pure rule tests, plus a full game between two socket clients against a running backend. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { io, Socket } from 'socket.io-client';
import { buildDeck, uno, UnoState, Card } from '../src/games/uno/engine';

const URL = process.env.TEST_URL ?? 'http://localhost:4000';
const deck = buildDeck();
const card = (color: string, value: string, nth = 0): Card => deck.filter((c) => c.color === color && c.value === value)[nth];
const table = (a: Card[], b: Card[], over: Partial<UnoState> = {}): UnoState => ({
  players: ['a', 'b'], hands: { a, b }, drawPile: [card('green', '9'), card('green', '8'), card('green', '7'), card('green', '6'), card('blue', '1')],
  discard: [card('red', '5')], color: 'red', turn: 'a', drawnCardId: null, catchable: null, winner: null, lastEvent: { by: 'a', kind: 'start' }, ...over,
});
const play = (s: UnoState, p: string, c: Card, extra: object = {}) => uno.apply(s, p, { type: 'play', cardId: c.id, ...extra } as any);
const code = (c: string) => (e: any) => e.code === c;

describe('uno rules', () => {
  test('deck and deal', () => {
    assert.equal(deck.length, 108);
    const s = uno.create(['a', 'b'], {});
    assert.equal(s.hands.a.length, 7); assert.equal(s.hands.b.length, 7);
    assert.equal(s.drawPile.length, 108 - 15);
    assert.match(s.discard[0].value, /^\d$/);
  });
  test('matching, turn order and input state is not mutated', () => {
    const s = table([card('red', '1'), card('blue', '2'), card('blue', '5')], [card('red', '2')]);
    assert.throws(() => play(s, 'b', card('red', '2')), code('NOT_YOUR_TURN'));
    assert.throws(() => play(s, 'a', card('blue', '2')), code('ILLEGAL_CARD'));
    assert.throws(() => play(s, 'a', card('red', '2')), code('NOT_IN_HAND'));
    assert.equal(play(s, 'a', card('blue', '5')).state.color, 'blue'); // same number
    assert.equal(play(s, 'a', card('red', '1')).state.turn, 'b');
    assert.equal(s.hands.a.length, 3);
  });
  test('skip, reverse and +2 keep the turn; +2 makes the opponent draw', () => {
    for (const v of ['skip', 'reverse']) assert.equal(play(table([card('red', v), card('red', '1'), card('red', '2')], []), 'a', card('red', v)).state.turn, 'a');
    const r = play(table([card('red', 'draw2'), card('red', '1'), card('red', '2')], []), 'a', card('red', 'draw2')).state;
    assert.equal(r.hands.b.length, 2); assert.equal(r.turn, 'a');
  });
  test('wild needs a colour; wild +4 only without the current colour', () => {
    const w4 = card('wild', 'wild4');
    assert.throws(() => play(table([w4, card('red', '1')], []), 'a', w4, { color: 'blue' }), code('ILLEGAL_CARD'));
    assert.throws(() => play(table([w4, card('blue', '1')], []), 'a', w4), code('CHOOSE_COLOR'));
    const r = play(table([w4, card('blue', '1'), card('blue', '2')], []), 'a', w4, { color: 'blue' }).state;
    assert.equal(r.color, 'blue'); assert.equal(r.hands.b.length, 4); assert.equal(r.turn, 'a');
  });
  test('forgetting UNO can be caught until the next move', () => {
    const hand = [card('red', '1'), card('red', '2')];
    const forgot = play(table(hand, [card('red', '3'), card('blue', '3')]), 'a', hand[0]).state;
    assert.equal(forgot.catchable, 'a');
    assert.equal(uno.apply(forgot, 'b', { type: 'catch' }).state.hands.a.length, 3);
    assert.equal(uno.apply(forgot, 'a', { type: 'uno' }).state.catchable, null);
    const moved = play(forgot, 'b', card('red', '3')).state;
    assert.throws(() => uno.apply(moved, 'b', { type: 'catch' }), code('TOO_LATE'));
    assert.equal(play(table(hand, []), 'a', hand[0], { uno: true }).state.catchable, null);
  });
  test('drawing, passing, reshuffling and winning', () => {
    const s = table([card('blue', '2')], [card('blue', '3')], { drawPile: [card('red', '9')] });
    const d = uno.apply(s, 'a', { type: 'draw' }).state;
    assert.equal(d.turn, 'a'); assert.equal(d.drawnCardId, card('red', '9').id);
    assert.throws(() => uno.apply(d, 'a', { type: 'draw' }), code('ALREADY_DREW'));
    assert.equal(uno.apply(d, 'a', { type: 'pass' }).state.turn, 'b');
    const empty = table([card('blue', '2')], [], { drawPile: [], discard: [card('green', '1'), card('red', '5')] });
    const re = uno.apply(empty, 'a', { type: 'draw' }).state;
    assert.equal(re.hands.a.length, 2); assert.equal(re.discard.length, 1);
    const win = play(table([card('red', '1')], [card('blue', '3')]), 'a', card('red', '1'));
    assert.equal(win.completed, true); assert.equal(win.state.winner, 'a');
  });
});

describe('uno over the network', () => {
  test('hands stay private and a whole game finishes and the win is recorded', async () => {
    const make = async (displayName: string) => {
      const r = await (await fetch(`${URL}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName }) })).json() as any;
      const sock: Socket = io(URL, { auth: { token: r.token }, transports: ['websocket'], reconnection: false, forceNew: true });
      await new Promise<void>((res, rej) => { sock.once('connect', () => res()); sock.once('connect_error', rej); });
      const p = { id: r.user.id as string, sock, state: null as any };
      sock.on('game_state_updated', (s) => { p.state = s; });
      return p;
    };
    const a = await make('UnoA'); const b = await make('UnoB');
    const emit = (p: typeof a, e: string, d: object) => new Promise<any>((res) => p.sock.emit(e, d, res));
    const roomCode = (await emit(a, 'create_room', { gameType: 'UNO' })).data.roomCode;
    await emit(b, 'join_room', { roomCode });
    const matchId = (await emit(a, 'start_match', { roomCode, gameType: 'UNO' })).data.matchId;
    // read the pushed state (polling join_room would hit its rate limit)
    const view = async (p: typeof a) => { await new Promise((res) => setTimeout(res, 60)); return p.state; };

    const va = (await view(a)).match.data; const vb = (await view(b)).match.data;
    assert.equal(va.hand.length, 7); assert.equal(va.opponentCount, 7);
    const aIds = new Set(va.hand.map((c: Card) => c.id));
    assert.ok(vb.hand.every((c: Card) => !aIds.has(c.id)));
    assert.ok(!('hands' in va) && !('drawPile' in va));

    // the socket layer allows 60 events per 10s per player, so pace the bot
    let moves = 0, state = await view(a);
    while (state.match.status === 'ACTIVE' && moves < 400) {
      const p = state.match.data.turn === a.id ? a : b;
      const d = (await view(p)).match.data;
      const c: Card | undefined = d.hand.find((x: Card) => d.playable.includes(x.id));
      const action = c ? { type: 'play', cardId: c.id, color: 'red', uno: true } : d.hasDrawn ? { type: 'pass' } : { type: 'draw' };
      const r = await emit(p, 'match_action', { roomCode, matchId, action });
      assert.ok(r.ok, JSON.stringify(r));
      moves++;
      await new Promise((res) => setTimeout(res, 260));
      state = await view(a);
    }
    assert.equal(state.match.status, 'COMPLETED', `not finished after ${moves} moves`);
    assert.equal(state.record.played, 1);
    assert.equal(Object.values(state.record.wins).reduce((x: any, y: any) => x + y, 0), 1);
    a.sock.close(); b.sock.close();
  });
});
