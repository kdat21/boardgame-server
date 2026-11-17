// Pháo Tết rules engine. Transport-agnostic and dependency-free: the server runs
// one per room, and the browser runs one for practice games against bots.
//
// Hidden information: nothing is broadcast as a whole. Each player receives
// their own view (`view(playerId)`) through `sendTo`; only public facts go
// through `emit`.
//
// Flow: everything that happens is a task in a queue. A task may open a
// reaction window (others can answer with Nope) or a prompt (someone must
// choose). Either blocks the queue until it closes; follow-up steps queued with
// `later()` then run in order. When the queue is empty, the current player acts.

import {
  CARDS,
  DEFAULT_PRESET,
  IMITABLE,
  LOCKED,
  MAX_COUNT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  PRESETS,
  deckCounts,
  isFood,
  normalizeSelection,
} from './cards.js';

const TIMING = {
  window: 3500, // time to answer a played card with Nope
  turn: 60000, // a connected human's whole turn step (server games only)
  prompt: 20000, // a connected human's choice (server games only)
  away: 2500, // a disconnected human's moves are made for them after this
  bot: 900,
  botPrompt: 800,
};
const TURN_CAP = 600; // safety net: the game ends after this many turn steps
const DEADLY = new Set(['bomb', 'imploding']);
const BOT_VALUE = { defuse: 100, streaking: 90, zombie: 85, godcat: 80, nope: 60, super_skip: 50, skip: 45, attack: 45 };

const name = (kind) => CARDS[kind]?.name ?? kind;
const pub = (c) => (c ? { id: c.id, kind: c.kind, ...(c.faceUp ? { faceUp: true } : {}), ...(c.owner ? { owner: c.owner } : {}) } : null);

export class PhaoTetEngine {
  /**
   * @param emit(event, payload)          to everyone in the room
   * @param sendTo(playerId, event, payload) to one player
   * @param humanTimeouts  play default moves for humans who time out or disconnect
   * @param timeScale      multiplies every delay (< 1 fast-forwards tests)
   */
  constructor({ emit, sendTo, roomId = 'practice', humanTimeouts = false, timeScale = 1, random = Math.random }) {
    this.emit = emit;
    this.sendTo = sendTo;
    this.humanTimeouts = humanTimeouts;
    this.timeScale = timeScale;
    this.random = random;
    this.timers = new Set();
    this.botTimers = new Map();
    this.queue = [];
    this.collect = null;
    this.seq = 0;
    this.closed = false;
    this.stats = { played: {}, prompts: {} };
    this.s = {
      roomId,
      hostId: null,
      phase: 'waiting', // waiting | playing | ended
      players: [],
      config: { preset: DEFAULT_PRESET, selected: normalizeSelection(PRESETS[DEFAULT_PRESET].kinds), overrides: {} },
      deck: [], // index 0 is the top
      discard: [], // last is the top
      out: [], // firecrackers that went off
      altar: [],
      direction: 1,
      currentId: null,
      turnsLeft: 0,
      underAttack: false,
      turnNo: 0,
      turnDeadline: null,
      pending: null,
      prompts: [],
      winnerId: null,
      winReason: null,
    };
  }

  get state() {
    return this.s;
  }

