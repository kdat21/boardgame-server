// Võ Đài room engine: the lobby, the match loop and the wire. Transport-agnostic and
// dependency-free; the server runs one per room and the browser one for practice.
//
// WIRE CONTRACT
//   client → server                         server → client
//   CONFIGURE { ...settings }  host, lobby  GAME_STATE  room state: players, settings, phase, result
//   SET_STYLE { style }        own, lobby   START_GAME { state }
//   ADD_BOT / REMOVE_BOT { id }  host       SNAP { tick, world, acks, inputs }   every `snapEvery` ticks (volatile)
//   START_GAME                 host         FX { tick, events }  hits, KOs… (reliable, for effects and sounds)
//   INPUT { seq, m }  one per client frame  GAME_OVER { reason, ranking }
//                                           LOG { message, tone }
//
// Inputs: each client sends its button mask every frame, numbered by `seq`. The server
// consumes one queued input per tick for that player (repeating the last one when the
// queue is empty) and reports the last consumed `seq` in `acks`, so the client can replay
// the inputs the server has not seen yet on top of the snapshot (prediction).

import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  STAGE_IDS,
  STYLE_IDS,
  TICK_RATE,
  sanitizeSettings,
} from './data.js';
import { botInput } from './bots.js';
import { createWorld, standings, step } from './sim.js';

const TICK_MS = 1000 / TICK_RATE;
const COUNTDOWN_TICKS = 3 * TICK_RATE;
const MAX_QUEUE = 8; // inputs waiting for a player; older ones are dropped if a client runs fast
const BOT_NAMES = ['Máy Sấm Sét', 'Máy Bão Táp', 'Máy Thần Phong', 'Máy Hổ Báo', 'Máy Kình Ngư', 'Máy Hỏa Long'];

export class VoDaiEngine {
  /**
   * @param emit(event, payload, opts?)  to everyone in the room; opts.volatile marks droppable snapshots
   * @param humanTimeouts  let a bot fight for disconnected players (server games)
   * @param timeScale      multiplies real time; < 1 runs matches faster (tests)
   * @param snapEvery      send a snapshot every this many ticks
   */
  constructor({ emit, roomId = 'practice', humanTimeouts = false, timeScale = 1, random = Math.random, snapEvery = 2 }) {
    this.emitRaw = emit;
    this.humanTimeouts = humanTimeouts;
    this.timeScale = timeScale;
    this.random = random;
    this.snapEvery = snapEvery;
    this.timer = null;
    this.closed = false;
    this.world = null;
    this.queues = new Map(); // playerId → [{ seq, m }]
    this.last = new Map(); // playerId → { seq, m }
    this.botMemory = new Map();
    this.s = {
      roomId,
      hostId: null,
      phase: 'waiting', // waiting | countdown | playing | ended
      settings: { ...DEFAULT_SETTINGS },
      players: [], // { id, name, color, variant, style, isBot, connected }
      stage: null,
      startTick: COUNTDOWN_TICKS,
      result: null, // { reason, ranking }
    };
  }

  get state() {
    return this.s;
  }

  emit(event, payload, opts) {
    this.emitRaw(event, payload, opts);
  }

  log(message, tone = 'info') {
    this.emit('LOG', { message, tone });
  }

  sync() {
    this.emit('GAME_STATE', structuredClone(this.s));
  }

  player(id) {
    return this.s.players.find((p) => p.id === id);
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }

  act(playerId, event, payload) {
    const p = payload && typeof payload === 'object' ? payload : {};
    const handler = {
      START_GAME: this.start,
      CONFIGURE: this.configure,
      SET_STYLE: this.setStyle,
      ADD_BOT: this.addBot,
      REMOVE_BOT: this.removeBot,
      INPUT: this.input,
    }[event];
    if (handler) handler.call(this, playerId, p);
  }

  // --- lobby ------------------------------------------------------------------------------
  addPlayer({ id, name, color, variant, isBot = false, style }) {
    const { players } = this.s;
    if (this.s.phase !== 'waiting' || players.length >= MAX_PLAYERS || this.player(id)) return null;
    const taken = new Set(players.map((p) => p.color));
    const player = {
      id,
      name: String(name || `Người chơi ${players.length + 1}`).slice(0, 24),
      color: color && PLAYER_COLORS.some((c) => c.hex === color) && !taken.has(color) ? color : PLAYER_COLORS.find((c) => !taken.has(c.hex))?.hex,
      variant: typeof variant === 'string' && variant ? variant.slice(0, 24) : null,
      style: STYLE_IDS.includes(style) ? style : isBot ? STYLE_IDS[Math.floor(this.random() * STYLE_IDS.length)] : 'brawler',
      isBot,
      connected: true,
    };
    players.push(player);
    if (!this.s.hostId && !isBot) this.s.hostId = id;
    return player;
  }

  removePlayer(id) {
    if (this.s.phase !== 'waiting') return;
    this.s.players = this.s.players.filter((p) => p.id !== id);
    if (this.s.hostId === id) this.s.hostId = this.s.players.find((p) => !p.isBot)?.id ?? null;
    if (!this.s.hostId) this.s.players = [];
  }

  setConnected(id, connected) {
    const p = this.player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (!connected) this.queues.set(id, []);
    this.sync();
  }

  isHostInLobby(playerId) {
    return playerId === this.s.hostId && this.s.phase === 'waiting';
  }

  configure(playerId, settings) {
    if (!this.isHostInLobby(playerId)) return;
    this.s.settings = sanitizeSettings(settings, this.s.settings);
    this.sync();
  }

  setStyle(playerId, { style }) {
    const p = this.player(playerId);
    if (!p || this.s.phase !== 'waiting' || !STYLE_IDS.includes(style)) return;
    p.style = style;
    this.sync();
  }

