# Closer

A private two-player game arena (built for long-distance couples and friends). In **Word Ladder** you change one letter at a time to climb from a start word to a target word.

* **Together** (`TURN_BASED`) – both players alternate turns on one shared ladder; reaching the target means you both win.
* **Head to head** (`COMPETITIVE`) – each player races on their own ladder from the same puzzle; first to the target wins. Opponent words stay hidden until the game ends.
* **How Well Do You Know Me?** – six questions (couple or friends pack); one answers about themselves, the other guesses. Picks stay secret until both have chosen.
* **Uno** – two-player rules: seven cards each; Skip, Reverse, +2 and +4 give another turn; Wild +4 only with no card of the colour in play; forget to call UNO and you can be caught (+2). One round per game. Hands never leave the server except your own.
* Player profile (wins, win rate, streaks, achievements), lobby with ready check, versus player cards, match countdown, victory/defeat screens, match history, rematches, custom challenges, optional private messages, mutable sound effects.

`frontend/` (Next.js 16, React 19, TypeScript, Tailwind 4, Framer Motion, Lucide) and `backend/` (Node, Express 5, TypeScript, Mongoose, Socket.IO) are independent projects.

Players choose a game first, then create or join a room. A room plays only the game it was created for (`gameType`).

## Run locally

Requires Node 20+ and MongoDB. Transactions need a **replica set**: use an Atlas cluster, or the bundled local one.

```bash
# 1. backend
cd backend
cp .env.example .env            # fill MONGODB_URI + JWT_SECRET (see below)
npm install
npm run db:dev                  # optional: local single-node replica set on :27018 (needs `mongod` installed)
npm run dev                     # API + Socket.IO on :4000

# 2. frontend (new terminal)
cd frontend
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:4000
npm install
npm run dev                     # http://localhost:3000
```