  // --- plumbing ------------------------------------------------------------------
  after(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.closed) fn();
    }, ms * this.timeScale);
    this.timers.add(id);
    return id;
  }
  cancel(id) {
    if (!id) return;
    clearTimeout(id);
    this.timers.delete(id);
  }
  deadline(ms) {
    return Date.now() + ms * this.timeScale;
  }
  close() {
    this.closed = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  log(message, tone = 'info') {
    this.emit('LOG', { message, tone });
  }
  tell(playerId, message, tone = 'info') {
    this.sendTo(playerId, 'LOG', { message, tone });
  }

  /** Queue a step to run after the current one (and after any prompt or window it opens). */
  later(fn) {
    if (this.collect) this.collect.push(fn);
    else this.queue.push(fn);
  }
  /** Run a step now; steps it queues run before anything queued earlier. */
  exec(fn) {
    const added = [];
    this.collect = added;
    try {
      fn();
    } finally {
      this.collect = null;
    }
    this.queue.unshift(...added);
  }
  blocked() {
    return this.s.phase !== 'playing' || Boolean(this.s.pending) || this.s.prompts.length > 0;
  }
  /** Run queued steps until something needs an answer; then publish the new state. */
  pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.s.phase === 'playing') {
        if (this.checkEnd() || this.blocked()) break;
        const task = this.queue.shift();
        if (!task) {
          this.settle();
          break;
        }
        this.exec(task);
      }
    } finally {
      this.pumping = false;
    }
    this.sync();
    this.think();
  }
  /** Nothing left to do: it is the current player's move. */
  settle() {
    const s = this.s;
    if (!this.player(s.currentId)?.alive) this.beginTurn(this.nextAlive(s.currentId), 1, false);
    this.topUpBombs();
    const key = `${s.turnNo}:${s.currentId}`;
    if (key === this.turnKey) return;
    this.turnKey = key;
    this.cancel(this.turnTimer);
    s.turnDeadline = null;
    const cur = this.player(s.currentId);
    if (this.humanTimeouts && cur && !cur.isBot) {
      s.turnDeadline = this.deadline(TIMING.turn);
      this.turnTimer = this.after(TIMING.turn, () => {
        if (this.turnKey === key && !this.blocked() && !this.queue.length) this.draw(cur);
      });
    }
  }

  /**
   * House rule: the deck always holds at least one firecracker per living player
   * but one, so the game can always end. Revivals, Barking Kitten and Streaking Kitten can
   * otherwise leave a table where nobody can lose.
   */
  topUpBombs() {
    const s = this.s;
    const inDeck = s.deck.filter((c) => DEADLY.has(c.kind)).length;
    const missing = this.alive().length - 1 - inDeck;
    for (let i = 0; i < missing; i++) {
      s.deck.splice(this.rand(s.deck.length + 1), 0, { id: this.cid(), kind: 'bomb' });
      this.totalCards = (this.totalCards ?? 0) + 1;
    }
    if (missing > 0) this.log(`Thêm ${missing} quả Exploding Kitten mới được nhét vào chồng bài.`, 'bad');
  }

  sync() {
    if (this.syncQueued) return;
    this.syncQueued = true;
    queueMicrotask(() => {
      this.syncQueued = false;
      if (this.closed) return;
      for (const p of this.s.players) this.sendTo(p.id, 'GAME_STATE', this.view(p.id));
    });
  }

  // --- small helpers ---------------------------------------------------------------
  player(id) {
    return this.s.players.find((p) => p.id === id);
  }
  alive() {
    return this.s.players.filter((p) => p.alive);
  }
  dead() {
    return this.s.players.filter((p) => !p.alive);
  }
  cid() {
    return `c${++this.seq}`;
  }
  rand(n) {
    return Math.floor(this.random() * n);
  }
  pick(list) {
    return list[this.rand(list.length)];
  }
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.rand(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  count(p, kind) {
    return p.hand.filter((c) => c.kind === kind).length;
  }
  takeFromHand(p, cardId) {
    const i = p.hand.findIndex((c) => c.id === cardId);
    if (i < 0) return null;
    p.marked = p.marked.filter((id) => id !== cardId);
    return p.hand.splice(i, 1)[0];
  }
  takeKind(p, kind) {
    const c = p.hand.find((x) => x.kind === kind);
    return c ? this.takeFromHand(p, c.id) : null;
  }
  nextAlive(fromId, dir = this.s.direction) {
    const list = this.s.players;
    let i = list.findIndex((p) => p.id === fromId);
    for (let step = 0; step < list.length; step++) {
      i = (i + dir + list.length) % list.length;
      if (list[i].alive && list[i].id !== fromId) return list[i].id;
    }
    return fromId;
  }
  removeFromDiscard(cardId) {
    const i = this.s.discard.findIndex((c) => c.id === cardId);
    return i < 0 ? null : this.s.discard.splice(i, 1)[0];
  }
  inConfig(kind) {
    return (this.counts()[kind] ?? 0) > 0;
  }
  counts() {
    return deckCounts(this.s.config.selected, this.s.players.length, this.s.config.overrides);
  }

  // --- lobby ---------------------------------------------------------------------------
  addPlayer({ id, name: playerName, color, isBot = false }) {
    const s = this.s;
    if (s.phase !== 'waiting' || s.players.length >= MAX_PLAYERS || this.player(id)) return null;
    const taken = new Set(s.players.map((p) => p.color));
    const player = {
      id,
      name: playerName || `Người chơi ${s.players.length + 1}`,
      color: color && !taken.has(color) ? color : PLAYER_COLORS.find((c) => !taken.has(c.hex))?.hex,
      isBot,
      connected: true,
      alive: true,
      hand: [],
      table: [],
      safe: [],
      marked: [],
      blind: false,
      takenBy: null,
    };
    s.players.push(player);
    if (!s.hostId && !isBot) s.hostId = id;
    this.sync();
    return player;
  }

  removePlayer(id) {
    const s = this.s;
    if (s.phase !== 'waiting') return;
    s.players = s.players.filter((p) => p.id !== id);
    if (s.hostId === id) s.hostId = s.players.find((p) => !p.isBot)?.id ?? null;
    this.sync();
  }

  setConnected(id, connected) {
    const p = this.player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    this.botTimers.delete(id);
    this.sync();
    this.think();
  }

  act(playerId, event, payload) {
    if (this.closed) return false;
    const p = this.player(playerId);
    if (!p) return false;
    const data = payload && typeof payload === 'object' ? payload : {};
    switch (event) {
      case 'START_GAME':
        return this.start(p);
      case 'CONFIGURE':
        return this.configure(p, data);
      case 'PLAY':
        return this.play(p, data);
      case 'NOPE':
        return this.nope(p);
      case 'DRAW':
        return this.draw(p);
      case 'ANSWER':
        return this.answer(p, data);
      default:
        return false;
    }
  }

  configure(p, { preset, selected, overrides }) {
    const s = this.s;
    if (s.phase !== 'waiting' || p.id !== s.hostId) return false;
    const usePreset = typeof preset === 'string' && PRESETS[preset];
    const kinds = usePreset ? PRESETS[preset].kinds : Array.isArray(selected) ? selected : s.config.selected;
    const sel = normalizeSelection(kinds.map(String));
    const clean = {};
    if (!usePreset && overrides && typeof overrides === 'object') {
      for (const [k, v] of Object.entries(overrides)) {
        const n = Math.round(Number(v));
        if (sel.includes(k) && !LOCKED.includes(k) && Number.isFinite(n)) clean[k] = Math.max(0, Math.min(MAX_COUNT, n));
      }
    }
    s.config = { preset: usePreset ? preset : 'custom', selected: sel, overrides: clean };
    this.sync();
    return true;
  }

  start(p) {
    const s = this.s;
    if (s.phase !== 'waiting' || p.id !== s.hostId || s.players.length < MIN_PLAYERS) return false;
    const counts = this.counts();
    const n = s.players.length;
    const make = (kind, k) => Array.from({ length: Math.max(0, k) }, () => ({ id: this.cid(), kind }));

    const pool = [];
    for (const [kind, k] of Object.entries(counts)) {
      if (!['bomb', 'defuse', 'imploding', 'devil'].includes(kind)) pool.push(...make(kind, k));
    }
    this.shuffle(pool);
    const handSize = Math.max(3, Math.min(7, Math.floor((pool.length * 0.55) / n)));
    for (const pl of s.players) {
      Object.assign(pl, { alive: true, hand: pool.splice(0, handSize), table: [], safe: [], marked: [], blind: false, takenBy: null });
      pl.hand.push(...make('defuse', 1));
      pl.seen = new Map();
    }
    s.deck = this.shuffle([
      ...pool,
      ...make('defuse', counts.defuse - n),
      ...make('bomb', counts.bomb),
      ...make('imploding', counts.imploding ?? 0),
    ]);
    s.discard = [];
    s.out = [];
    s.altar = make('devil', counts.devil ?? 0);
    s.direction = 1;
    s.turnNo = 0;
    s.phase = 'playing';
    s.winnerId = null;
    s.winReason = null;
    this.totalCards = this.countAll();
    this.emit('START_GAME', {});
    this.log(`Trò chơi bắt đầu! ${counts.bomb} quả Exploding Kitten đang nằm trong ${s.deck.length} lá bài.`, 'good');
    this.beginTurn(s.players[this.rand(n)].id, 1, false);
    this.pump();
    return true;
  }

  // --- turns -----------------------------------------------------------------------------
  beginTurn(id, turns, underAttack) {
    const s = this.s;
    s.currentId = id;
    s.turnsLeft = turns;
    s.underAttack = underAttack;
    s.turnNo++;
    this.botPlays = 0;
    if (turns > 1) this.log(`${this.player(id).name} phải đi ${turns} lượt liền.`, 'bad');
  }
  /** One turn step is over (the player drew, or played a card that ends a turn). */
  endStep() {
    const s = this.s;
    const cur = this.player(s.currentId);
    if (!cur?.alive) return this.beginTurn(this.nextAlive(s.currentId), 1, false);
    s.turnsLeft -= 1;
    if (s.turnsLeft > 0) {
      s.turnNo++;
      this.botPlays = 0;
      return;
    }
    this.beginTurn(this.nextAlive(cur.id), 1, false);
  }
  /** Turns the next victim takes: the attack, plus any turns the attacker still owed. */
  stacked(n) {
    return (this.s.underAttack ? this.s.turnsLeft : 0) + n;
  }

  checkEnd() {
    const s = this.s;
    if (s.phase !== 'playing') return true;
    const alive = this.alive();
    if (alive.length <= 1) {
      this.gameOver(alive[0] ?? this.richest(s.players), 'last');
      return true;
    }
    if (s.turnNo > TURN_CAP) {
      this.gameOver(this.richest(alive), 'timeout');
      return true;
    }
    return false;
  }
  richest(list) {
    return [...list].sort((a, b) => b.hand.length - a.hand.length)[0];
  }
  gameOver(winner, reason) {
    const s = this.s;
    s.phase = 'ended';
    s.winnerId = winner?.id ?? null;
    s.winReason = reason;
    s.pending = null;
    s.prompts = [];
    s.turnDeadline = null;
    this.queue = [];
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.botTimers.clear();
    this.emit('GAME_OVER', { winnerId: s.winnerId, reason });
    this.log(`${winner?.name ?? 'Không ai'} thắng!`, 'good');
  }

  // --- drawing -----------------------------------------------------------------------------
  canTurn(p) {
    return this.s.phase === 'playing' && p.alive && p.id === this.s.currentId && !this.blocked() && !this.queue.length;
  }

  draw(p) {
    if (!this.canTurn(p)) return false;
    this.exec(() => {
      this.drawCard(p, 'top');
      this.later(() => this.endStep());
    });
    this.pump();
    return true;
  }

  refill() {
    const s = this.s;
    if (s.deck.length || !s.discard.length) return;
    s.deck = this.shuffle(s.discard.splice(0));
    this.log('Hết bài rút — chồng bài bỏ được xáo lại thành chồng mới.');
  }

  /** Take a card off the deck for `p` as their draw. Returns false if there was nothing to draw. */
  drawCard(p, from) {
    const s = this.s;
    this.refill();
    if (!s.deck.length) {
      this.log('Không còn lá nào để rút.');
      return false;
    }
    const card = from === 'bottom' ? s.deck.pop() : s.deck.shift();
    this.drawFrom = from;
    if (p.blind) this.unblind(p);
    this.log(`${p.name} rút ${from === 'bottom' ? 'lá dưới cùng' : 'một lá'}.`);
    this.receiveDrawn(p, card);
    return true;
  }

  unblind(p) {
    p.blind = false;
    this.log(`${p.name} đã mở mắt.`);
  }

  // --- card movement, for client animations ------------------------------------------------
  // Faces are only included for players allowed to see them.
  announceDraw(drawer, to, card, from) {
    const shown =
      card.kind === 'imploding' || (card.kind === 'bomb' && this.count(to, 'streaking') <= this.count(to, 'bomb'));
    for (const pl of this.s.players) {
      this.sendTo(pl.id, 'DRAWN', { playerId: drawer.id, to: to.id, from, card: shown || pl.id === to.id ? pub(card) : null });
    }
  }
  announcePlay(p, cards) {
    this.emit('PLAYED', { playerId: p.id, cards: cards.map(pub) });
  }
  /** A card changes hands face down. Giver and receiver see its face. */
  announcePass(from, to, card) {
    for (const pl of this.s.players) {
      const face = pl.id === from.id || pl.id === to.id ? pub(card) : null;
      this.sendTo(pl.id, 'PASSED', { from: from.id, to: to.id, card: face });
    }
  }
  announceToDeck(p) {
    this.emit('TO_DECK', { playerId: p.id });
  }

  /** A drawn card lands in a hand — or in the hand of whoever put I’ll Take That on the drawer. */
  receiveDrawn(p, card) {
    let to = p;
    if (p.takenBy) {
      const thief = this.player(p.takenBy);
      this.clearTake(p);
      if (thief?.alive) {
        to = thief;
        this.log(`${thief.name} hớt tay trên lá ${p.name} vừa rút!`, 'bad');
      }
    }
    this.announceDraw(p, to, card, this.drawFrom ?? 'top');
    this.drawFrom = null;
    this.receive(to, card);
  }

  receive(p, card) {
    if (card.kind === 'bomb') {
      if (this.count(p, 'streaking') > this.count(p, 'bomb')) {
        p.hand.push(card);
        this.tell(p.id, 'Bạn rút phải Exploding Kitten — Streaking Kitten giữ nó im. Đừng để mất bùa!', 'bad');
        return;
      }
      return this.explode(p, card);
    }
    if (card.kind === 'imploding') {
      if (card.faceUp) {
        this.log(`${p.name} rút phải Imploding Kitten đang ngửa — nổ!`, 'bad');
        this.emit('BOOM', { playerId: p.id });
        return this.eliminate(p, card);
      }
      card.faceUp = true;
      this.log(`${p.name} rút phải Imploding Kitten — nó xịt! Lật ngửa và nhét lại.`, 'bad');
      return this.askInsert(p, card, 'Imploding Kitten xịt — nhét nó (đang ngửa) vào đâu?');
    }
    p.hand.push(card);
    this.tell(p.id, `Bạn nhận được ${name(card.kind)}.`);
  }

  // --- explosions ------------------------------------------------------------------------
  /** `card` is the firecracker, or null when something else blew up (Barking Kitten). */
  explode(p, card) {
    this.log(`${p.name} ${card ? 'rút phải Exploding Kitten!' : 'bị pháo nổ trúng!'}`, 'bad');
    this.emit('BOOM', { playerId: p.id });
    const options = ['defuse', 'zombie'].filter((k) => this.count(p, k));
    if (!options.length) return this.eliminate(p, card);
    this.ask({
      type: 'explode',
      players: [p.id],
      data: { title: 'Pháo sắp nổ!', options, hasCard: Boolean(card), dead: this.dead().map((d) => d.id) },
      handle: (answers) => {
        const { use, revive } = answers[p.id];
        const saver = this.takeKind(p, use);
        this.s.discard.push(saver);
        this.announcePlay(p, [saver]);
        this.log(`${p.name} dùng ${name(use)}${use === 'defuse' ? ' dập tắt pháo.' : '!'}`, 'good');
        if (use === 'zombie') {
          const back = this.player(revive);
          if (back && !back.alive) {
            back.alive = true;
            this.log(`${back.name} đã sống lại!`, 'good');
          }
        }
        if (!card) return;
        if (use === 'zombie' && this.inConfig('clairvoyance')) {
          this.openWindow({
            kind: 'zombie_watch',
            label: `${p.name} dùng Zombie Kitten`,
            by: p.id,
            watch: true,
            resolve: (pending) => this.askInsert(p, card, 'Nhét Exploding Kitten lại vào đâu?', pending.watchers),
          });
        } else {
          this.askInsert(p, card, 'Nhét Exploding Kitten lại vào đâu?');
        }
      },
    });
  }

  eliminate(p, card) {
    const s = this.s;
    if (!p.alive) return;
    p.alive = false;
    if (card) s.out.push(card);
    for (const c of p.hand.filter((x) => x.kind === 'bomb')) s.out.push(this.takeFromHand(p, c.id));
    s.discard.push(...p.table.splice(0), ...p.safe.splice(0));
    p.marked = [];
    p.blind = false;
    p.takenBy = null;
    for (const o of s.players) if (o.takenBy === p.id) this.clearTake(o);
    this.log(`${p.name} đã nổ tung và rời cuộc chơi!`, 'bad');
    this.emit('ELIMINATED', { playerId: p.id });
  }

  clearTake(p) {
    if (!p.takenBy) return;
    const i = p.table.findIndex((c) => c.kind === 'take');
    if (i >= 0) this.s.discard.push(...p.table.splice(i, 1));
    p.takenBy = null;
  }

  /** A player holds more Exploding Kitten than Streaking Kitten allows: the extra ones go off. */
  checkHeldBombs(...players) {
    for (const p of players) {
      if (!p?.alive || this.count(p, 'bomb') <= this.count(p, 'streaking')) continue;
      const bomb = this.takeKind(p, 'bomb');
      this.later(() => {
        if (p.alive) this.explode(p, bomb);
        else this.s.out.push(bomb);
      });
      this.later(() => this.checkHeldBombs(p));
    }
  }

  askInsert(p, card, title, watchers = []) {
    this.ask({
      type: 'insert',
      players: [p.id],
      data: { title, deckSize: this.s.deck.length, faceUp: card.faceUp ? card.kind : null },
      secret: { [p.id]: { card: pub(card) } },
      handle: (answers) => {
        const deck = this.s.deck;
        const pos = Math.max(0, Math.min(deck.length, answers[p.id].position));
        deck.splice(pos, 0, card);
        this.announceToDeck(p);
        if (card.faceUp) this.log(`Imploding Kitten đang nằm ngửa ở vị trí ${pos + 1} từ trên xuống.`, 'bad');
        else this.log(`${p.name} lén nhét một lá vào chồng bài.`);
        for (const w of watchers) this.tell(w, `Clairvoyance: ${p.name} nhét Exploding Kitten vào vị trí ${pos + 1} từ trên xuống.`, 'good');
        for (const pl of [p, ...watchers.map((w) => this.player(w))]) pl?.seen?.set(card.id, card.kind);
      },
    });
  }

  // --- prompts -------------------------------------------------------------------------------
  /** Ask one or more players to choose. `handle(answers)` runs once all have answered. */
  ask({ type, players, data = {}, secret = {}, handle }) {
    this.stats.prompts[type] = (this.stats.prompts[type] ?? 0) + 1;
    if (!players.length) return this.later(() => handle({}));
    const prompt = {
      id: `q${++this.seq}`,
      type,
      players: [...players],
      waiting: new Set(players),
      answers: {},
      data,
      secret,
      handle,
      deadline: this.humanTimeouts ? this.deadline(TIMING.prompt) : null,
    };
    if (this.humanTimeouts) prompt.timer = this.after(TIMING.prompt, () => this.expirePrompt(prompt));
    this.s.prompts.push(prompt);
  }

  answer(p, payload) {
    const prompt = this.s.prompts.find((q) => q.id === payload.promptId);
    if (!prompt || !prompt.waiting.has(p.id)) return false;
    const answer = this.validateAnswer(prompt, p, payload);
    if (!answer) return false;
    prompt.answers[p.id] = answer;
    prompt.waiting.delete(p.id);
    if (!prompt.waiting.size) this.finishPrompt(prompt);
    this.pump();
    return true;
  }

  expirePrompt(prompt) {
    if (!this.s.prompts.includes(prompt)) return;
    for (const id of prompt.waiting) prompt.answers[id] = this.autoAnswer(prompt, this.player(id));
    prompt.waiting.clear();
    this.finishPrompt(prompt);
    this.pump();
  }

  finishPrompt(prompt) {
    this.cancel(prompt.timer);
    this.s.prompts = this.s.prompts.filter((q) => q !== prompt);
    this.exec(() => prompt.handle(prompt.answers));
  }

  validateAnswer(prompt, p, a) {
    const { type, data } = prompt;
    switch (type) {
      case 'explode': {
        if (!data.options.includes(a.use) || !this.count(p, a.use)) return null;
        const dead = this.dead().map((d) => d.id);
        const revive = a.use === 'zombie' ? (dead.includes(a.revive) ? a.revive : dead[0] ?? null) : null;
        return { use: a.use, revive };
      }
      case 'insert': {
        const max = this.s.deck.length;
        const pos = a.position === 'random' ? this.rand(max + 1) : Math.round(Number(a.position));
        return Number.isFinite(pos) ? { position: Math.max(0, Math.min(max, pos)) } : null;
      }
      case 'give':
        return p.hand.some((c) => c.id === a.cardId) ? { cardId: a.cardId } : null;
      case 'arrange': {
        const n = prompt.secret[p.id].cards.length;
        const order = Array.isArray(a.order) ? a.order.map(Number) : [];
        const ok = order.length === n && new Set(order).size === n && order.every((i) => Number.isInteger(i) && i >= 0 && i < n);
        return ok ? { order } : null;
      }
      case 'keep':
        return typeof a.keep === 'boolean' ? { keep: a.keep } : null;
      default:
        return null;
    }
  }

  /** The choice made for a bot, a disconnected player, or anyone who ran out of time. */
  autoAnswer(prompt, p) {
    const secret = prompt.secret[p.id] ?? {};
    switch (prompt.type) {
      case 'explode': {
        const use = prompt.data.options.find((k) => this.count(p, k)) ?? prompt.data.options[0];
        const dead = this.dead();
        return { use, revive: dead.length ? this.pick(dead).id : null };
      }
      case 'insert': {
        const max = this.s.deck.length;
        const deadly = DEADLY.has(secret.card?.kind);
        return { position: deadly && this.random() < 0.5 ? this.rand(Math.min(3, max + 1)) : this.rand(max + 1) };
      }
      case 'give': {
        const value = (c) => BOT_VALUE[c.kind] ?? (isFood(c.kind) ? 0 : 20);
        const cheapest = [...p.hand].sort((a, b) => value(a) - value(b))[0];
        return { cardId: cheapest?.id };
      }
      case 'arrange': {
        const cards = secret.cards;
        const order = cards.map((_, i) => i);
        order.sort((a, b) => DEADLY.has(cards[a].kind) - DEADLY.has(cards[b].kind));
        return { order };
      }
      case 'keep':
        return { keep: !DEADLY.has(secret.card?.kind) };
      default:
        return {};
    }
  }

  /** Each listed player gives up one card of their choice; `onCard(player, card)` receives it. */
  collectCards(type, players, reason, onCard) {
    const givers = players.filter((p) => p.hand.length);
    this.ask({
      type: 'give',
      players: givers.map((p) => p.id),
      data: { title: reason },
      handle: (answers) => {
        for (const g of givers) {
          const card = this.takeFromHand(g, answers[g.id]?.cardId) ?? (g.hand.length ? this.takeFromHand(g, g.hand[0].id) : null);
          if (card) onCard(g, card);
        }
        this.checkHeldBombs(...givers);
      },
    });
    this.stats.prompts[type] = (this.stats.prompts[type] ?? 0) + 1;
  }

  // --- the reaction window -----------------------------------------------------------------
  /** Give everyone a moment to answer with Nope (or Clairvoyance when `watch`). */
  openWindow({ kind, label, by, target = null, cards = [], watch = false, resolve, cancel }) {
    const needed = watch ? this.inConfig('clairvoyance') : this.inConfig('nope');
    if (!needed) return resolve({ watchers: [] });
    this.s.pending = {
      id: `w${++this.seq}`,
      kind,
      label,
      by,
      target,
      cards: cards.map(pub),
      nopes: 0,
      watch,
      watchers: [],
      deadline: this.deadline(TIMING.window),
    };
    this.windowFns = { resolve, cancel };
    this.windowTimer = this.after(TIMING.window, () => this.closeWindow());
  }

  closeWindow() {
    const pending = this.s.pending;
    if (!pending) return;
    this.s.pending = null;
    const { resolve, cancel } = this.windowFns;
    const goes = pending.watch || pending.nopes % 2 === 0;
    if (!goes) this.log(`${pending.label} đã bị chặn.`, 'bad');
    this.exec(() => (goes ? resolve(pending) : cancel?.(pending)));
    this.pump();
  }

  nope(p) {
    const pending = this.s.pending;
    if (!pending || pending.watch || !p.alive || p.blind) return false;
    const card = this.takeKind(p, 'nope');
    if (!card) return false;
    this.s.discard.push(card);
    this.announcePlay(p, [card]);
    pending.nopes++;
    pending.deadline = this.deadline(TIMING.window);
    this.cancel(this.windowTimer);
    this.windowTimer = this.after(TIMING.window, () => this.closeWindow());
    this.stats.played.nope = (this.stats.played.nope ?? 0) + 1;
    this.log(`${p.name}: Nope ${pending.nopes % 2 ? '(bị chặn)' : '(được tiếp tục)'}`, pending.nopes % 2 ? 'bad' : 'good');
    this.emit('NOPE', { playerId: p.id, nopes: pending.nopes });
    this.sync();
    this.think();
    return true;
  }

  // --- playing cards ------------------------------------------------------------------------
  play(p, payload) {
    const s = this.s;
    if (s.phase !== 'playing' || !p.alive) return false;
    const ids = Array.isArray(payload.cardIds) ? payload.cardIds.map(String) : [];
    const cards = ids.map((id) => p.hand.find((c) => c.id === id));
    if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) return false;

    // Clairvoyance is the one card played into someone else's moment.
    if (s.pending?.watch) {
      if (cards.length !== 1 || cards[0].kind !== 'clairvoyance' || s.pending.watchers.includes(p.id) || p.id === s.pending.by) return false;
      s.discard.push(this.takeFromHand(p, cards[0].id));
      this.announcePlay(p, cards);
      s.pending.watchers.push(p.id);
      this.log(`${p.name} dùng Clairvoyance để theo dõi.`);
      this.sync();
      return true;
    }
    if (this.blocked() || this.queue.length) return false;

    let action;
    if (p.blind) {
      if (cards.length !== 1 || p.id !== s.currentId) return false;
      action = this.buildAction(p, cards, this.blindParams(p, cards[0]));
      if (!action) {
        this.log(`${p.name} (đang bịt mắt) lật trúng ${name(cards[0].kind)} — không đánh được, đành giữ lại.`);
        this.shuffle(p.hand);
        this.sync();
        return false;
      }
    } else {
      action = this.buildAction(p, cards, payload);
    }
    if (!action) {
      this.tell(p.id, 'Không thể đánh như vậy lúc này.', 'bad');
      this.sync();
      return false;
    }

    this.exec(() => {
      for (const c of cards) {
        this.takeFromHand(p, c.id);
        if (c.kind === 'godcat') s.altar.push(c);
        else s.discard.push(c);
      }
      this.announcePlay(p, cards);
      if (p.blind && cards.length === 1) this.log(`${p.name} (đang bịt mắt) lật trúng ${name(cards[0].kind)}.`);
      const t = action.target ? this.player(action.target) : null;
      this.log(`${p.name} đánh ${action.label}${t ? ` vào ${t.name}` : ''}.`);
      this.stats.played[action.kind] = (this.stats.played[action.kind] ?? 0) + 1;
      if (['godcat', 'clone'].includes(cards[0].kind)) this.stats.played[cards[0].kind] = (this.stats.played[cards[0].kind] ?? 0) + 1;
      if (p.id === s.currentId) this.botPlays = (this.botPlays ?? 0) + 1;
      this.openWindow({
        kind: action.kind,
        label: action.label,
        by: p.id,
        target: action.target,
        cards,
        resolve: () => action.resolve(),
        cancel: () => action.cancel?.(),
      });
    });
    this.pump();
    return true;
  }

  /** Random choices for a card played blind. */
  blindParams(p, card) {
    const others = this.alive().filter((o) => o.id !== p.id);
    const dead = this.dead();
    return {
      target: CARDS[card.kind]?.target === 'dead' ? dead[0]?.id : others.length ? this.pick(others).id : null,
      as: 'skip',
      named: 'defuse',
      cards: [],
    };
  }

  /** Check a play and work out what it will do. Returns null if it is not allowed. */
  buildAction(p, cards, { target, named, as, cards: stash } = {}) {
    const s = this.s;
    const myTurn = p.id === s.currentId;
    const other = (id) => {
      const t = this.player(id);
      return t && t.alive && t.id !== p.id ? t : null;
    };

    // Cat Card combos
    if (cards.length === 2 || cards.length === 3) {
      if (!myTurn || !cards.every((c) => isFood(c.kind))) return null;
      const plain = new Set(cards.filter((c) => !CARDS[c.kind].wild).map((c) => c.kind));
      if (plain.size > 1) return null;
      const t = other(target);
      if (!t || t.hand.length + t.safe.length === 0) return null;
      if (cards.length === 2) {
        return { kind: 'pair', label: `đôi ${name(cards[0].kind)}`, target: t.id, resolve: () => this.steal(p, t) };
      }
      if (!CARDS[named]) return null;
      return { kind: 'trio', label: `bộ ba ${name(cards[0].kind)} (gọi ${name(named)})`, target: t.id, resolve: () => this.steal(p, t, named) };
    }
    if (cards.length !== 1) return null;

    const card = cards[0];
    let kind = card.kind;
    let label = name(kind);
    if (kind === 'godcat') {
      if (!IMITABLE.includes(as)) return null;
      kind = as;
      label = `Godcat (làm ${name(as)})`;
    } else if (kind === 'clone') {
      const below = s.discard.at(-1)?.kind;
      if (!IMITABLE.includes(below)) return null;
      kind = below;
      label = `Clone (thành ${name(below)})`;
    }
    const def = CARDS[kind];
    if (def.play === 'turn' && !myTurn) return null;
    if (def.play !== 'turn' && def.play !== 'now') return null;

    let t = null;
    if (def.target === 'other') {
      t = other(target);
      if (!t) return null;
    } else if (def.target === 'dead') {
      t = this.player(target);
      if (!t || t.alive) return null;
    }
    if (kind === 'armageddon' && !s.altar.some((c) => c.kind === 'godcat')) return null;

    const effect = this.effects[kind];
    if (!effect) return null;
    const args = { target: t?.id, stash: Array.isArray(stash) ? stash.map(String).slice(0, 3) : [], card };
    return { kind, label, target: t?.id ?? null, resolve: () => effect.call(this, p, args) };
  }

  /** Take a random card (pair) or a named one (trio). Tower of Power sends thieves to its contents instead. */
  steal(p, t, named) {
    let card = null;
    if (t.safe.length) {
      card = t.safe.splice(this.rand(t.safe.length), 1)[0];
      this.log(`${p.name} phải bốc mù từ Tower of Power của ${t.name}.`);
    } else if (named) {
      const found = t.hand.find((c) => c.kind === named);
      if (found) card = this.takeFromHand(t, found.id);
      else this.log(`${t.name} không có ${name(named)}.`);
    } else if (t.hand.length) {
      card = this.takeFromHand(t, this.pick(t.hand).id);
    }
    if (!card) return;
    p.hand.push(card);
    this.announcePass(t, p, card);
    this.log(`${p.name} lấy được một lá của ${t.name}.`);
    this.tell(p.id, `Bạn lấy được ${name(card.kind)} từ ${t.name}.`, 'good');
    this.tell(t.id, `${p.name} đã lấy ${name(card.kind)} của bạn.`, 'bad');
    this.checkHeldBombs(t, p);
  }

  peek(p, n, title) {
    const cards = this.s.deck.slice(0, n);
    for (const c of cards) p.seen?.set(c.id, c.kind);
    this.sendTo(p.id, 'PEEK', { title, cards: cards.map(pub) });
    this.log(`${p.name} lén xem ${cards.length} lá trên cùng.`);
  }

  arrange(p, n, title, shareWith) {
    const top = this.s.deck.slice(0, n);
    if (!top.length) return;
    for (const c of top) p.seen?.set(c.id, c.kind);
    this.ask({
      type: 'arrange',
      players: [p.id],
      data: { title, count: top.length },
      secret: { [p.id]: { cards: top.map(pub) } },
      handle: (answers) => {
        const ordered = answers[p.id].order.map((i) => top[i]);
        this.s.deck.splice(0, top.length, ...ordered);
        this.log(`${p.name} đã sắp xếp lại ${top.length} lá trên cùng.`);
        const next = shareWith && this.player(shareWith);
        if (next) {
          for (const c of ordered) next.seen?.set(c.id, c.kind);
          this.sendTo(next.id, 'PEEK', { title: `${p.name} chia quẻ cho bạn`, cards: ordered.map(pub) });
          this.log(`${p.name} cho ${next.name} xem ${top.length} lá trên cùng.`);
        }
      },
    });
  }

  // --- card effects ----------------------------------------------------------------------------
  // Called as effects[kind].call(engine, player, { target, stash, card }) once the card resolves.
  effects = {
    skip() {
      this.endStep();
    },
    super_skip(p) {
      this.beginTurn(this.nextAlive(p.id), 1, false);
    },
    attack(p) {
      this.beginTurn(this.nextAlive(p.id), this.stacked(2), true);
    },
    attack_dead(p) {
      this.beginTurn(this.nextAlive(p.id), this.stacked(Math.max(1, 3 * this.dead().length)), true);
    },
    targeted_attack(p, { target }) {
      const t = this.player(target);
      if (!t?.alive) return this.endStep();
      this.beginTurn(t.id, this.stacked(2), true);
    },
    personal_attack() {
      this.s.turnsLeft += 2;
      this.s.underAttack = true;
      this.log(`${this.player(this.s.currentId).name} tự gánh thêm 2 lượt.`);
    },
    reverse(p) {
      this.s.direction *= -1;
      this.log('Chiều chơi đã đảo ngược.');
      if (p.id === this.s.currentId) this.endStep();
    },
    favor(p, { target }) {
      const t = this.player(target);
      if (!t?.hand.length) return this.log(`${t?.name ?? 'Họ'} không có lá nào để cho.`);
      this.ask({
        type: 'give',
        players: [t.id],
        data: { title: `Chọn một lá để cho ${p.name} (Favor)` },
        handle: (answers) => {
          const card = this.takeFromHand(t, answers[t.id].cardId);
          if (!card) return;
          p.hand.push(card);
          this.announcePass(t, p, card);
          this.log(`${t.name} cho ${p.name} một lá.`);
          this.tell(p.id, `${t.name} cho bạn ${name(card.kind)}.`, 'good');
          this.checkHeldBombs(t, p);
        },
      });
    },
    shuffle() {
      this.shuffle(this.s.deck);
      this.log('Chồng bài đã được xáo.');
    },
    shuffle_now() {
      this.effects.shuffle.call(this);
    },
    see3(p) {
      this.peek(p, 3, 'See the Future — 3 lá trên cùng');
    },
    see5(p) {
      this.peek(p, 5, 'See the Future 5x — 5 lá trên cùng');
    },
    reveal3(p) {
      const cards = this.s.deck.slice(0, 3);
      for (const pl of this.s.players) for (const c of cards) pl.seen?.set(c.id, c.kind);
      this.emit('PEEK', { title: `${p.name} bói công khai — 3 lá trên cùng`, cards: cards.map(pub), public: true });
      this.log(`3 lá trên cùng: ${cards.map((c) => name(c.kind)).join(', ') || 'không còn lá nào'}.`);
    },
    alter3(p) {
      this.arrange(p, 3, 'Alter the Future — xếp lại 3 lá trên cùng');
    },
    alter3now(p) {
      this.arrange(p, 3, 'Alter the Future 3x NOW — xếp lại 3 lá trên cùng');
    },
    alter5(p) {
      this.arrange(p, 5, 'Alter the Future 5x — xếp lại 5 lá trên cùng');
    },
    share3(p) {
      this.arrange(p, 3, 'Share the Future 3x — xếp lại rồi cho người kế tiếp xem', this.nextAlive(p.id));
    },
    swap() {
      const deck = this.s.deck;
      if (deck.length > 1) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
      this.log('Lá trên cùng và lá dưới cùng đã đổi chỗ.');
    },
    catomic(p) {
      const deck = this.s.deck;
      const bombs = deck.filter((c) => c.kind === 'bomb');
      const rest = this.shuffle(deck.filter((c) => c.kind !== 'bomb'));
      this.s.deck = [...bombs, ...rest];
      this.log(`Catomic Bomb! ${bombs.length} quả Exploding Kitten đang nằm trên cùng chồng bài.`, 'bad');
      if (p.id === this.s.currentId) this.endStep();
    },
    garbage() {
      this.collectCards('garbage', this.alive(), 'Garbage Collection — chọn một lá để xáo vào chồng bài', (g, card) => {
        this.s.deck.push(card);
        this.announceToDeck(g);
        this.log(`${g.name} bỏ một lá vào chồng bài.`);
      });
      this.later(() => this.shuffle(this.s.deck));
    },
    potluck(p) {
      const order = [p];
      for (let id = this.nextAlive(p.id); id !== p.id; id = this.nextAlive(id)) order.push(this.player(id));
      for (const g of order) {
        this.later(() => {
          if (!g.alive || !g.hand.length) return;
          this.collectCards('potluck', [g], 'Potluck — chọn một lá đặt lên trên cùng chồng bài', (giver, card) => {
            this.s.deck.unshift(card);
            this.announceToDeck(giver);
            this.log(`${giver.name} đặt một lá lên trên cùng.`);
          });
        });
      }
    },
    feed_dead(p, { target }) {
      const dead = this.player(target);
      const givers = this.alive().filter((o) => o.id !== p.id);
      this.collectCards('feed_dead', givers, `Feed The Dead — chọn một lá cho ${dead.name}`, (g, card) => {
        dead.hand.push(card);
        this.announcePass(g, dead, card);
        this.log(`${g.name} cúng cho ${dead.name} một lá.`);
      });
    },
    grave_robber() {
      this.collectCards('grave_robber', this.dead(), 'Grave Robber — chọn một lá để xáo vào chồng bài', (g, card) => {
        this.s.deck.push(card);
        this.announceToDeck(g);
        this.log(`Một lá của ${g.name} bị xáo vào chồng bài.`);
      });
      this.later(() => this.shuffle(this.s.deck));
    },
    draw_bottom(p) {
      this.drawCard(p, 'bottom');
      this.later(() => this.endStep());
    },
    dig(p) {
      const s = this.s;
      this.refill();
      const first = s.deck.shift();
      if (!first) return this.endStep();
      if (p.blind) this.unblind(p);
      this.log(`${p.name} đào sâu…`);
      this.ask({
        type: 'keep',
        players: [p.id],
        data: { title: 'Dig Deeper', keepLabel: 'Giữ lá này', otherLabel: 'Úp lại, rút lá kế tiếp' },
        secret: { [p.id]: { card: pub(first) } },
        handle: (answers) => {
          if (answers[p.id].keep || !s.deck.length) {
            this.receiveDrawn(p, first);
          } else {
            const second = s.deck.shift();
            s.deck.unshift(first);
            p.seen?.set(first.id, first.kind);
            this.log(`${p.name} úp lá đầu lại và rút lá kế tiếp.`);
            this.receiveDrawn(p, second);
          }
        },
      });
      this.later(() => this.endStep());
    },
    raising_heck(p) {
      const s = this.s;
      this.refill();
      const card = s.deck.pop();
      if (!card) return this.endStep();
      this.ask({
        type: 'keep',
        players: [p.id],
        data: { title: 'Raising Heck — lá dưới cùng', keepLabel: 'Giữ lá này', otherLabel: 'Đặt lên trên cùng' },
        secret: { [p.id]: { card: pub(card) } },
        handle: (answers) => {
          if (answers[p.id].keep) {
            if (p.blind) this.unblind(p);
            this.receiveDrawn(p, card);
          } else {
            s.deck.unshift(card);
            p.seen?.set(card.id, card.kind);
            this.log(`${p.name} đặt lá dưới cùng lên trên cùng.`);
          }
        },
      });
      this.later(() => this.endStep());
    },
    bury(p) {
      this.refill();
      const card = this.s.deck.shift();
      if (!card) return this.endStep();
      if (p.blind) this.unblind(p);
      this.askInsert(p, card, 'Bury — nhét lá này vào đâu?');
      this.later(() => this.endStep());
    },
    take(p, { target, card }) {
      const t = this.player(target);
      if (!t?.alive) return;
      this.clearTake(t);
      const placed = this.removeFromDiscard(card.id);
      if (placed) {
        placed.owner = p.id;
        t.table.push(placed);
      }
      t.takenBy = p.id;
      this.log(`${p.name} chờ hớt tay trên lá tiếp theo của ${t.name}.`);
    },
    mark(p, { target }) {
      const t = this.player(target);
      const unmarked = t.hand.filter((c) => !t.marked.includes(c.id));
      if (!unmarked.length) return this.log(`${t.name} không còn lá nào để đánh dấu.`);
      const c = this.pick(unmarked);
      t.marked.push(c.id);
      this.log(`Một lá của ${t.name} bị lật cho mọi người thấy: ${name(c.kind)}.`);
    },
    curse(p, { target }) {
      const t = this.player(target);
      t.blind = true;
      // New ids, so the blinded player cannot track their cards by position or id.
      for (const c of t.hand) {
        const id = this.cid();
        t.marked = t.marked.map((m) => (m === c.id ? id : m));
        c.id = id;
      }
      this.shuffle(t.hand);
      this.log(`${t.name} bị bịt mắt — phải chơi mù cho tới khi rút bài.`, 'bad');
    },
    tower(p, { stash, card }) {
      const placed = this.removeFromDiscard(card.id);
      if (placed) p.table.push(placed);
      const stored = stash.map((id) => this.takeFromHand(p, id)).filter(Boolean);
      p.safe.push(...stored);
      this.log(`${p.name} dựng Tower of Power${stored.length ? ` và cất ${stored.length} lá vào trong` : ''}.`);
      this.checkHeldBombs(p);
    },
    barking(p, { card }) {
      let holder = null;
      let twin = null;
      for (const o of this.alive()) {
        twin = o.hand.find((c) => c.kind === 'barking') ?? o.table.find((c) => c.kind === 'barking');
        if (twin) {
          holder = o;
          break;
        }
      }
      if (!holder) {
        const placed = this.removeFromDiscard(card.id);
        if (placed) p.table.push(placed);
        this.log(`${p.name} đặt Barking Kitten trước mặt — chờ lá còn lại.`);
        return;
      }
      if (holder.hand.includes(twin)) this.takeFromHand(holder, twin.id);
      else holder.table = holder.table.filter((c) => c !== twin);
      this.s.discard.push(twin);
      this.log(`Hai quả Barking Kitten gặp nhau — ${holder.name} dính đòn!`, 'bad');
      this.explode(holder, null);
    },
    armageddon(p) {
      const s = this.s;
      const godcat = s.altar.find((c) => c.kind === 'godcat');
      if (!godcat) return this.endStep();
      const devil = s.altar.find((c) => c.kind === 'devil');
      s.altar = s.altar.filter((c) => c !== godcat && c !== devil);
      const alive = this.shuffle(this.alive());
      const lucky = alive[0];
      const unlucky = alive[1] ?? alive[0];
      lucky.hand.push(godcat);
      this.log(`Armageddon! Godcat về tay ${lucky.name}.`, 'good');
      if (devil) {
        this.log(`Devilcat tìm tới ${unlucky.name}!`, 'bad');
        const bucket = this.takeKind(unlucky, 'defuse');
        if (bucket) {
          s.discard.push(bucket);
          this.log(`${unlucky.name} mất một Defuse để đuổi Devilcat.`);
        } else {
          this.emit('BOOM', { playerId: unlucky.id });
          this.eliminate(unlucky, null);
        }
        s.altar.push(devil);
      }
      if (p.id === s.currentId) this.endStep();
    },
  };

  // --- what each player may see ---------------------------------------------------------------
  view(viewerId) {
    const s = this.s;
    const me = this.player(viewerId);
    const counts = this.counts();
    return {
      gameId: 'phao-tet',
      roomId: s.roomId,
      hostId: s.hostId,
      phase: s.phase,
      config: { ...s.config, counts },
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isBot: p.isBot,
        connected: p.connected,
        alive: p.alive,
        handCount: p.hand.length,
        table: p.table.map(pub),
        safeCount: p.safe.length,
        marked: p.hand.filter((c) => p.marked.includes(c.id)).map(pub),
        blind: p.blind,
        takenBy: p.takenBy,
      })),
      hand: me ? (me.blind ? me.hand.map((c) => ({ id: c.id, hidden: true })) : me.hand.map(pub)) : [],
      deckCount: s.deck.length,
      deckFaceUp: s.deck.flatMap((c, index) => (c.faceUp ? [{ index, kind: c.kind }] : [])),
      discard: s.discard.slice(-8).map(pub),
      discardCount: s.discard.length,
      outCount: s.out.length,
      altar: s.altar.map(pub),
      direction: s.direction,
      currentId: s.currentId,
      turnsLeft: s.turnsLeft,
      turnDeadline: s.turnDeadline,
      stage: s.pending ? 'window' : s.prompts.length ? 'prompt' : this.queue.length ? 'busy' : 'turn',
      pending: s.pending && {
        id: s.pending.id,
        kind: s.pending.kind,
        label: s.pending.label,
        by: s.pending.by,
        target: s.pending.target,
        cards: s.pending.cards,
        nopes: s.pending.nopes,
        watch: s.pending.watch,
        deadline: s.pending.deadline,
      },
      prompts: s.prompts.map((q) => ({
        id: q.id,
        type: q.type,
        waiting: [...q.waiting],
        data: q.data,
        deadline: q.deadline,
        mine: q.waiting.has(viewerId),
        secret: q.secret[viewerId] ?? null,
      })),
      winnerId: s.winnerId,
      winReason: s.winReason,
    };
  }

  /** Every card in the game, wherever it is (used by tests to check nothing is lost). */
  countAll() {
    const s = this.s;
    return (
      s.deck.length +
      s.discard.length +
      s.out.length +
      s.altar.length +
      s.players.reduce((n, p) => n + p.hand.length + p.table.length + p.safe.length, 0)
    );
  }

  // --- bots, and stand-ins for players who are away ---------------------------------------------
  think() {
    if (this.closed || this.s.phase !== 'playing') return;
    for (const p of this.s.players) {
      const auto = p.isBot || (this.humanTimeouts && !p.connected);
      if (!auto || this.botTimers.has(p.id)) continue;
      const delay = this.botDelay(p);
      if (delay == null) continue;
      this.botTimers.set(
        p.id,
        this.after(delay, () => {
          this.botTimers.delete(p.id);
          this.botStep(p);
          this.think();
        }),
      );
    }
  }

  botDelay(p) {
    const s = this.s;
    const away = !p.isBot;
    if (s.prompts.some((q) => q.waiting.has(p.id))) return away ? TIMING.away : TIMING.botPrompt;
    if (s.pending) {
      if (away) return null;
      if (s.pending.watch) return p.alive && this.count(p, 'clairvoyance') && p.id !== s.pending.by ? 500 : null;
      return this.wantsNope(p) ? 400 + this.rand(Math.max(1, TIMING.window - 1400)) : null;
    }
    if (!this.blocked() && !this.queue.length && s.currentId === p.id && p.alive) return away ? TIMING.away : TIMING.bot;
    return null;
  }

  wantsNope(p) {
    const pending = this.s.pending;
    if (!p.alive || p.blind || !this.count(p, 'nope') || !pending) return false;
    const key = `${pending.id}:${pending.nopes}`;
    if (p.nopeKey === key) return false;
    p.nopeKey = key;
    const happening = pending.nopes % 2 === 0;
    const hitsMe =
      pending.target === p.id ||
      (['attack', 'attack_dead'].includes(pending.kind) && this.nextAlive(pending.by) === p.id);
    if (happening && pending.by !== p.id) return hitsMe ? this.random() < 0.7 : this.random() < 0.05;
    if (!happening && pending.by === p.id) return this.random() < 0.6;
    return false;
  }

  botStep(p) {
    const s = this.s;
    if (s.phase !== 'playing') return;
    const prompt = s.prompts.find((q) => q.waiting.has(p.id));
    if (prompt) return this.answer(p, { promptId: prompt.id, ...this.autoAnswer(prompt, p) });
    if (s.pending) {
      if (s.pending.watch) {
        const eye = p.hand.find((c) => c.kind === 'clairvoyance');
        if (eye) this.play(p, { cardIds: [eye.id] });
        return;
      }
      if (p.nopeKey === `${s.pending.id}:${s.pending.nopes}`) this.nope(p);
      return;
    }
    if (!this.canTurn(p)) return;
    if (!p.isBot) return this.draw(p); // away: just draw
    this.botTurn(p);
  }

  botTurn(p) {
    const s = this.s;
    if (p.blind) {
      if (this.random() < 0.3 && p.hand.length && this.play(p, { cardIds: [this.pick(p.hand).id] })) return;
      return this.draw(p);
    }
    const top = s.deck[0];
    const knownTop = top && (top.faceUp ? top.kind : p.seen?.get(top.id));
    const bombs = s.deck.filter((c) => DEADLY.has(c.kind)).length;
    const danger = DEADLY.has(knownTop) || (bombs / Math.max(1, s.deck.length) > 0.35 && this.random() < 0.5);
    const others = this.alive().filter((o) => o.id !== p.id);
    const richest = [...others].sort((a, b) => b.hand.length + b.safe.length - a.hand.length - a.safe.length)[0];
    const has = (kind) => p.hand.find((c) => c.kind === kind);
    const tryPlay = (cards, extra = {}) => this.play(p, { cardIds: cards.map((c) => c.id), target: richest?.id, ...extra });

    if ((this.botPlays ?? 0) < 4) {
      if (danger) {
        for (const kind of ['super_skip', 'skip', 'attack', 'targeted_attack', 'reverse', 'attack_dead', 'shuffle', 'shuffle_now', 'draw_bottom', 'bury', 'dig', 'raising_heck', 'catomic', 'swap']) {
          const c = has(kind);
          if (c && tryPlay([c])) return;
        }
        const god = has('godcat');
        if (god && tryPlay([god], { as: 'skip' })) return;
      }
      if (this.random() < 0.35) {
        const options = [];
        for (const kind of [
          'see3', 'see5', 'alter3', 'alter3now', 'alter5', 'share3', 'reveal3', 'favor', 'mark', 'take', 'curse', 'garbage',
          'potluck', 'grave_robber', 'barking', 'personal_attack', 'clone', 'feed_dead', 'armageddon',
        ]) {
          const c = has(kind);
          if (c) options.push(() => tryPlay([c], { target: kind === 'feed_dead' ? this.dead()[0]?.id : richest?.id }));
        }
        const god = has('godcat');
        if (god) options.push(() => tryPlay([god], { as: this.pick(['see3', 'favor', 'shuffle', 'alter3']) }));
        const tower = has('tower');
        if (tower) {
          const stash = p.hand.filter((c) => isFood(c.kind)).slice(0, 2).map((c) => c.id);
          options.push(() => tryPlay([tower], { cards: stash }));
        }
        const foods = p.hand.filter((c) => isFood(c.kind));
        const byKind = {};
        for (const c of foods) (byKind[CARDS[c.kind].wild ? '*' : c.kind] ??= []).push(c);
        for (const [kind, list] of Object.entries(byKind)) {
          const wild = kind === '*' ? [] : byKind['*'] ?? [];
          const set = [...list, ...wild];
          if (set.length >= 3) options.push(() => tryPlay(set.slice(0, 3), { named: 'defuse' }));
          else if (set.length >= 2) options.push(() => tryPlay(set.slice(0, 2)));
        }
        if (options.length && this.pick(options)()) return;
      }
    }
    this.draw(p);
  }
}
