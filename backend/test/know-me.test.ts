/** How Well Do You Know Me – end-to-end against a running backend (see multiplayer.test.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io, Socket } from 'socket.io-client';

const URL = process.env.TEST_URL ?? 'http://localhost:4000';
interface Player { id: string; sock: Socket; state: any }

async function player(name: string): Promise<Player> {
  const r = await (await fetch(`${URL}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: name, avatar: 'heart' }) })).json() as any;
  const sock = io(URL, { auth: { token: r.token }, transports: ['websocket'], reconnection: false, forceNew: true });
  const p: Player = { id: r.user.id, sock, state: null };
  sock.on('game_state_updated', (s) => { p.state = s; });
  await new Promise<void>((res, rej) => { sock.once('connect', () => res()); sock.once('connect_error', rej); });
  return p;
}
const emit = (p: Player, event: string, payload: object) => new Promise<any>((res) => p.sock.emit(event, payload, res));
const stateOf = async (p: Player, roomCode: string) => (await emit(p, 'join_room', { roomCode })).data.state;

async function pair() {
  const a = await player('Ana'); const b = await player('Ben');
  const code: string = (await emit(a, 'create_room', { gameType: 'KNOW_ME' })).data.roomCode;
  assert.ok((await emit(b, 'join_room', { roomCode: code })).ok);
  return { a, b, code };
}

test('full quiz: secrets stay hidden, scoring is server side, duplicates rejected', async () => {
  const { a, b, code } = await pair();
  const started = await emit(a, 'start_match', { roomCode: code, gameType: 'KNOW_ME', options: { pack: 'friends' } });
  assert.ok(started.ok, JSON.stringify(started));
  const matchId = started.data.matchId;
  const act = (p: Player, round: number, choice: number) => emit(p, 'match_action', { roomCode: code, matchId, action: { round, choice } });

  // the room was created for the quiz, so a word ladder cannot start in it
  assert.equal((await emit(b, 'start_game', { roomCode: code })).error.code, 'WRONG_GAME');
  assert.equal((await stateOf(b, code)).room.gameType, 'KNOW_ME');

  for (let i = 0; i < 6; i++) {
    const st = await stateOf(a, code);
    const subject = st.match.data.round.subjectId === a.id ? a : b;
    const guesser = subject === a ? b : a;
    assert.ok((await act(subject, i, 2)).ok);
    const seen = await stateOf(guesser, code);
    assert.equal(seen.match.data.round.partnerHasChosen, true);
    assert.equal(seen.match.data.round.myChoice, null);
    assert.ok(!JSON.stringify(seen.match).includes('"answer":2') || i > 0);
    assert.equal(seen.match.data.revealed.length, i); // current answer not revealed
    assert.equal((await act(subject, i, 3)).error.code, 'ALREADY_ANSWERED');
    // guess right on even rounds only
    assert.ok((await act(guesser, i, i % 2 === 0 ? 2 : 0)).ok);
  }
  const end = await stateOf(b, code);
  assert.equal(end.match.status, 'COMPLETED');
  assert.equal(end.match.data.revealed.length, 6);
  assert.equal(end.match.data.round, null);
  assert.equal(end.match.scores[a.id] + end.match.scores[b.id], 3);
  assert.equal(end.game, null);
  assert.equal((await act(a, 5, 1)).error.code, 'GAME_NOT_ACTIVE');
  a.sock.close(); b.sock.close();
});

test('simultaneous choices both land; stale rounds, bad input and outsiders are rejected', async () => {
  const { a, b, code } = await pair();
  const matchId = (await emit(a, 'start_match', { roomCode: code, gameType: 'KNOW_ME' })).data.matchId;
  const act = (p: Player, action: object) => emit(p, 'match_action', { roomCode: code, matchId, action });
  const both = await Promise.all([act(a, { round: 0, choice: 1 }), act(b, { round: 0, choice: 1 })]);
  assert.ok(both.every((r) => r.ok), JSON.stringify(both));
  assert.equal((await stateOf(a, code)).match.data.roundIndex, 1);
  assert.equal((await act(a, { round: 0, choice: 1 })).error.code, 'STALE_ROUND');
  assert.equal((await act(a, { round: 1, choice: 9 })).error.code, 'VALIDATION_ERROR');
  assert.equal((await act(a, { round: 1, choice: 1, score: 100 })).error.code, 'VALIDATION_ERROR');
  const outsider = await player('Eve');
  assert.equal((await emit(outsider, 'match_action', { roomCode: code, matchId, action: { round: 1, choice: 1 } })).error.code, 'NOT_FOUND');
  // another room cannot touch this match
  const other = await pair();
  assert.equal((await emit(other.a, 'match_action', { roomCode: other.code, matchId, action: { round: 1, choice: 1 } })).error.code, 'NOT_FOUND');
  for (const p of [a, b, outsider, other.a, other.b]) p.sock.close();
});

test('both players starting at the same instant yields exactly one game; ladder rooms refuse the quiz', async () => {
  const { a, b, code } = await pair();
  const start = (p: Player) => emit(p, 'start_match', { roomCode: code, gameType: 'KNOW_ME' });
  const rs = await Promise.all([start(a), start(b)]);
  assert.equal(rs.filter((r) => r.ok).length, 1, JSON.stringify(rs));
  const ladderRoom: string = (await emit(a, 'create_room', {})).data.roomCode;
  assert.ok((await emit(b, 'join_room', { roomCode: ladderRoom })).ok);
  assert.equal((await emit(a, 'start_match', { roomCode: ladderRoom, gameType: 'KNOW_ME' })).error.code, 'WRONG_GAME');
  a.sock.close(); b.sock.close();
});

test('typing a code under a different game is refused and does not take the seat', async () => {
  const login = async (displayName: string) => (await (await fetch(`${URL}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName }) })).json() as any).token as string;
  const post = async (token: string, path: string, body: object) => {
    const r = await fetch(`${URL}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() as any };
  };
  const host = await login('Host'); const friend = await login('Friend');
  const { roomCode } = (await post(host, '/rooms', { gameType: 'WORD_LADDER' })).body;
  const wrong = await post(friend, '/rooms/check', { roomCode, gameType: 'KNOW_ME' });
  assert.equal(wrong.status, 409);
  assert.equal(wrong.body.error.code, 'WRONG_GAME');
  assert.equal((await post(friend, '/rooms/check', { roomCode, gameType: 'WORD_LADDER' })).status, 200);
  const mine = await (await fetch(`${URL}/api/rooms/mine`, { headers: { authorization: `Bearer ${friend}` } })).json() as any;
  assert.equal(mine.rooms.length, 0); // checking never joins
});
