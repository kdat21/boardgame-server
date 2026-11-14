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
duplicate or leak a card, then boots a throwaway server and plays both games over
real sockets.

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

Every game offers a 3D tabletop and a 2D layout. Put `ViewToggle` from
`@boardgames/ui` in the game's top bar, branch on `useIs3d()`, and use
`CameraRig` from `@boardgames/ui/three` inside the game's `<Canvas>` so every
table moves the same way (orbit, pan, zoom, reset). Lazy-load the 3D view so
three.js is only fetched when it is shown.

Games with secret information (hands, peeks) must not broadcast their state:
use `sendTo(playerId, …)` and return a per-player view from `getState(playerId)`,
as `games/phao-tet` does. Shared look and components come from `@boardgames/ui`.

## Games

| Game | Players | Notes |
|---|---|---|
| Cờ Tỷ Phú | 2–4 | Property board game, 2D and 3D board |
| Pháo Tết | 2–8 | Card game: draw until someone hits a firecracker. The host picks the deck in the waiting room (presets or card by card); counts adjust to the number of players |

Pháo Tết house rule: if revivals or Pháo Song Sinh leave fewer firecrackers in
the deck than living players minus one, new ones are shuffled in, so every game
can end.
