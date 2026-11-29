# Board games

One repository for a small set of private multiplayer board games: one server,
one web app, shared client code, and one folder per game. Everything is served
from a single address.

```
apps/
  server/          Node + Socket.IO: rooms, seats, reconnection, limits
  web/             Vite app: picks the game from the URL (/co-ty-phu) and loads it
packages/
  client-core/     connection + session store, shared lobby and waiting room
  ui/              shared design system: theme.css, Modal, EventLog, buttons, useCountdown
games/
  co-ty-phu/
    engine/        rules and board data (plain JS; runs in the browser and on the server)
    client/        this game's screens: 2D and 3D board, HUD, modals
  phao-tet/
    engine/        card catalogue, deck presets, rules, bots (+ test/sim.js)
    client/        card table, hand, dialogs, deck settings
  co-ca-ngua/
    engine/        board geometry, rules, scoring, bots, turn flow (+ test/sim.js)
    client/        2D (SVG) and 3D boards, dice, players, rules settings, results
  vo-dai/
    engine/        real-time fight simulation (60 Hz), styles, moves, stages, items, bots (+ test/sim.js)
    client/        3D arena, keyboard input, prediction/interpolation, overlays
```

## Run

```bash
npm install
npm run build      # build the web app (again after client changes)
npm start          # server on http://localhost:3001, also serves the built app
```

Open `http://<your-ip>:3001`, enter a name and any room code, and press
**Vào phòng**. The first person to use a code creates the room and is host.

Development: `npm run dev:server` and `npm run dev` in two terminals. The dev
lobby points at port 3001 on the same host.

`npm test` plays hundreds of bot-only Pháo Tết games checking the rules never lose,
duplicate or leak a card, then plays a few thousand bot-only Cờ Cá Ngựa games
across every combination of house rules, then boots a throwaway server and plays
all three games over real sockets.

## Deploying the web app to Vercel

`vercel.json` builds `apps/web` and serves it as a static site (every path falls back to
the app, so `/vo-dai` and the other game links work). Practice mode against bots runs
entirely in the browser, so it works there on its own.

Online rooms need the game server (`apps/server`), which Vercel cannot run: it keeps
rooms in memory and holds Socket.IO connections open. Host it on a service that runs a
long-lived Node process (Render, Railway, Fly.io, a VPS…) with `npm install && npm start`,
then set **`VITE_GAME_SERVER_URL`** in the Vercel project (e.g. `https://my-server.example.com`)
and redeploy; the lobby will connect there by default. Set the server's `CORS_ORIGIN` to
the Vercel address if you don't want it open to every site.

## Server settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | HTTP and Socket.IO port |
| `MAX_USERS` | `50` | People seated across all rooms and games at once |
| `DEFAULT_GAME` | `co-ty-phu` | Game for clients that don't send `game` in `JOIN_ROOM` |
| `CORS_ORIGIN` | `*` | Allowed browser origin(s) |
| `EMPTY_ROOM_TTL_MS` | `300000` | Delete a room this long after everyone disconnects |
| `FINISHED_ROOM_TTL_MS` | `600000` | Delete a finished game's room after this long |
| `CLIENT_DIST` | `apps/web/dist` | Built web app to serve; empty string disables |

`GET /health` returns online users, rooms and registered games as JSON.

## How rooms behave

- **Join** — `JOIN_ROOM { roomId, name, color, clientId, game }`. Room codes are
  case-insensitive. The reply is `JOIN_ROOM { playerId, roomId, game, state }`.
- **Identity** — `clientId` is a private id kept per browser tab. The server maps
  it to the public `playerId` used in game state.
- **Before the start** — leaving frees the seat; the host role passes on.
- **During a game** — a dropped connection keeps the seat. The player is marked
  `connected: false`, their turns are played for them, and joining again with
  the same `clientId` restores the seat and state.
