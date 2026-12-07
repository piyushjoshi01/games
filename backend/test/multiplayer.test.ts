/**
 * End-to-end tests against a RUNNING backend (default http://localhost:4000, real MongoDB).
 * Every player is a separate authenticated Socket.IO connection, i.e. a separate "device".
 *   npm run dev   (in another terminal)   then   npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { io, Socket } from 'socket.io-client';
import { dictionary } from '../src/services/dictionary.service';

dictionary.load();
const URL = process.env.TEST_URL ?? 'http://localhost:4000';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${URL}/api${path}`, {
    method: opts.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
}

interface Player { id: string; name: string; token: string; sock: Socket; events: { event: string; data: any }[] }
const EVENTS = ['room_created', 'player_joined', 'player_disconnected', 'game_started', 'turn_changed', 'move_submitted', 'invalid_word', 'game_completed', 'love_note_received', 'opponent_typing', 'game_state_updated'];

async function makePlayer(name: string): Promise<Player> {
  const r = await api('/auth/guest', { method: 'POST', body: { displayName: name, avatar: 'heart' } });
  assert.equal(r.status, 201);
  return connect({ id: r.body.user.id, name, token: r.body.token } as Player);
}
async function connect(p: Pick<Player, 'id' | 'name' | 'token'>): Promise<Player> {
  const sock = io(URL, { auth: { token: p.token }, transports: ['websocket'], reconnection: false, forceNew: true });
  const player: Player = { ...p, sock, events: [] };
  for (const e of EVENTS) sock.on(e, (data) => player.events.push({ event: e, data }));
  await new Promise<void>((res, rej) => { sock.once('connect', () => res()); sock.once('connect_error', rej); });
  return player;
}
const emit = (p: Player, event: string, payload: object = {}) =>
  new Promise<{ ok: boolean; data?: any; error?: { code: string; message: string } }>((res) => p.sock.emit(event, payload, res));
const seen = (p: Player, event: string) => p.events.filter((e) => e.event === event);
const waitFor = async (p: Player, event: string, pred: (d: any) => boolean = () => true, ms = 3000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { const f = seen(p, event).find((e) => pred(e.data)); if (f) return f.data; await sleep(25); }
  throw new Error(`${p.name} never received ${event}`);
};

async function pair(mode: 'TURN_BASED' | 'COMPETITIVE', names = ['Alice', 'Bob']) {
  const a = await makePlayer(names[0]); const b = await makePlayer(names[1]);
  const created = await emit(a, 'create_room', { gameMode: mode, wordLength: 4, difficulty: 'easy' });
  assert.ok(created.ok, JSON.stringify(created));
  const code: string = created.data.roomCode;
  const joined = await emit(b, 'join_room', { roomCode: code });
  assert.ok(joined.ok, JSON.stringify(joined));
  return { a, b, code };
}
async function start(a: Player, code: string, extra: object = {}) {
  const r = await emit(a, 'start_game', { roomCode: code, ...extra });
  assert.ok(r.ok, JSON.stringify(r));
  const st = (await emit(a, 'join_room', { roomCode: code })).data.state;
  return st.game as { startWord: string; targetWord: string; currentTurn: string | null; id: string };
}
const solution = (g: { startWord: string; targetWord: string }) => dictionary.shortestPath(g.startWord, g.targetWord)!;

describe('auth & validation', () => {
  test('rejects sockets without a valid token', async () => {
    const sock = io(URL, { auth: { token: 'nope' }, transports: ['websocket'], reconnection: false, forceNew: true });
    const err = await new Promise<Error>((res) => sock.once('connect_error', res));
    assert.equal(err.message, 'UNAUTHORIZED');
    sock.close();
  });
  test('REST requires auth and validates input', async () => {
    assert.equal((await api('/rooms/mine')).status, 401);
    assert.equal((await api('/auth/guest', { method: 'POST', body: { displayName: '', avatar: 'heart' } })).status, 400);
    assert.equal((await api('/auth/guest', { method: 'POST', body: { displayName: 'x', avatar: 'heart', $where: '1' } })).status, 400);
  });
  test('love-note HTML is stripped', async () => {
    const { a, b, code } = await pair('TURN_BASED', ['Nora', 'Omar']);
    const r = await emit(a, 'send_love_note', { roomCode: code, message: '<script>alert(1)</script>I <b>love</b> you' });
    assert.ok(r.ok);
    assert.equal(r.data.note.message, 'alert(1)I love you');
    await waitFor(b, 'love_note_received', (d) => d.note.message === 'alert(1)I love you');
    a.sock.close(); b.sock.close();
  });
});

describe('turn-based (cooperative) mode', () => {
  test('full game: validation rules, turns, completion, stats', async () => {
    const { a, b, code } = await pair('TURN_BASED');
    await waitFor(a, 'player_joined');
    const g = await start(a, code);
    await waitFor(b, 'game_started');
    const sol = solution(g);
    const [mover, other] = g.currentTurn === a.id ? [a, b] : [b, a];

    // wrong player
    let r = await emit(other, 'submit_word', { roomCode: code, word: sol[1] });
    assert.equal(r.error?.code, 'NOT_YOUR_TURN');
    await waitFor(other, 'invalid_word', (d) => d.code === 'NOT_YOUR_TURN');
    // rule violations for the correct player
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: 'abcde' })).error?.code, 'WRONG_LENGTH');
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: g.startWord })).error?.code, 'NOT_ONE_LETTER_CHANGE');
    const twoChanged = 'zz' + g.startWord.slice(2);
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: twoChanged })).error?.code, 'NOT_ONE_LETTER_CHANGE');
    const nonWord = 'q' + g.startWord.slice(1) === g.startWord ? 'x' + g.startWord.slice(1) : 'q' + g.startWord.slice(1);
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: nonWord + '' })).error?.code, 'NOT_IN_DICTIONARY');
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: '12ab' })).error?.code, 'INVALID_CHARACTERS');

    // play the optimal ladder, alternating
    const players = [mover, other];
    for (let i = 1; i < sol.length; i++) {
      const p = players[(i - 1) % 2];
      const res = await emit(p, 'submit_word', { roomCode: code, word: sol[i].toUpperCase() }); // case-insensitive
      assert.ok(res.ok, `${sol[i]}: ${JSON.stringify(res)}`);
      // "already used" – previous word, from the next player
      if (i < sol.length - 1) {
        const next = players[i % 2];
        assert.equal((await emit(next, 'submit_word', { roomCode: code, word: sol[i - 1] })).error?.code, 'ALREADY_USED');
      }
    }
    const done = await waitFor(a, 'game_completed');
    assert.equal(done.game.status, 'COMPLETED');
    assert.equal(done.winnerId, null); // cooperative: both win
    await waitFor(b, 'game_completed');
    const st = (await api(`/rooms/${code}`, { token: a.token })).body.state;
    assert.equal(st.stats.length, 2);
    for (const s of st.stats) { assert.equal(s.gamesWon, 1); assert.equal(s.gamesPlayed, 1); assert.equal(s.currentStreak, 1); assert.ok(s.bestCompletionTime > 0); }
    // moves after completion are rejected
    assert.equal((await emit(mover, 'submit_word', { roomCode: code, word: sol[1] })).error?.code, 'GAME_NOT_ACTIVE');

    // rematch needs both players
    assert.ok((await emit(a, 'request_rematch', { roomCode: code })).ok);
    assert.equal(seen(b, 'game_started').length, 1);
    assert.ok((await emit(b, 'request_rematch', { roomCode: code })).ok);
    await waitFor(a, 'game_started', () => true); 
    await sleep(100);
    assert.equal(seen(a, 'game_started').length, 2);
    // history persisted
    const hist = (await api(`/rooms/${code}/history`, { token: a.token })).body.games;
    assert.equal(hist.length, 1);
    a.sock.close(); b.sock.close();
  });

  test('concurrent submissions: only one move per turn is applied', async () => {
    const { a, b, code } = await pair('TURN_BASED');
    const g = await start(a, code);
    const sol = solution(g);
    const [mover, other] = g.currentTurn === a.id ? [a, b] : [b, a];
    // same player spams the same valid word 8 times + the other player races with it
    const results = await Promise.all([
      ...Array.from({ length: 8 }, () => emit(mover, 'submit_word', { roomCode: code, word: sol[1] })),
      emit(other, 'submit_word', { roomCode: code, word: sol[1] }),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
    const st = (await emit(a, 'join_room', { roomCode: code })).data.state;
    assert.equal(st.game.ladders[0].words.length, 2); // start + exactly one move
    assert.equal(st.game.currentTurn, other.id);
    a.sock.close(); b.sock.close();
  });

  test('reconnection restores the latest state', async () => {
    const { a, b, code } = await pair('TURN_BASED');
    const g = await start(a, code);
    const sol = solution(g);
    const [mover, other] = g.currentTurn === a.id ? [a, b] : [b, a];
    assert.ok((await emit(mover, 'submit_word', { roomCode: code, word: sol[1] })).ok);
    other.sock.close(); // network drop
    await waitFor(mover, 'player_disconnected', (d) => d.playerId === other.id);
    const st1 = await waitFor(mover, 'game_state_updated', (d) => d.presence && !d.presence[other.id]);
    assert.ok(st1);
    // the partner moves... no: other is the one offline; mover must wait. Reconnect `other` with the same token:
    const back = await connect({ id: other.id, name: other.name, token: other.token });
    const r = await emit(back, 'join_room', { roomCode: code });
    assert.ok(r.ok);
    assert.deepEqual(r.data.state.game.ladders[0].words, [sol[0], sol[1]]);
    assert.equal(r.data.state.game.currentTurn, other.id);
    await waitFor(mover, 'player_joined', (d) => d.reconnected === true && d.player.id === other.id);
    // and the game continues normally
    assert.ok((await emit(back, 'submit_word', { roomCode: code, word: sol[2] })).ok);
    mover.sock.close(); back.sock.close();
  });
});

describe('competitive mode', () => {
  test('hides opponent words; simultaneous winning moves produce exactly one winner', async () => {
    const { a, b, code } = await pair('COMPETITIVE');
    const g = await start(a, code);
    const sol = solution(g);
    // everyone moves at once, no turns
    for (let i = 1; i < sol.length - 1; i++) {
      const rs = await Promise.all([emit(a, 'submit_word', { roomCode: code, word: sol[i] }), emit(b, 'submit_word', { roomCode: code, word: sol[i] })]);
      assert.ok(rs.every((r) => r.ok), JSON.stringify(rs)); // each has their own ladder, same word is fine
    }
    // opponent's words were hidden in move events while the game was running
    const bSeesA = seen(b, 'move_submitted').filter((e) => e.data.playerId === a.id);
    assert.ok(bSeesA.length > 0 || sol.length === 2);
    assert.ok(bSeesA.every((e) => e.data.word === null));
    const midState = (await emit(b, 'join_room', { roomCode: code })).data.state;
    const oppLadder = midState.game.ladders.find((l: any) => l.ownerId === a.id);
    assert.equal(oppLadder.words, null);

    // both land the final word at the same moment
    const final = await Promise.all([emit(a, 'submit_word', { roomCode: code, word: sol[sol.length - 1] }), emit(b, 'submit_word', { roomCode: code, word: sol[sol.length - 1] })]);
    assert.equal(final.filter((r) => r.ok).length, 1, JSON.stringify(final));
    const loser = final.find((r) => !r.ok)!;
    assert.equal(loser.error?.code, 'GAME_NOT_ACTIVE');
    const done = await waitFor(a, 'game_completed');
    const winner = final[0].ok ? a : b;
    assert.equal(done.winnerId, winner.id);
    assert.ok(done.game.ladders.every((l: any) => Array.isArray(l.words))); // revealed at the end
    const st = (await api(`/rooms/${code}`, { token: a.token })).body.state;
    const sw = st.stats.find((s: any) => s.playerId === winner.id), sl = st.stats.find((s: any) => s.playerId !== winner.id);
    assert.deepEqual([sw.gamesPlayed, sw.gamesWon, sw.currentStreak], [1, 1, 1]);
    assert.deepEqual([sl.gamesPlayed, sl.gamesWon, sl.currentStreak], [1, 0, 0]);
    a.sock.close(); b.sock.close();
  });
});

describe('room isolation & access control', () => {
  test('outsiders cannot join, read, act in, or hear about someone else\'s room', async () => {
    const r1 = await pair('TURN_BASED', ['P1', 'P2']);
    const r2 = await pair('TURN_BASED', ['P3', 'P4']);
    const intruder = await makePlayer('Mallory');
    assert.equal((await emit(intruder, 'join_room', { roomCode: r1.code })).error?.code, 'ROOM_FULL');
    assert.equal((await emit(intruder, 'submit_word', { roomCode: r1.code, word: 'love' })).error?.code, 'NOT_FOUND');
    assert.equal((await emit(intruder, 'send_love_note', { roomCode: r1.code, message: 'hi' })).error?.code, 'NOT_FOUND');
    assert.equal((await emit(intruder, 'start_game', { roomCode: r1.code })).error?.code, 'NOT_FOUND');
    assert.equal((await emit(intruder, 'typing', { roomCode: r1.code, typing: true })).error?.code, 'FORBIDDEN');
    assert.equal((await api(`/rooms/${r1.code}`, { token: intruder.token })).status, 404);
    // P3 (room 2) is not a member of room 1 either
    assert.equal((await emit(r2.a, 'submit_word', { roomCode: r1.code, word: 'love' })).error?.code, 'NOT_FOUND');

    // activity in room 1 must not leak to room 2 / the intruder
    const before = [r2.a, r2.b, intruder].map((p) => p.events.length);
    const g = await start(r1.a, r1.code);
    const sol = solution(g);
    const mover = g.currentTurn === r1.a.id ? r1.a : r1.b;
    await emit(mover, 'submit_word', { roomCode: r1.code, word: sol[1] });
    await emit(r1.a, 'send_love_note', { roomCode: r1.code, message: 'private' });
    await emit(r1.a, 'typing', { roomCode: r1.code, typing: true });
    await sleep(300);
    assert.deepEqual([r2.a, r2.b, intruder].map((p) => p.events.length), before);
    assert.ok(seen(r1.b, 'love_note_received').length === 1);
    // rooms have independent games
    const st2 = (await emit(r2.a, 'join_room', { roomCode: r2.code })).data.state;
    assert.equal(st2.game, null);
    for (const p of [r1.a, r1.b, r2.a, r2.b, intruder]) p.sock.close();
  });

  test('two strangers racing for the last seat: exactly one wins', async () => {
    const host = await makePlayer('Host');
    const code = (await emit(host, 'create_room', { gameMode: 'TURN_BASED' })).data.roomCode;
    const racers = await Promise.all(Array.from({ length: 5 }, (_, i) => makePlayer('R' + i)));
    const results = await Promise.all(racers.map((p) => emit(p, 'join_room', { roomCode: code })));
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.ok(results.filter((r) => !r.ok).every((r) => r.error?.code === 'ROOM_FULL'));
    for (const p of [host, ...racers]) p.sock.close();
  });
});

describe('custom challenges & notes', () => {
  test('rejects unsolvable/invalid challenges, plays a valid one', async () => {
    const { a, b, code } = await pair('TURN_BASED', ['Cleo', 'Dan']);
    const bad = await api(`/rooms/${code}/challenges`, { method: 'POST', token: a.token, body: { startWord: 'love', targetWord: 'zzzz' } });
    assert.equal(bad.status, 400);
    const mismatch = await api(`/rooms/${code}/challenges`, { method: 'POST', token: a.token, body: { startWord: 'love', targetWord: 'kiss1'.slice(0, 3) } });
    assert.equal(mismatch.status, 400);
    const ok = await api(`/rooms/${code}/challenges`, { method: 'POST', token: a.token, body: { startWord: 'cold', targetWord: 'warm', theme: 'Weather' } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    await waitFor(b, 'game_state_updated', (d) => d.challenges?.length === 1);
    const g = await start(b, code, { challengeId: ok.body.challenge.id });
    assert.equal(g.startWord, 'cold'); assert.equal(g.targetWord, 'warm');
    a.sock.close(); b.sock.close();
  });
});