Local replica-set URI: `MONGODB_URI=mongodb://127.0.0.1:27018/ladder_of_love?replicaSet=rs0`.
Atlas URI: `mongodb+srv://<user>:<password>@<cluster>/ladder_of_love?retryWrites=true&w=majority` (add your host's IP – or `0.0.0.0/0` for Render/Railway – to Atlas Network Access).

Play with two browser **tabs**: each tab is its own player (the session lives in `sessionStorage`; a "Continue as …" shortcut appears for returning players). Or open the invite link on a phone.

### Tests

```bash
cd backend && npm run dev      # terminal 1
cd backend && npm test         # terminal 2 – end-to-end and rule tests with separate socket clients against real MongoDB
```

Covered: socket auth, input validation/sanitising, every move-validation rule, turn order, completion + stats/streaks, rematch, **concurrent submissions** (8 simultaneous copies of one move → exactly one applied; two racers on the final word → exactly one winner), **reconnection** (state + presence restored), **room isolation** (outsiders can't join/read/act/hear events; seat race with 5 strangers → one winner), custom challenge validation.

## Deploy

| Part | Where | Settings |
|---|---|---|
| Database | MongoDB Atlas (M0+ is a replica set) | create DB user, allow network access |
| Backend | Render / Railway (Web Service, root `backend`) | Build: `npm install --include=dev && npm run build` · Start: `npm start` · env from `.env.example` (`NODE_ENV=production`, `CLIENT_URL=https://<your-vercel-app>`) · health check `/api/health` |
| Frontend | Vercel (root `frontend`) | env `NEXT_PUBLIC_API_URL=https://<your-backend>` |

Run a **single backend instance**: Socket.IO rooms and presence live in that process's memory (no Redis or other cache is used). All game state is in MongoDB, so a restart only drops live connections, and clients reconnect and resync automatically.

## Environment variables (backend)

`MONGODB_URI`, `JWT_SECRET` (≥32 chars in production), `CLIENT_URL` (comma-separated origins), `PORT`, `NODE_ENV` – required. Optional: `LOG_LEVEL`, `JWT_EXPIRES_IN`, `WAITING_ROOM_TTL_MINUTES`, `ACTIVE_ROOM_TTL_HOURS`, `GAME_IDLE_ABANDON_MINUTES`, `USE_TRANSACTIONS`.

## Architecture

```
backend/src
  config/       env (zod-validated), logger (pino), db (Atlas connect, transaction helper)
  models/       User, GameRoom, Game, CoupleStatistics, LoveNote, CustomChallenge, GameEvent
  services/     dictionary (word graph), wordValidation, puzzle, game, room, stats, notes, challenge, state, maintenance, auth
  controllers/  thin HTTP handlers          routes/ + validators/ (zod) + middleware/ (auth, validate, rate limit, errors)
  sockets/      Socket.IO server: JWT handshake auth, event handlers, per-viewer emits
data/           dictionary.txt (30k words, 3–6 letters), common.txt (3k familiar words used for puzzle endpoints)
```

**Server is the only source of truth.** The client sends a word; the server validates it and returns the new state. Nothing about scores, winners or turns is accepted from the client.

**Word validation** (`wordValidation.service.ts`, pure & unit-testable): game active → correct player's turn → letters only → same length → exactly one letter changed → in dictionary → not already used in that ladder.

**Atomic, duplicate-safe moves.** A move is validated on a snapshot, then applied with one compare-and-set `findOneAndUpdate` guarded by `status`, `currentTurn`, the ladder's last word + move count, and `usedWords $ne word`. If anything changed in between the CAS misses and the move is re-read and re-validated, so a double-click, a retry or a race can never apply twice. The winning move also updates both players' `CoupleStatistics` in a **transaction** (pipeline-style upserts, so streaks/best times can't be lost).

**Puzzles** are generated by BFS over the dictionary word graph (preferring ladders made only of familiar words), re-verified step by step, and custom challenges are accepted only if a ladder provably exists.

**Realtime.** Client → server: `create_room`, `join_room`, `start_game`, `submit_word`, `send_love_note`, `request_rematch` (any game), `set_ready`, `leave_room` (+ `typing`). Server → client: `room_created`, `player_joined`, `player_disconnected`, `game_started`, `turn_changed`, `move_submitted`, `invalid_word`, `game_completed`, `love_note_received`, `opponent_typing`, `game_state_updated`. Every client event has an acknowledgement `{ok, data | error}`. Events are only ever emitted to the `room:<code>` channel, and every handler re-checks room membership in MongoDB. On every (re)connect the client re-emits `join_room` and receives the full latest state (reconnect = resync). Presence is derived from live sockets.

**Persistence / lifecycle.** Moves are stored on the game; invalid attempts, joins, disconnects and rematches go to an append-only `GameEvent` log (30-day TTL). Indexes include unique `roomCode`, `(roomId, playerId)` stats, history/timestamp indexes, a **partial unique index** that guarantees one ACTIVE game per room, and a **partial TTL index** that deletes rooms nobody ever joined. A sweeper (every 60 s) abandons idle games and closes expired rooms.

**Security.** Helmet, CORS allow-list, JSON body limit, zod validation with `.strict()` schemas on every REST body and socket payload, HTML/control-char stripping for names/notes, HTTP rate limiting (stricter on auth and room joining) plus per-user socket event throttling, JWT (HS256) guest sessions or email+password (bcrypt), non-members get 404 for rooms, secrets only via env.

**Results and statistics.** `services/results.service.ts` derives winners, scores, durations, streaks, personal bests and achievements from the persisted `Game` and `MatchSession` documents. Room state carries `result`, `series` and `profiles`; `GET /api/profile` returns the signed-in player's totals, achievements and recent matches. Nothing is counted on the client.

**Search (SEO).** Server-rendered home text, one page per game under `/games/<slug>` (copy in `frontend/src/lib/seo.ts`), `sitemap.xml`, `robots.txt`, share images, and `noindex` on private rooms. Set `NEXT_PUBLIC_SITE_URL` on the frontend host when you connect a domain.

## Adding a game

1. `backend/src/games/<name>/engine.ts`: implement `GameModule` (`create`, `apply`, `view`, `scores`) as pure rules, plus strict zod schemas for options and actions. Hide secrets in `view`.
2. Register it in `backend/src/games/index.ts`.
3. Add its types in `frontend/src/lib/types.ts`, an entry in `frontend/src/lib/games.ts`, a screen in `frontend/src/components/games/`, and its start options in `Lobby.tsx`.

The shared layer (`match.service.ts`, `MatchSession`) handles membership, one active game per room, atomic updates (version check), reconnection and cleanup. Socket events: `start_match`, `match_action`. The word ladder predates this and keeps its own `Game` model and events.

## Known limits

* Guest identity = JWT in the browser tab. If a player clears site data they cannot reclaim their seat (use email accounts via `POST /api/auth/register` + `/login` for durable identity; the UI currently only exposes guest play).
* Dictionary is a general English list (macOS `web2` ∪ common words) – generous, so a few obscure words are accepted.
* Joined rooms are closed (not deleted) after `ACTIVE_ROOM_TTL_HOURS` of inactivity so history and stats survive.
