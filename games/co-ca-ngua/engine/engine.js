// Cờ Cá Ngựa rules engine. Transport-agnostic and dependency-free: the server
// runs one per room, and the browser runs one for practice games against bots.
// Nothing is secret in this game, so the whole state is broadcast.
//
// WIRE CONTRACT
//   client → server                         server → client
//   CONFIGURE { ...rules }   host, lobby    GAME_STATE  the full state (after every change)
//   ADD_BOT / REMOVE_BOT { id }  host       START_GAME { state }
//   START_GAME               host           ROLLED { playerId, dice: [n, …] }
//   ROLL                                    MOVED { playerId, horse, from, to, dir, path, capture: [{ playerId, horse, from }] }
//   MOVE { horse, dir?, value? }            GAME_OVER { reason: 'finished'|'time'|'limit', winnerId, ranking }
//                                           LOG { message, tone }
//
// Turn stages (state.turn.stage):
//   roll     waiting for the current player to roll
//   rolling  dice are tumbling on screen
//   move     waiting for the current player to pick one of `turn.legal`
//   moving   a horse is walking on screen
//   idle     a short pause (no legal move, game over)

import { HORSES, SEATING, STABLE, homeStep } from './board.js';
import { chooseMove } from './bots.js';
import {
  DEFAULT_RULES,
  MAX_EXTRA_TURNS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  applyMove,
  earnsExtraTurn,
  hasWon,
  legalMoves,
  rollDie,
  sanitizeRules,
} from './rules.js';
import { rankPlayers } from './scoring.js';

export const TIMING = {
  rolling: 1050, // dice thrown onto the table and settling (the 3D throw lasts about a second)
  step: 170, // per square a horse walks
  settle: 250, // after a horse lands
  capture: 550, // extra time to show a horse being kicked home
  noMove: 1000, // pause after a roll with nothing to move
  bot: 500, // a bot's thinking time
  auto: 550, // the only legal move is played for a human after this
  turn: 20000, // a connected human's time to roll or move (server games only)
  away: 2500, // a disconnected human's turn is played after this
};
const TURN_CAP = 6000; // safety net: the game is scored after this many rolls
const BOT_NAMES = ['Máy Xích Thố', 'Máy Ô Truy', 'Máy Đích Lư', 'Máy Tuyệt Ảnh'];

export class CoCaNguaEngine {
  /**
   * @param emit           emit(event, payload) to everyone in the room
   * @param humanTimeouts  play for humans who run out of time or disconnect (server games)
   * @param timeScale      multiplies every delay; < 1 fast-forwards tests
   * @param random         () => [0, 1), for dice and bot tie-breaks
   */
  constructor({ emit, roomId = 'practice', humanTimeouts = false, timeScale = 1, random = Math.random }) {
    this.emitRaw = emit;
    this.humanTimeouts = humanTimeouts;
    this.timeScale = timeScale;
    this.random = random;
    this.timers = new Set();
    this.closed = false;
    this.thinkToken = 0;
    this.timeUp = false;
    this.s = {
      roomId,
      hostId: null,
      phase: 'waiting', // waiting | playing | ended
      rules: { ...DEFAULT_RULES },
      players: [], // { id, name, color, seat, isBot, connected }
      horses: {}, // { [playerId]: [progress × 4] }
      currentId: null,
      turn: null, // { stage, dice: [{ value, used }], legal, streak, deadline }
      clock: null, // { endsAt } in a timed game
      rolls: 0,
      sixMisses: {}, // { [playerId]: rolls in a row without a 6 } — raises the next roll's chance of a 6
      winnerId: null,
      reason: null,
      ranking: null,
    };
  }

  get state() {
    return this.s;
  }