- **Refusals** — `ERROR { code, message, fatal: true }` with `code` one of
  `bad_request`, `server_full`, `room_full`, `in_progress`, `unknown_game`,
  `wrong_game` (the room code is in use by another game).
- Every other client event is passed to the room's game.

All state is in memory: restarting the server ends every game in progress.

## Adding a game

1. `games/<id>/engine/` — the rules as plain JS, with a `package.json` named
   `@games/<id>-engine`.
2. `games/<id>/client/` — a package named `@games/<id>-client` whose default
   export is the game's React component. Use `session`, `useSession` and
   `Lobby` from `@boardgames/client-core` for connecting and the lobby; see
   `games/co-ty-phu/client/services/socket.js` for the pattern.
3. Server: add `apps/server/src/games/<id>.js` (the interface is documented at
   the top of `apps/server/src/games/index.js`) and list it in that file.
4. Web: add an entry to `apps/web/src/games.js` and the client package to
   `apps/web/package.json`.
5. `npm install` to link the new packages.

With one game registered, `/` opens it directly; from two games on, `/` shows a
picker.

Board games offer a 3D tabletop and a 2D layout (Võ Đài, a real-time fighter, is 3D only). Put `ViewToggle` from
`@boardgames/ui` in the game's top bar, branch on `useIs3d()`, and use
`CameraRig` from `@boardgames/ui/three` inside the game's `<Canvas>` so every
table moves the same way (orbit, pan, zoom, reset). Lazy-load the 3D view so
three.js is only fetched when it is shown.

Characters: `characterSelect()` from `@boardgames/ui` gives a lobby the shared
character list, a default and a live preview (`<Lobby {...characterSelect({ defaultId })} gameId="…" />`);
draw a player's pick with `<Figure>` from `@boardgames/ui/three`.

Real-time games run their own fixed-step loop in the engine and send snapshots with
`broadcast(event, data, { volatile: true })`, so a slow client skips stale ones;
see `games/vo-dai` for inputs, snapshots, prediction and interpolation.

Games with secret information (hands, peeks) must not broadcast their state:
use `sendTo(playerId, …)` and return a per-player view from `getState(playerId)`,
as `games/phao-tet` does. Shared look and components come from `@boardgames/ui`.

## Games

| Game | Players | Notes |
|---|---|---|
| Cờ Tỷ Phú | 2–4 | Property board game, 2D and 3D board |
| Pháo Tết | 2–8 | Card game: draw until someone hits a firecracker. The host picks the deck in the waiting room (presets or card by card); counts adjust to the number of players |
| Võ Đài Hỗn Chiến | 2–6 | Real-time platform fighter, keyboard only (phones and tablets get a "needs a keyboard" screen). Knock opponents off the stage; stock or timed matches, 6 fighting styles, 3 stages, items, bots |
| Cờ Cá Ngựa | 2–4 | Race four horses round a 56-square track and up a 6-step home column, kicking opponents back to their stables. The host sets the house rules and can add bots in the waiting room |

Pháo Tết house rule: if revivals or Pháo Song Sinh leave fewer firecrackers in
the deck than living players minus one, new ones are shuffled in, so every game
can end.

Cờ Cá Ngựa rules (defaults first; the host can change each one):

- **Leaving the stable** needs a 6 (or 1 or 6).
- **No jumping**: a horse may not pass over any other horse, on the track or in
  the home column (or jumping allowed).
- **Capture**: landing exactly on an opponent sends it back to its stable. A horse
  coming out also kicks an opponent sitting on its start square (or that square
  blocks it).
- **Home column, exact**: from its gate a horse rolls *n* to reach step *n*; after
  that, reaching step *k* needs exactly *k* (or free climb: move up by the roll).
- **Dice**: one die, an extra roll on a 6. With two dice each die is its own move,
  a double rolls again, and a double 6 brings two horses out (they may share the
  start square). At most three extra rolls in a row.