  addBot(playerId, { style } = {}) {
    if (!this.isHostInLobby(playerId)) return;
    const used = new Set(this.s.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Máy ${this.s.players.length + 1}`;
    if (this.addPlayer({ id: `bot-${Math.floor(this.random() * 1e9).toString(36)}`, name, isBot: true, style })) this.sync();
  }

  removeBot(playerId, { id }) {
    if (!this.isHostInLobby(playerId) || !this.player(id)?.isBot) return;
    this.removePlayer(id);
    this.sync();
  }

  // --- the match ----------------------------------------------------------------------------
  start(playerId) {
    if (!this.isHostInLobby(playerId) || this.s.players.length < MIN_PLAYERS) return;
    const { settings } = this.s;
    const stage = settings.stage === 'random' ? STAGE_IDS[Math.floor(this.random() * STAGE_IDS.length)] : settings.stage;
    this.s.stage = stage;
    this.world = createWorld({
      stage,
      mode: settings.mode,
      stocks: settings.stocks,
      minutes: settings.minutes,
      fighters: this.s.players.map((p) => ({ id: p.id, style: p.style })),
      items: settings.items,
      seed: Math.floor(this.random() * 2 ** 32),
    });
    // The countdown runs on the same clock: ticks before `startTick` are frozen.
    this.countdown = COUNTDOWN_TICKS;
    this.s.phase = 'countdown';
    this.emit('START_GAME', { state: structuredClone(this.s) });
    this.sync();
    this.snapshot();
    this.log(settings.mode === 'stock' ? `Đấu mạng: mỗi người ${settings.stocks} mạng.` : `Đấu giờ: ${settings.minutes} phút.`, 'good');
    this.runLoop();
  }

  /** Fixed-step loop: as many ticks as real time (× timeScale) calls for, then sleep. */
  runLoop() {
    const frame = TICK_MS * this.timeScale;
    this.loopStart = Date.now();
    this.ticksRun = 0;
    const loop = () => {
      if (this.closed || this.s.phase === 'ended') return;
      const due = Math.floor((Date.now() - this.loopStart) / frame) - this.ticksRun;
      for (let i = 0; i < Math.min(due, 10); i++) {
        this.tick();
        this.ticksRun++;
        if (this.s.phase === 'ended') return;
      }
      if (due > 10) this.ticksRun += due - 10; // fell far behind (paused tab): skip ahead instead of racing
      this.timer = setTimeout(loop, Math.max(1, frame / 2));
    };
    this.timer = setTimeout(loop, frame);
  }

  /** Inputs from a client: one per client frame. */
  input(playerId, { seq, m }) {
    if (!this.world || this.s.phase === 'ended' || !Number.isInteger(seq) || !Number.isInteger(m)) return;
    if (!this.player(playerId) || this.player(playerId).isBot) return;
    const q = this.queues.get(playerId) ?? [];
    if (seq <= (q.at(-1)?.seq ?? this.last.get(playerId)?.seq ?? -1)) return; // stale or repeated
    q.push({ seq, m: m & 255 });
    if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
    this.queues.set(playerId, q);
  }

  /** One tick of the match. Public so tests can drive the engine without timers. */
  tick() {
    const s = this.s;
    if (!this.world || s.phase === 'ended') return;
    if (s.phase === 'countdown') {
      if (--this.countdown <= 0) {
        s.phase = 'playing';
        this.sync();
      }
      // Drain inputs during the countdown so nothing piles up, but nobody moves.
      for (const p of s.players) {
        const q = this.queues.get(p.id);
        if (q?.length) this.last.set(p.id, q.splice(0).at(-1));
      }
      this.tickCount = (this.tickCount ?? 0) + 1;
      if (this.tickCount % this.snapEvery === 0) this.snapshot();
      return;
    }

    const inputs = {};
    for (const p of s.players) {
      const botDriven = p.isBot || (this.humanTimeouts && !p.connected);
      if (botDriven) {
        if (!this.botMemory.has(p.id)) this.botMemory.set(p.id, {});
        inputs[p.id] = botInput(this.world, p.id, this.botMemory.get(p.id), s.settings.botLevel, this.random);
      } else {
        const q = this.queues.get(p.id);
        if (q?.length) this.last.set(p.id, q.shift());
        inputs[p.id] = this.last.get(p.id)?.m ?? 0;
      }
    }
    step(this.world, inputs);
    if (this.world.events.length) this.emit('FX', { tick: this.world.tick, events: this.world.events });
    this.tickCount = (this.tickCount ?? 0) + 1;
    if (this.world.over) return this.finish();
    if (this.tickCount % this.snapEvery === 0) this.snapshot();
  }

  snapshot() {
    const acks = {};
    for (const [id, last] of this.last) acks[id] = last.seq;
    const inputs = {};
    for (const f of this.world.fighters) inputs[f.id] = f.input;
    this.emit('SNAP', { tick: this.world.tick, world: this.world, acks, inputs }, { volatile: true });
  }

  finish() {
    const s = this.s;
    const ranking = standings(this.world);
    const reason = this.world.mode === 'timed' ? 'time' : this.world.fighters.filter((f) => f.state !== 'out').length <= 1 ? 'last' : 'cap';
    s.phase = 'ended';
    s.result = { reason, ranking };
    this.snapshot();
    const winner = this.player(ranking[0]?.id);
    const tie = ranking[1]?.rank === 1;
    this.log(tie ? 'Hòa!' : `${winner?.name ?? '—'} vô địch võ đài!`, 'good');
    this.emit('GAME_OVER', s.result);
    this.sync();
  }
}