  // --- plumbing ---------------------------------------------------------------
  after(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.closed) fn();
    }, ms * this.timeScale);
    this.timers.add(id);
    return id;
  }

  close() {
    this.closed = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  emit(event, payload) {
    this.emitRaw(event, structuredClone(payload ?? {}));
  }

  log(message, tone = 'info') {
    this.emit('LOG', { message, tone });
  }

  sync() {
    this.emit('GAME_STATE', this.s);
  }

  player(id) {
    return this.s.players.find((p) => p.id === id);
  }

  get current() {
    return this.player(this.s.currentId);
  }

  ctx() {
    return { rules: this.s.rules, players: this.s.players, horses: this.s.horses };
  }

  /** Entry point for player actions. Unknown events and out-of-turn actions are ignored. */
  act(playerId, event, payload) {
    const handler = {
      START_GAME: this.start,
      CONFIGURE: this.configure,
      ADD_BOT: this.addBot,
      REMOVE_BOT: this.removeBot,
      ROLL: this.roll,
      MOVE: this.move,
    }[event];
    if (handler) handler.call(this, playerId, payload && typeof payload === 'object' ? payload : {});
  }

  // --- lobby ------------------------------------------------------------------
  /** Seat a player before the start. Returns the player, or null when the table is closed or full. */
  addPlayer({ id, name, color, variant, isBot = false }) {
    const { players } = this.s;
    if (this.s.phase !== 'waiting' || players.length >= MAX_PLAYERS || this.player(id)) return null;
    const taken = new Set(players.map((p) => p.color));
    const free = PLAYER_COLORS.find((c) => !taken.has(c.hex))?.hex;
    const player = {
      id,
      name: String(name || `Người chơi ${players.length + 1}`).slice(0, 24),
      color: color && PLAYER_COLORS.some((c) => c.hex === color) && !taken.has(color) ? color : free,
      seat: null,
      variant: typeof variant === 'string' && variant ? variant.slice(0, 24) : null, // figure picked in the lobby; null = the default piece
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
    // A room of bots alone has no one to start it.
    if (!this.s.hostId) this.s.players = [];
  }

  setConnected(id, connected) {
    const p = this.player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (this.s.phase === 'playing' && id === this.s.currentId) this.think();
    this.sync();
  }

  isHostInLobby(playerId) {
    return playerId === this.s.hostId && this.s.phase === 'waiting';
  }

  configure(playerId, rules) {
    if (!this.isHostInLobby(playerId)) return;
    this.s.rules = sanitizeRules(rules, this.s.rules);
    this.sync();
  }

  addBot(playerId) {
    if (!this.isHostInLobby(playerId)) return;
    const used = new Set(this.s.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Máy ${this.s.players.length + 1}`;
    if (this.addPlayer({ id: `bot-${Math.floor(this.random() * 1e9).toString(36)}`, name, isBot: true })) this.sync();
  }

  removeBot(playerId, { id }) {
    if (!this.isHostInLobby(playerId) || !this.player(id)?.isBot) return;
    this.removePlayer(id);
    this.sync();
  }

  start(playerId) {
    if (!this.isHostInLobby(playerId) || this.s.players.length < MIN_PLAYERS) return;
    const s = this.s;
    const seats = SEATING[s.players.length];
    s.players.forEach((p, i) => {
      p.seat = seats[i];
      s.horses[p.id] = Array(HORSES).fill(STABLE);
      s.sixMisses[p.id] = 0;
    });
    s.phase = 'playing';
    s.currentId = s.players[0].id;
    s.turn = { stage: 'roll', dice: [], legal: [], streak: 0, deadline: null };
    if (s.rules.mode === 'timed') {
      const ms = s.rules.minutes * 60_000;
      s.clock = { endsAt: Date.now() + ms * this.timeScale };
      this.after(ms, () => this.onClock());
    }
    this.emit('START_GAME', { state: s });
    this.log(s.rules.mode === 'timed' ? `Bắt đầu! Ván đấu tính giờ ${s.rules.minutes} phút.` : 'Bắt đầu! Ai đưa cả 4 ngựa lên chuồng trước sẽ thắng.', 'good');
    this.beginTurn();
  }

  // --- turn flow --------------------------------------------------------------
  deadline() {
    const p = this.current;
    if (!this.humanTimeouts || p.isBot) return null;
    return Date.now() + (p.connected ? TIMING.turn : TIMING.away) * this.timeScale;
  }

  beginTurn() {
    const t = this.s.turn;
    t.stage = 'roll';
    t.dice = [];
    t.legal = [];
    t.deadline = this.deadline();
    this.sync();
    this.think();
  }

  roll(playerId) {
    const s = this.s;
    if (s.phase !== 'playing' || playerId !== s.currentId || s.turn.stage !== 'roll') return;
    const misses = s.sixMisses[playerId] ?? 0;
    const values = Array.from({ length: s.rules.dice }, () => rollDie(this.random, misses));
    s.sixMisses[playerId] = values.includes(6) ? 0 : misses + 1;
    s.rolls++;
    s.turn.dice = values.map((value) => ({ value, used: false }));
    s.turn.stage = 'rolling';
    s.turn.deadline = null;
    this.emit('ROLLED', { playerId, dice: values });
    this.sync();
    this.after(TIMING.rolling, () => this.offerMoves());
  }

  offerMoves() {
    const t = this.s.turn;
    if (this.s.phase !== 'playing') return;
    t.legal = legalMoves({ ...this.ctx(), playerId: this.s.currentId }, t.dice);
    if (!t.legal.length) {
      if (!t.dice.some((d) => d.used)) this.log(`${this.current.name} gieo ${t.dice.map((d) => d.value).join(' + ')} — không đi được.`);
      t.stage = 'idle';
      this.sync();
      this.after(TIMING.noMove, () => this.endOfRoll());
      return;
    }
    t.stage = 'move';
    t.deadline = this.deadline();
    this.sync();
    this.think();
  }

  /** MOVE { horse, dir = 1, value? } — `value` picks the die when two dice allow the same horse different moves. */
  move(playerId, { horse, dir = 1, value }) {
    const s = this.s;
    const t = s.turn;
    if (s.phase !== 'playing' || playerId !== s.currentId || t?.stage !== 'move') return;
    const m = t.legal.find((x) => x.horse === horse && x.dir === dir && (value === undefined || x.value === value));
    if (!m) return;
    const p = this.current;
    t.dice[m.die].used = true;
    const captured = m.capture.map((c) => ({ ...c, from: s.horses[c.playerId][c.horse] }));
    applyMove(s.horses, playerId, m);
    t.legal = [];
    t.stage = 'moving';
    t.deadline = null;
    this.emit('MOVED', { playerId, horse, from: m.from, to: m.to, dir: m.dir, path: m.path, capture: captured });
    this.describe(p, m, captured);
    this.sync();
    this.after(TIMING.step * m.path.length + TIMING.settle + (captured.length ? TIMING.capture : 0), () => this.afterMove());
  }

  describe(p, m, captured) {
    const names = captured.map((c) => this.player(c.playerId).name).join(', ');
    if (m.from === STABLE) this.log(`${p.name} xuất chuồng một ngựa${names ? ` và đá ngựa của ${names}!` : '.'}`, names ? 'good' : 'info');
    else if (names) this.log(`${p.name} ${m.dir < 0 ? 'quay lại ' : ''}đá ngựa của ${names} về chuồng!`, 'good');
    else if (homeStep(m.to)) this.log(`${p.name} đưa ngựa lên bậc ${homeStep(m.to)}.`);
  }

  afterMove() {
    const s = this.s;
    if (s.phase !== 'playing') return;
    if (hasWon(s.horses[s.currentId])) return this.endGame('finished', s.currentId);
    if (this.timeUp) return this.endGame('time');
    if (s.turn.dice.some((d) => !d.used)) return this.offerMoves();
    this.endOfRoll();
  }

  endOfRoll() {
    const s = this.s;
    if (s.phase !== 'playing') return;
    const t = s.turn;
    if (s.rolls >= TURN_CAP) return this.endGame('limit');
    const values = t.dice.map((d) => d.value);
    if (earnsExtraTurn(s.rules, values)) {
      if (t.streak < MAX_EXTRA_TURNS) {
        t.streak++;
        this.log(`${this.current.name} được gieo thêm lượt.`);
        return this.beginTurn();
      }
      this.log(`${this.current.name} đã gieo thêm ${MAX_EXTRA_TURNS} lần liền — mất lượt.`, 'bad');
    }
    t.streak = 0;
    const order = [...s.players].sort((a, b) => a.seat - b.seat);
    const i = order.findIndex((p) => p.id === s.currentId);
    s.currentId = order[(i + 1) % order.length].id;
    this.beginTurn();
  }

  onClock() {
    if (this.s.phase !== 'playing') return;
    this.timeUp = true;
    this.log('Hết giờ!', 'bad');
    // Let a horse that is walking finish its move first.
    if (this.s.turn.stage !== 'moving') this.endGame('time');
  }

  endGame(reason, winnerId = null) {
    const s = this.s;
    if (s.phase === 'ended') return;
    this.thinkToken++;
    s.phase = 'ended';
    s.reason = reason;
    s.ranking = rankPlayers(s.players, s.horses, winnerId);
    s.winnerId = winnerId ?? (s.ranking[0] && s.ranking[1]?.rank !== 1 ? s.ranking[0].playerId : null);
    s.turn.stage = 'idle';
    s.turn.legal = [];
    s.turn.deadline = null;
    const winner = this.player(s.winnerId);
    this.log(winner ? `${winner.name} thắng cuộc!` : 'Ván đấu hòa.', 'good');
    this.emit('GAME_OVER', { reason, winnerId: s.winnerId, ranking: s.ranking });
    this.sync();
  }

  // --- bots and timeouts --------------------------------------------------------
  /**
   * Called whenever the game waits on the current player. Bots answer after a
   * short pause; a lone legal move is played for anyone; with `humanTimeouts`,
   * humans who run out of time (or are away) get the bot's move.
   */
  think() {
    const token = ++this.thinkToken;
    const s = this.s;
    const p = this.current;
    if (s.phase !== 'playing' || !p || !['roll', 'move'].includes(s.turn.stage)) return;
    let delay;
    if (p.isBot) delay = TIMING.bot;
    else if (s.turn.stage === 'move' && s.turn.legal.length === 1) delay = TIMING.auto;
    else if (!this.humanTimeouts) return;
    else delay = p.connected ? TIMING.turn : TIMING.away;
    this.after(delay, () => {
      if (token === this.thinkToken) this.autoAct(p);
    });
  }

  autoAct(p) {
    const s = this.s;
    if (s.phase !== 'playing' || s.currentId !== p.id) return;
    if (s.turn.stage === 'roll') return this.roll(p.id);
    if (s.turn.stage !== 'move') return;
    const endgame = Boolean(s.clock) && s.clock.endsAt - Date.now() < 90_000 * this.timeScale;
    const m = chooseMove(this.ctx(), p.id, s.turn.legal, { endgame, random: this.random });
    this.move(p.id, { horse: m.horse, dir: m.dir, value: m.value });
  }
}