- **Going back** (off by default): a horse on the track may move backwards by the
  roll, never behind its own start square — either only to kick a horse behind
  it, or freely.
- **Winning**: all four horses on home steps 3–6. In a **timed** game (5–30
  minutes) the game also ends when the clock runs out, and players are ranked by
  points: home points (the sum of their horses' home step numbers) first, then
  track points (the sum of the squares their horses on the track have covered).
  The results table shows both for everyone, in every game.
- Turns go counter-clockwise, the way the horses run. Two players sit opposite each other.

Võ Đài Hỗn Chiến (an original fighter in the style of classic Flash-era platform brawlers):

- **Controls**: A D move, W or Space jump (twice in the air), S fast fall / drop
  through a ledge, J attack (with a direction: strong attack; in the air: aerials),
  K special, W + K ultimate, L or Shift shield (+ direction: roll), shield + attack
  grab (then a direction throws, attack knees; the victim mashes to slip out).
  Arrow keys + Z / X / C work too.
- **Ledges**: falling past a corner of the stage catches the ledge (one fighter per
  ledge), which gives back a jump and the ultimate. From there: toward the stage climbs,
  attack climbs with a kick, jump leaps, shield rolls in, away or down lets go.
- **Animation**: the lobby figures are rigged (head, arms, legs; `rig` on `<Figure>`), so
  fighters run, punch, kick, hang, throw and flail; the horse and plain pawn, which have no
  limbs, lean and squash instead.
- **Damage**: every hit adds %. The more % a fighter has, the further hits launch
  them; leaving the screen costs a life (stock mode) or a point (timed mode: KOs
  minus falls). A shield blocks hits but wears down and breaks if overused.
- **Styles** (the lobby figure is only cosmetic), each with its special (K) and
  ultimate (W + K):
  - Võ sĩ: balanced; lunge punch · *Long Quyền Thăng Thiên*, a rising spin that hits
    both sides several times, then launches, and swats away orbs.
  - Lốc xoáy: fast, three jumps; dash · *Vũ Điệu Lốc Xoáy*, a steerable whirlwind that
    pulls fighters in, then flings them out.
  - Lực sĩ: heavy; ground slam · *Thiên Thạch Giáng Thế*, a leap with super armour that
    crashes down with a shockwave if there is ground below (over the void it is just a leap).
  - Pháp sư: ranged; energy orb · *Lôi Thần Giáng*, lightning bolts that strike ahead and stun.
  - Kiếm khách: longest reach; *Thế Thủ*, a counter stance that cuts back at melee hits and
    reflects orbs · *Nhất Kiếm Đoạn Không*, an untouchable dash-slash (diagonally up in the air):
    everyone on the line freezes, then the cut lands.
  - Pháo thủ: controls space; *Đặt Pháo* plants a firecracker (two at most; opponents see them
    dimmed) that pops whoever comes near · *Pháo Hoa Giao Thừa*, a rocket ride up and a fan of
    firework shells bursting below.
  Every style card in the waiting room explains its K and W + K. Balance is checked in
  `npm test`: a 1-vs-1 bot round-robin between all six styles must keep every win rate at 33–67%.
- **Ultimates and the Nộ meter**: an ultimate works once per jump and has a 6-second
  cooldown, except off the stage, where it is the way back and always works. The Nộ
  bar under each damage % fills slowly by itself and faster when dealing or taking
  damage (about 80 s in a busy fight); when full, W + K fires the super version —
  bigger, stronger — and empties it.
- **Stages**: Vịnh Hạ Long, Phố cổ Hội An, Ruộng bậc thang. **Items** (optional):
  bánh chưng heals 40%, rượu sâm adds 35% power for 8 seconds.
- **Network**: the server simulates at 60 Hz and sends snapshots 30 times a
  second; each client predicts its own fighter and draws the others slightly in
  the past, interpolated. A disconnected fighter is played by a bot until they return.
