/** Results, streaks, ready-up and rematch, against a running backend. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io, Socket } from 'socket.io-client';
import { dictionary } from '../src/services/dictionary.service';
import { analyze, MatchRecord } from '../src/services/results.service';

dictionary.load();
const URL = process.env.TEST_URL ?? 'http://localhost:4000';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('streaks, personal bests and achievements are only awarded when earned', () => {
  const rec = (id: string, winnerId: string | null, ms: number, outcome: MatchRecord['outcome'] = 'WIN'): MatchRecord => ({
    id, roomId: 'r', kind: 'WORD_LADDER', variant: '', outcome, winnerId, players: ['a', 'b'], scoreLabel: '', startedAt: id, completedAt: id, durationMs: ms, lines: [],
    bests: winnerId ? { [winnerId]: { key: 'k', label: 'Fastest', value: ms, lower: true } } : {}, feats: {},
  });
  const a = analyze([rec('1', 'a', 90_000), rec('2', 'a', 120_000), rec('3', null, 5, 'DRAW'), rec('4', 'a', 42_000), rec('5', 'b', 10_000)], 'a');
  assert.deepEqual([a.totals.wins, a.totals.losses, a.totals.draws, a.totals.streak, a.totals.bestStreak, a.totals.winPct], [3, 1, 1, 0, 3, 75]);
  assert.equal(a.perMatch.get('1')!.personalBest, null); // first result is not a "new" best
  assert.deepEqual(a.perMatch.get('1')!.unlocked.map((x) => x.id), ['first_win']);
  assert.equal(a.perMatch.get('2')!.personalBest, null); // slower
  assert.equal(a.perMatch.get('4')!.personalBest!.value, '00:42');
  assert.deepEqual(a.perMatch.get('4')!.unlocked.map((x) => x.id), ['streak_3']);
  assert.deepEqual(a.perMatch.get('5')!.unlocked, []);
});

test('both players get the same persisted result; ready-up; rematch; profile', async () => {
  const make = async (displayName: string) => {
    const r = await (await fetch(`${URL}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName }) })).json() as any;
    const sock: Socket = io(URL, { auth: { token: r.token }, transports: ['websocket'], reconnection: false, forceNew: true });
    await new Promise<void>((res, rej) => { sock.once('connect', () => res()); sock.once('connect_error', rej); });
    const p = { id: r.user.id as string, token: r.token as string, sock, state: null as any };
    sock.on('game_state_updated', (s) => { p.state = s; });
    return p;
  };
  const a = await make('Winner'); const b = await make('Loser');
  const emit = (p: typeof a, e: string, d: object) => new Promise<any>((res) => p.sock.emit(e, d, res));
  const roomCode = (await emit(a, 'create_room', { gameMode: 'COMPETITIVE', difficulty: 'easy' })).data.roomCode;
  await emit(b, 'join_room', { roomCode });

  assert.ok((await emit(a, 'set_ready', { roomCode, ready: true })).ok);
  await sleep(150);
  assert.deepEqual(b.state.room.ready, [a.id]);

  const playToWin = async () => {
    await sleep(150);
    const g = a.state.game;
    const path = dictionary.shortestPath(g.startWord, g.targetWord)!;
    for (const w of path.slice(1)) assert.ok((await emit(a, 'submit_word', { roomCode, word: w })).ok);
    await sleep(250);
    return g.id as string;
  };

  await emit(a, 'start_game', { roomCode });
  const first = await playToWin();
  assert.deepEqual(a.state.room.ready, []);
  assert.equal(a.state.result.id, first);
  assert.deepEqual(a.state.result, b.state.result); // consistent for both
  assert.equal(a.state.result.winnerId, a.id);
  assert.deepEqual([a.state.series.wins[a.id], a.state.series.wins[b.id]], [1, 0]);
  assert.equal(a.state.profiles[a.id].streak, 1);
  assert.ok(a.state.result.progress[a.id].unlocked.some((x: any) => x.id === 'first_win'));
  assert.deepEqual(a.state.result.progress[b.id].unlocked.filter((x: any) => x.id === 'first_win'), []);

  // a fresh load (refresh / reconnect) returns the identical result
  const again = (await (await fetch(`${URL}/api/rooms/${roomCode}`, { headers: { authorization: `Bearer ${b.token}` } })).json() as any).state;
  assert.deepEqual(again.result, b.state.result);

  await emit(a, 'request_rematch', { roomCode });
  await emit(b, 'request_rematch', { roomCode });
  const second = await playToWin();
  assert.notEqual(second, first);
  assert.equal(a.state.series.history.length, 2);
  assert.equal(a.state.profiles[a.id].streak, 2);

  const profile = await (await fetch(`${URL}/api/profile`, { headers: { authorization: `Bearer ${b.token}` } })).json() as any;
  assert.deepEqual([profile.totals.matches, profile.totals.wins, profile.totals.losses, profile.totals.winPct], [2, 0, 2, 0]);

  // quiz / uno rooms use the same rematch event
  const uno = (await emit(a, 'create_room', { gameType: 'UNO' })).data.roomCode;
  await emit(b, 'join_room', { roomCode: uno });
  assert.equal((await emit(a, 'request_rematch', { roomCode: uno })).error.code, 'NO_PREVIOUS_GAME');
  await emit(a, 'start_match', { roomCode: uno, gameType: 'UNO' });
  assert.equal((await emit(a, 'request_rematch', { roomCode: uno })).error.code, 'GAME_ALREADY_ACTIVE');
  a.sock.close(); b.sock.close();
});
