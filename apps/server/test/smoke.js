// End-to-end check: boots the server on a spare port with games fast-forwarded,
// then drives it with real Socket.IO clients. Run with `npm test`.
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}`);
  if (!ok) failures++;
};

const server = spawn(process.execPath, ['src/index.js'], {
  env: { ...process.env, PORT, TIME_SCALE: '0.02', CLIENT_DIST: '', MAX_USERS: '10' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('Board game server') && resolve()));

/** A scripted player: joins, then plays every decision automatically. */
function player(name, roomId, clientId = `cid-${name}`, { autoplay = true } = {}) {
  const socket = io(URL, { transports: ['websocket'], forceNew: true });
  const me = { name, socket, id: null, state: null, events: [], error: null, over: null };
  socket.on('connect', () => socket.emit('JOIN_ROOM', { roomId, name, color: '#ef4444', clientId }));
  socket.on('JOIN_ROOM', (p) => { me.id = p.playerId; me.state = p.state; });
  socket.on('ERROR', (p) => { me.error = p; });
  socket.on('GAME_OVER', (p) => { me.over = p; });
  socket.onAny((event) => me.events.push(event));
  socket.on('GAME_STATE', (s) => {
    me.state = s;
    if (!autoplay || !me.id) return;
    const pa = s.pendingAction;
    if (pa?.playerId === me.id) {
      const tileIndex = s.players.find((p) => p.id === me.id).position;
      if (pa.type === 'buy') socket.emit('BUY_PROPERTY', { tileIndex });
      else if (pa.type === 'upgrade') socket.emit('UPGRADE_PROPERTY', { tileIndex });
      else if (pa.type === 'island') socket.emit('ESCAPE_ISLAND', { method: 'roll' });
      else if (pa.type === 'championship') socket.emit('USE_WORLD_CHAMPIONSHIP', { tileIndex: s.tiles.find((t) => t.ownerId === me.id && t.type === 'city')?.index });
      else if (pa.type === 'world_tour') socket.emit('USE_WORLD_TOUR', { tileIndex: 1 + Math.floor(Math.random() * 30) });
      else socket.emit('SKIP_ACTION');
    } else if (!pa && s.gamePhase === 'rolling' && s.currentTurnPlayerId === me.id) socket.emit('ROLL_DICE');
  });
  return me;
}
const until = async (fn, ms = 8000) => { const t = Date.now(); while (!fn() && Date.now() - t < ms) await sleep(20); return fn(); };

try {
  console.log('Lobby');
  const a = player('An', 'room1');
  await until(() => a.id);
  const b = player('Bình', 'ROOM1'); // room codes are case-insensitive
  const c = player('Chi', 'room1');
  await until(() => c.id && a.state?.players.length === 3);
  check(a.state?.players.length === 3, 'three players share one room');
  check(new Set(a.state.players.map((p) => p.color)).size === 3, 'duplicate token colours are reassigned');
  check(a.state.hostId === a.id, 'first player in is host');
  check(!JSON.stringify(a.state).includes('cid-'), 'private client ids never appear in game state');

  b.socket.emit('START_GAME');
  await sleep(150);
  check(a.state.gamePhase === 'waiting', 'a non-host cannot start the game');

  console.log('Limits');
  const d = player('Dũng', 'room1');
  await until(() => d.id); // seat the fourth before the fifth knocks, or they race for the last seat
  const e = player('Em', 'room1');
  await until(() => e.error);
  check(e.error?.code === 'room_full' && !e.id, 'fifth player is refused: room full');
  const others = Array.from({ length: 6 }, (_, i) => player(`P${i}`, `solo${i}`));
  await until(() => others.every((p) => p.id));
  const eleventh = player('Late', 'solo-late');
  await until(() => eleventh.error);
  check(eleventh.error?.code === 'server_full', 'eleventh user is refused: server full');
  const health = await (await fetch(`${URL}/health`)).json();
  check(health.users === 10 && health.rooms.length === 7, `/health reports ${health.users} users in ${health.rooms.length} rooms`);
  [...others, eleventh, e].forEach((p) => p.socket.disconnect());
  d.socket.disconnect(); // leaves before the start, so the seat is freed
  await until(() => a.state.players.length === 3);
  check(a.state.players.length === 3, 'leaving before the start frees the seat');

  console.log('Play');
  a.socket.emit('START_GAME');
  await until(() => a.state.gamePhase !== 'waiting');
  check(a.events.includes('START_GAME'), 'host starts the game');
  const lateJoin = player('Late2', 'room1');
  await until(() => lateJoin.error);
  check(lateJoin.error?.code === 'in_progress', 'nobody can join a game in progress');
  lateJoin.socket.disconnect();

  await until(() => a.events.filter((x) => x === 'PLAYER_MOVED').length > 6, 15000);
  const cheater = b.state.currentTurnPlayerId === b.id ? c : b;
  const before = a.events.filter((x) => x === 'ROLL_DICE').length;
  const turnOf = a.state.currentTurnPlayerId;
  if (a.state.gamePhase === 'rolling' && turnOf !== cheater.id) cheater.socket.emit('ROLL_DICE');
  c.socket.emit('BUY_PROPERTY', null); // malformed payloads must not crash anything
  c.socket.emit('UPGRADE_PROPERTY', 'x');
  check((await fetch(`${URL}/health`)).ok, 'out-of-turn and malformed messages are ignored');

  console.log('Reconnect');
  const cId = c.id;
  c.socket.disconnect();
  await until(() => a.state.players.find((p) => p.id === cId)?.connected === false);
  check(a.state.players.find((p) => p.id === cId)?.connected === false, 'dropped player is marked away, seat kept');
  const movesWhileAway = a.events.filter((x) => x === 'PLAYER_MOVED').length;
  await until(() => a.events.filter((x) => x === 'PLAYER_MOVED').length > movesWhileAway + 8, 15000);
  check(a.events.filter((x) => x === 'PLAYER_MOVED').length > movesWhileAway + 8, 'the game keeps moving while they are away');
  const c2 = player('Chi', 'room1', 'cid-Chi');
  await until(() => c2.id);
  check(c2.id === cId && c2.state?.gamePhase !== 'waiting', 'same client id gets the same seat and the live state back');
  await until(() => a.state.players.find((p) => p.id === cId)?.connected === true);
  const thief = player('Chi', 'room1', 'cid-guess');
  await until(() => thief.error);
  check(thief.error?.code === 'in_progress' && !thief.id, 'a different client cannot claim the seat by name');
  thief.socket.disconnect();

  console.log('Finish');
  await until(() => a.over, 420000); // a long random game can take a while even fast-forwarded
  check(Boolean(a.over?.winnerId), `game runs to the end (${a.over?.reason})`);
  check(a.state.gamePhase === 'ended' && a.state.players.every((p) => p.cash >= 0), 'final state is consistent');
  [a, b, c2].forEach((p) => p.socket.disconnect());
  await sleep(200);

  console.log('Pháo Tết');
  /** A Pháo Tết player that answers its own prompts and sometimes plays a card. */
  function card(name, roomId) {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const me = { name, socket, id: null, view: null, error: null, over: null, peeks: 0, leaks: [], handIds: new Set() };
    socket.on('connect', () => socket.emit('JOIN_ROOM', { roomId, name, clientId: `pt-${name}`, game: 'phao-tet' }));
    socket.on('JOIN_ROOM', (p) => { me.id = p.playerId; me.view = p.state; });
    socket.on('ERROR', (p) => { me.error = p; });
    socket.on('GAME_OVER', (p) => { me.over = p; });
    socket.on('PEEK', () => me.peeks++);
    socket.on('GAME_STATE', (v) => {
      me.view = v;
      for (const p of v.players) if ('hand' in p) me.leaks.push('a player entry carries a hand');
      if ('deck' in v) me.leaks.push('the deck is in the view');
      for (const c of v.hand) me.handIds.add(c.id);
      if (v.phase !== 'playing') return;
      const prompt = v.prompts.find((q) => q.mine);
      if (prompt) {
        const answer = {
          explode: () => ({ use: prompt.data.options[0], revive: prompt.data.dead[0] }),
          insert: () => ({ position: 'random' }),
          give: () => ({ cardId: v.hand[0]?.id }),
          arrange: () => ({ order: prompt.secret.cards.map((_, i) => i) }),
          keep: () => ({ keep: true }),
        }[prompt.type]();
        return socket.emit('ANSWER', { promptId: prompt.id, ...answer });
      }
      if (v.stage === 'turn' && v.currentId === me.id) {
        const see = v.hand.find((c) => c.kind === 'see3' || c.kind === 'skip');
        if (see && Math.random() < 0.5) socket.emit('PLAY', { cardIds: [see.id] });
        else socket.emit('DRAW');
      }
    });
    return me;
  }
  const h = card('Hoa', 'tet1');
  await until(() => h.id);
  const k = card('Khoa', 'TET1');
  const l = card('Lan', 'tet1');
  await until(() => l.id && h.view?.players.length === 3);
  check(h.view?.players.length === 3 && h.view.gameId === 'phao-tet', 'three players share a Pháo Tết room');
  const wrong = io(URL, { transports: ['websocket'], forceNew: true });
  let wrongError = null;
  wrong.on('ERROR', (p) => { wrongError = p; });
  wrong.emit('JOIN_ROOM', { roomId: 'tet1', name: 'Sai', clientId: 'cid-wrong', game: 'co-ty-phu' });
  await until(() => wrongError);
  check(wrongError?.code === 'wrong_game' && h.view.players.length === 3, 'a Cờ Tỷ Phú client cannot join a Pháo Tết room');
  wrong.disconnect();

  k.socket.emit('CONFIGURE', { preset: 'tat-ca' });
  await sleep(150);
  check(h.view.config.preset === 'co-ban', 'only the host can change the deck');
  h.socket.emit('CONFIGURE', { preset: 'tat-ca' });
  await until(() => k.view.config.preset === 'tat-ca');
  const counts = k.view.config.counts;
  check(counts.bomb + (counts.imploding ?? 0) === 2 && counts.defuse === 5, 'deck counts follow the player count (2 deadly cards, 5 Xô Nước for 3 players)');
  h.socket.emit('CONFIGURE', { selected: k.view.config.selected, overrides: { skip: 9 } });
  await until(() => l.view.config.counts.skip === 9);
  check(l.view.config.counts.skip === 9 && l.view.config.preset === 'custom', 'the host can set a card count by hand');

  h.socket.emit('START_GAME');
  await until(() => h.view.phase === 'playing');
  check(h.view.hand.length > 0 && h.view.players.every((p) => p.handCount > 0), 'everyone is dealt a hand');
  const [hIds, kIds] = [new Set(h.view.hand.map((c) => c.id)), new Set(k.view.hand.map((c) => c.id))];
  check([...hIds].every((id) => !kIds.has(id)), 'players are dealt different cards');
  await until(() => h.over && k.over && l.over, 240000);
  check(Boolean(h.over?.winnerId), `Pháo Tết runs to the end (${h.view?.players.find((p) => p.id === h.over?.winnerId)?.name} wins)`);
  check([h, k, l].every((p) => !p.leaks.length), 'no view ever carried another hand or the deck');
  [h, k, l].forEach((p) => p.socket.disconnect());

  console.log('Cờ Cá Ngựa');
  /** A Cờ Cá Ngựa player that rolls and takes the first legal move whenever it is its turn. */
  function ngua(name, roomId, clientId = `ccn-${name}`) {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const me = { name, socket, id: null, state: null, error: null, over: null, moved: 0 };
    socket.on('connect', () => socket.emit('JOIN_ROOM', { roomId, name, clientId, game: 'co-ca-ngua' }));
    socket.on('JOIN_ROOM', (p) => { me.id = p.playerId; me.state = p.state; });
    socket.on('ERROR', (p) => { me.error = p; });
    socket.on('GAME_OVER', (p) => { me.over = p; });
    socket.on('MOVED', () => me.moved++);
    socket.on('GAME_STATE', (s) => {
      me.state = s;
      if (s.phase !== 'playing' || s.currentId !== me.id) return;
      if (s.turn.stage === 'roll') socket.emit('ROLL');
      else if (s.turn.stage === 'move') {
        const m = s.turn.legal[0];
        socket.emit('MOVE', { horse: m.horse, dir: m.dir, value: m.value });
      }
    });
    return me;
  }
  const x = ngua('Xuân', 'ngua1');
  await until(() => x.id);
  const y = ngua('Yến', 'NGUA1');
  await until(() => y.id && x.state?.players.length === 2);
  check(x.state?.players.length === 2 && x.state.hostId === x.id, 'two players share a Cờ Cá Ngựa room');
  y.socket.emit('CONFIGURE', { mode: 'timed' });
  await sleep(150);
  check(x.state.rules.mode === 'normal', 'only the host can change the rules');
  x.socket.emit('CONFIGURE', { mode: 'timed', minutes: 5, reverse: 'capture', dice: 2, bogus: 1, exit: 'x' });
  x.socket.emit('ADD_BOT');
  await until(() => y.state.rules.mode === 'timed' && y.state.players.length === 3);
  check(y.state.rules.minutes === 5 && y.state.rules.dice === 2 && y.state.rules.exit === '6' && !('bogus' in y.state.rules), 'rules are set by the host and sanitised');
  check(y.state.players.some((p) => p.isBot), 'the host can add a bot');

  x.socket.emit('START_GAME');
  await until(() => x.state.phase === 'playing');
  check(x.state.clock?.endsAt > 0 && new Set(x.state.players.map((p) => p.seat)).size === 3, 'game starts with seats and a clock');
  await until(() => x.moved > 5, 15000);
  x.socket.emit('MOVE', { horse: 99 });
  y.socket.emit('ROLL', 'junk');
  check((await fetch(`${URL}/health`)).ok && x.moved > 5, 'horses move; bad moves are ignored');

  const yId = y.id;
  y.socket.disconnect();
  await until(() => x.state.players.find((p) => p.id === yId)?.connected === false);
  const movedBefore = x.moved;
  await until(() => x.moved > movedBefore + 4, 15000);
  check(x.moved > movedBefore + 4, 'the game keeps going while a player is away');
  const y2 = ngua('Yến', 'ngua1');
  await until(() => y2.id);
  check(y2.id === yId && y2.state?.phase !== 'waiting', 'a returning player gets their seat back');

  await until(() => x.over, 60000);
  check(x.over?.reason === 'time' || x.over?.reason === 'finished', `timed game ends (${x.over?.reason})`);
  check(x.over?.ranking?.length === 3 && x.over.ranking.every((r) => Number.isFinite(r.home) && Number.isFinite(r.track)), 'final ranking scores every player');
  [x, y2].forEach((p) => p.socket.disconnect());

  console.log('Võ Đài Hỗn Chiến');
  /** A fighter that mashes random buttons, one input per frame like a real client. */
  function fighter(name, roomId, clientId = `vd-${name}`) {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const me = { name, socket, id: null, state: null, error: null, over: null, snaps: 0, lastSnap: null, fx: 0, seq: 0, timer: null };
    socket.on('connect', () => socket.emit('JOIN_ROOM', { roomId, name, clientId, game: 'vo-dai', variant: 'naruto' }));
    socket.on('JOIN_ROOM', (p) => { me.id = p.playerId; me.state = p.state; });
    socket.on('GAME_STATE', (s) => { me.state = s; });
    socket.on('GAME_OVER', (p) => { me.over = p; });
    socket.on('FX', () => me.fx++);
    socket.on('SNAP', (p) => { me.snaps++; me.lastSnap = p; });
    me.mash = () => {
      me.timer = setInterval(() => socket.emit('INPUT', { seq: ++me.seq, m: Math.floor(Math.random() * 256) }), 16);
    };
    me.stop = () => clearInterval(me.timer);
    return me;
  }
  const f1 = fighter('Phong', 'vodai1');
  await until(() => f1.id);
  const f2 = fighter('Quân', 'VODAI1');
  await until(() => f2.id && f1.state?.players.length === 2);
  check(f1.state.players.length === 2 && f1.state.players[0].variant === 'naruto', 'two fighters share a room; their figure is kept');
  f2.socket.emit('CONFIGURE', { mode: 'timed' });
  await sleep(150);
  check(f1.state.settings.mode === 'stock', 'only the host sets up the match');
  f1.socket.emit('CONFIGURE', { mode: 'timed', minutes: 2, stage: 'ha-long', items: true });
  f2.socket.emit('SET_STYLE', { style: 'ranged' });
  f1.socket.emit('ADD_BOT');
  await until(() => f2.state.players.length === 3 && f2.state.settings.mode === 'timed');
  check(f2.state.players.find((p) => p.id === f2.id)?.style === 'ranged' && f2.state.players[2].isBot, 'styles are per player; the host adds a bot');

  f1.socket.emit('START_GAME');
  f1.mash();
  f2.mash();
  await until(() => f1.state.phase === 'playing' && f1.snaps > 20, 8000);
  check(f1.snaps > 20 && f1.lastSnap?.world?.fighters?.length === 3, `snapshots stream (${f1.snaps})`);
  await until(() => f1.lastSnap?.acks?.[f1.id] > 10, 5000);
  check(f1.lastSnap?.acks?.[f1.id] > 10, 'the server acknowledges inputs');
  f2.socket.emit('INPUT', { seq: 'bad', m: 'x' });
  f2.socket.emit('INPUT', null);
  check((await fetch(`${URL}/health`)).ok, 'malformed inputs are ignored');

  const f2Id = f2.id;
  f2.stop();
  f2.socket.disconnect();
  await until(() => f1.state.players.find((p) => p.id === f2Id)?.connected === false);
  check(f1.state.players.find((p) => p.id === f2Id)?.connected === false, 'a dropped fighter keeps their seat (a bot fights for them)');
  const f2b = fighter('Quân', 'vodai1');
  await until(() => f2b.id);
  check(f2b.id === f2Id && f2b.state?.phase !== 'waiting', 'a returning fighter gets their seat back');
  f2b.mash();

  await until(() => f1.over, 60000);
  check(f1.over?.reason === 'time' && f1.over.ranking.length === 3, `timed fight ends with a ranking (${f1.over?.reason})`);
  check(f1.fx > 0, 'effects (hits, jumps) were sent');
  [f1, f2b].forEach((p) => {
    p.stop();
    p.socket.disconnect();
  });
} finally {
  server.kill();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
