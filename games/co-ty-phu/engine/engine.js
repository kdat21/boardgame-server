// Authoritative rules engine for the game. It is transport-agnostic and has no
// browser or Node dependencies, so the same file runs in two places:
//   - in the browser, behind MockServer, for practice games against bots;
//   - on the Node server (apps/server), one instance per room.
// It speaks the event contract documented in ../client/services/socket.js.

import {
  ANIM,
  BOARD_SIZE,
  CORNERS,
  LABELS,
  PLAYER_COLORS,
  RULES,
  TILE,
  buyCost,
  buyoutCost,
  championshipFactor,
  createTiles,
  money,
  monopolyProgress,
  playerAssets,
  maxBuyLevel,
  maxUpgradeLevel,
  rentFor,
  sellValue,
  upgradeCost,
} from './boardConfig.js';

const BOT_DELAY = 900;
const ROLL_SECONDS = 45; // how long a connected human may sit on the dice (server games only)
const AWAY_DELAY = 2500; // a disconnected human's turn is played for them after this long
const MAX_PLAYERS = 4;

const SECRET_CARDS = [
  { id: 'escape', title: LABELS.escapeCard, text: 'Giữ lá này. Dùng để rời Campuchia ngay lập tức.', effect: 'escape', tone: 'good' },
  { id: 'lottery', title: 'Trúng Vietlott', text: 'Vận may gõ cửa. Nhận ƒ200.', effect: 'cash', amount: 200, tone: 'good' },
  { id: 'lixi', title: 'Lì xì Tết', text: 'Cả nhà mừng tuổi bạn. Nhận ƒ120.', effect: 'cash', amount: 120, tone: 'good' },
  { id: 'repair', title: 'Xe hỏng giữa đường', text: 'Sửa xe trên đèo Hải Vân. Trả ƒ150.', effect: 'cash', amount: -150, tone: 'bad' },
  { id: 'lost', title: 'Lạc đường', text: 'Đi nhầm qua biên giới — tới thẳng Campuchia.', effect: 'island', tone: 'bad' },
  { id: 'home', title: 'Về lại đất Cảng', text: 'Quay về Cảng Hải Phòng và nhận lương.', effect: 'start', tone: 'good' },
  { id: 'metro', title: 'Vé Siêu Metro', text: 'Tới ga Siêu Metro. Lượt sau bạn được đi bất kỳ đâu.', effect: 'tour', tone: 'good' },
  { id: 'wedding', title: 'Mừng cưới', text: 'Mỗi đối thủ mừng bạn ƒ50.', effect: 'collect', amount: 50, tone: 'good' },
  { id: 'double_rent', title: 'Phí đường tăng gấp đôi', text: 'Lần tới bạn dừng ở đất người khác, phải trả gấp đôi phí.', effect: 'rent_mod', mult: 2, tone: 'bad' },
  { id: 'half_rent', title: 'Giảm giá lưu trú', text: 'Lần tới bạn dừng ở đất người khác, chỉ trả một nửa phí.', effect: 'rent_mod', mult: 0.5, tone: 'good' },
  { id: 'rent_up', title: 'Du lịch bùng nổ', text: 'Phí của mọi ô bạn sở hữu tăng lên 120% (làm tròn chục).', effect: 'rent_scale', scale: 1.2, tone: 'good' },
  { id: 'rent_down', title: 'Mùa du lịch ế ẩm', text: 'Phí của mọi ô bạn sở hữu giảm còn 85% (làm tròn chục).', effect: 'rent_scale', scale: 0.85, tone: 'bad' },
  { id: 'host_sea', title: 'Đăng cai SEA Games', text: 'Chọn một ô của bạn để đăng cai SEA Games — phí nhân đôi.', effect: 'host', tone: 'good' },
  { id: 'goto_sea', title: 'Đi xem SEA Games', text: 'Di chuyển thẳng tới ô đang đăng cai SEA Games.', effect: 'goto_host', tone: 'info' },
  { id: 'blackout', title: 'Cắt điện', text: 'Chọn một ô của đối thủ để cắt điện: không thu được phí cho tới khi chủ ô qua Cảng Hải Phòng 3 lần. Không chọn được ô Cao ốc.', effect: 'blackout', tone: 'good' },
  { id: 'degrade', title: 'Xuống cấp', text: 'Chọn một ô của đối thủ để hạ một cấp xây dựng. Không chọn được ô Cao ốc.', effect: 'degrade', tone: 'good' },
];

const rollDie = () => 1 + Math.floor(Math.random() * 6);

export class GameEngine {
  /**
   * @param emit           called as emit(event, payload) for every outgoing event
   * @param roomId         echoed in the state snapshot
   * @param humanTimeouts  play a default move for humans who run out of time or
   *                       disconnect (wanted on a server, not in solo practice)
   * @param timeScale      multiplies every internal delay; < 1 speeds games up for tests
   */
  constructor({ emit, roomId = 'practice', humanTimeouts = false, timeScale = 1 }) {
    this.timers = new Set();
    this.closed = false;
    this.again = false;
    this.thinkToken = 0;
    this.humanTimeouts = humanTimeouts;
    this.timeScale = timeScale;
    this.deliver = (event, payload) => {
      const copy = structuredClone(payload ?? {});
      this.after(0, () => emit(event, copy));
    };
    this.s = {
      roomId,
      hostId: null,
      players: [],
      tiles: createTiles(),
      currentTurnPlayerId: null,
      dice: [1, 1],
      doublesCount: 0,
      gamePhase: 'waiting',
      pendingAction: null,
    };
  }

  get state() {
    return this.s;
  }

  // --- plumbing -------------------------------------------------------------
  after(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.closed) fn();
    }, ms * this.timeScale);
    this.timers.add(id);
  }

  close() {
    this.closed = true;
    this.timers.forEach(clearTimeout);
  }

  /** Send an arbitrary event to the room (used by hosts of the engine for acks and notices). */
  emit(event, payload) {
    this.deliver(event, payload);
  }

  /** Entry point for player actions. Unknown events and out-of-turn actions are ignored. */
  act(playerId, event, payload = {}) {
    const handler = {
      START_GAME: this.start,
      ROLL_DICE: this.roll,
      BUY_PROPERTY: this.buy,
      UPGRADE_PROPERTY: this.upgrade,
      BUYOUT_PROPERTY: this.buyout,
      SELL_PROPERTY: this.sell,
      SECRET_TARGET: this.secretTarget,
      USE_WORLD_CHAMPIONSHIP: this.championship,
      USE_WORLD_TOUR: this.worldTour,
      ESCAPE_ISLAND: this.escape,
      SKIP_ACTION: this.skip,
    }[event];
    if (handler && this.s.gamePhase !== 'ended') handler.call(this, playerId, payload ?? {});
  }

  log(message, tone = 'info') {
    this.deliver('LOG', { message, tone });
  }

  /** Tell clients cash moved, so they can animate it. `from` / `to` are player ids or 'bank'. */
  flow(from, to, amount) {
    if (amount > 0) this.deliver('MONEY', { from, to, amount });
  }

  sync() {
    const { players, tiles } = this.s;
    players.forEach((p) => {
      p.ownedProperties = tiles.filter((t) => t.ownerId === p.id).map((t) => t.index);
      p.totalAssets = playerAssets(p, tiles);
    });
    this.deliver('GAME_STATE', this.s);
  }

  player(id) {
    return this.s.players.find((p) => p.id === id);
  }

  get current() {
    return this.player(this.s.currentTurnPlayerId);
  }

  isPending(playerId, type) {
    const pa = this.s.pendingAction;
    return pa && pa.playerId === playerId && pa.type === type;
  }

  pend(type, player, extra = {}) {
    const selecting = ['championship', 'world_tour', 'blackout', 'degrade'].includes(type);
    this.s.gamePhase = selecting ? 'select_tile' : 'action_modal';
    this.s.pendingAction = {
      type,
      playerId: player.id,
      tileIndex: player.position,
      deadline: Date.now() + RULES.actionSeconds * 1000,
      ...extra,
    };
    this.sync();
    this.botThink();
  }

  // --- lobby ----------------------------------------------------------------
  /** Seat a player before the game starts. Returns the player, or null if the table is closed or full. */
  addPlayer({ id, name, color, variant, isBot = false }) {
    const { players } = this.s;
    if (this.s.gamePhase !== 'waiting' || players.length >= MAX_PLAYERS || this.player(id)) return null;
    const taken = new Set(players.map((p) => p.color));
    const free = PLAYER_COLORS.find((c) => !taken.has(c.hex))?.hex;
    const player = {
      id,
      name: name || `Người chơi ${players.length + 1}`,
      avatar: null,
      variant: variant || null, // which figure the player chose; null lets clients pick one for them
      color: color && !taken.has(color) ? color : free,
      cash: RULES.startingCash,
      totalAssets: RULES.startingCash,
      position: 0,
      lostIslandTurns: 0,
      worldTourActive: false,
      ownedProperties: [],
      escapeCards: 0,
      bankrupt: false,
      laps: 0,
      isBot,
      connected: true,
    };
    players.push(player);
    if (!this.s.hostId && !isBot) this.s.hostId = id;
    return player;
  }

  /** Unseat a player who leaves before the game starts; the host role passes to the next human. */
  removePlayer(id) {
    if (this.s.gamePhase !== 'waiting') return;
    this.s.players = this.s.players.filter((p) => p.id !== id);
    if (this.s.hostId === id) this.s.hostId = this.s.players.find((p) => !p.isBot)?.id ?? null;
  }

  /** Mark a human as away or back. While away, their moves are made for them so the table never stalls. */
  setConnected(id, connected) {
    const p = this.player(id);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (!['waiting', 'ended'].includes(this.s.gamePhase)) this.botThink();
    this.sync();
  }

  start(playerId) {
    if (playerId !== this.s.hostId || this.s.gamePhase !== 'waiting' || this.s.players.length < 2) return;
    this.s.currentTurnPlayerId = this.s.players[0].id;
    this.s.gamePhase = 'rolling';
    this.deliver('START_GAME', { state: this.s });
    this.beginTurn();
  }

  // --- turn flow ------------------------------------------------------------
  beginTurn() {
    const p = this.current;
    this.again = false;
    if (p.lostIslandTurns > 0) return this.pend('island', p);
    if (p.worldTourActive) return this.pend('world_tour', p);
    this.s.gamePhase = 'rolling';
    this.s.pendingAction = null;
    this.sync();
    this.botThink();
  }

  endTurn() {
    const { players } = this.s;
    let i = players.findIndex((p) => p.id === this.s.currentTurnPlayerId);
    do i = (i + 1) % players.length;
    while (players[i].bankrupt);
    this.s.currentTurnPlayerId = players[i].id;
    this.s.doublesCount = 0;
    this.beginTurn();
  }

  /** Close out the current action, check victory, then re-roll or pass the turn. */
  finish() {
    this.s.pendingAction = null;
    const alive = this.s.players.filter((p) => !p.bankrupt);
    for (const p of alive) {
      const { won } = monopolyProgress(p.id, this.s.tiles);
      if (won) return this.gameOver(p, won);
    }
    if (alive.length === 1) return this.gameOver(alive[0], 'last_standing');

    const p = this.current;
    if (this.again && !p.bankrupt && p.lostIslandTurns === 0) {
      this.again = false;
      this.s.gamePhase = 'rolling';
      this.log(`${p.name} đổ được đôi và đi tiếp.`);
      this.sync();
      this.botThink();
    } else {
      this.endTurn();
    }
  }

  gameOver(winner, reason) {
    this.s.gamePhase = 'ended';
    this.s.pendingAction = null;
    this.s.winnerId = winner.id;
    this.sync();
    this.deliver('GAME_OVER', { winnerId: winner.id, reason });
  }

  roll(playerId) {
    const p = this.current;
    const onIsland = this.isPending(playerId, 'island');
    if (p?.id !== playerId || !(this.s.gamePhase === 'rolling' || onIsland)) return;

    const dice = [rollDie(), rollDie()];
    const doubles = dice[0] === dice[1];
    const total = dice[0] + dice[1];
    this.s.dice = dice;
    this.s.pendingAction = null;
    this.s.gamePhase = 'moving';
    this.deliver('ROLL_DICE', { playerId, dice, doubles });

    if (onIsland) {
      if (doubles) {
        p.lostIslandTurns = 0;
        this.deliver('ESCAPE_ISLAND', { playerId, method: 'roll', success: true });
        this.sync();
        this.after(ANIM.diceMs, () => this.move(p, total));
      } else {
        p.lostIslandTurns -= 1;
        this.deliver('ESCAPE_ISLAND', { playerId, method: 'roll', success: false, turnsLeft: p.lostIslandTurns });
        this.sync();
        this.after(ANIM.diceMs + 500, () => this.endTurn());
      }
      return;
    }

    if (doubles) {
      this.s.doublesCount += 1;
      if (this.s.doublesCount >= RULES.maxDoubles) {
        this.sync();
        this.after(ANIM.diceMs, () => {
          this.log(`${p.name} đổ đôi ba lần liên tiếp và bị đưa sang Campuchia.`, 'bad');
          this.sendToIsland(p);
          this.finish();
        });
        return;
      }
    }
    this.again = doubles;
    this.sync();
    this.after(ANIM.diceMs, () => this.move(p, total));
  }

  move(p, steps) {
    const from = p.position;
    const path = Array.from({ length: steps }, (_, i) => (from + i + 1) % BOARD_SIZE);
    const to = path[path.length - 1];
    if (from + steps >= BOARD_SIZE) {
      p.laps = (p.laps || 0) + 1;
      this.paySalary(p);
      this.restorePower(p);
    }
    p.position = to;
    this.deliver('PLAYER_MOVED', { playerId: p.id, from, to, path });
    this.sync();
    this.after(path.length * ANIM.stepMs + 300, () => this.land(p));
  }

  teleport(p, to) {
    const from = p.position;
    p.position = to;
    this.deliver('PLAYER_MOVED', { playerId: p.id, from, to, teleport: true });
  }

  paySalary(p) {
    p.cash += RULES.salary;
    this.flow('bank', p.id, RULES.salary);
    this.log(`${p.name} qua Cảng Hải Phòng và nhận ${money(RULES.salary)}.`, 'good');
  }

  sendToIsland(p) {
    this.teleport(p, CORNERS.ISLAND);
    p.lostIslandTurns = RULES.islandTurns;
    this.again = false;
  }

  land(p) {
    const t = this.s.tiles[p.position];
    switch (t.type) {
      case TILE.ISLAND:
        p.lostIslandTurns = RULES.islandTurns;
        this.again = false;
        this.log(`${p.name} mắc cạn ở Campuchia.`, 'bad');
        return this.finish();

      case TILE.CHAMPIONSHIP:
        if (this.s.tiles.some((x) => x.type === TILE.CITY && x.ownerId === p.id)) {
          return this.pend('championship', p);
        }
        this.log(`${p.name} tới SEA Games nhưng chưa có thành phố nào để đăng cai.`);
        return this.finish();

      case TILE.TOUR:
        p.worldTourActive = true;
        this.again = false;
        this.log(`${p.name} lên Siêu Metro — lượt sau được đi tới bất kỳ đâu.`, 'good');
        return this.finish();

      case TILE.TAX: {
        // The fine is a share of everything the player owns, cash and property alike.
        const amount = Math.round(playerAssets(p, this.s.tiles) * RULES.taxRate);
        const sellableValue = this.sellable(p).reduce((sum, x) => sum + sellValue(x), 0);
        if (p.cash < amount && p.cash + sellableValue >= amount) {
          this.log(`${p.name} phải nộp ${money(amount)} tại ${t.name} nhưng không đủ tiền mặt — phải bán bớt tài sản.`, 'bad');
          return this.pend('sell', p, { debt: amount, creditorId: 'bank', tileIndex: t.index });
        }
        this.payTax(p, amount);
        return this.finish();
      }

      case TILE.SECRET: {
        const usable = SECRET_CARDS.filter((c) => this.cardUsable(c, p));
        const card = usable[Math.floor(Math.random() * usable.length)];
        this.deliver('DRAW_SECRET', { playerId: p.id, card });
        return this.pend('secret', p, { card });
      }

      case TILE.CITY:
      case TILE.BEACH:
        return this.landOnProperty(p, t);

      default:
        return this.finish();
    }
  }

  landOnProperty(p, t) {
    if (!t.ownerId) {
      // Cities can be bought at level 0-2 on the first trip round the board, 0-3 afterwards.
      if (p.cash >= t.price) return this.pend('buy', p, { maxLevel: t.type === TILE.CITY ? maxBuyLevel(p.laps) : 0 });
      this.log(`${p.name} không đủ tiền mua ${t.name}.`);
      return this.finish();
    }

    if (t.ownerId === p.id) {
      const canBuild =
        t.type === TILE.CITY &&
        t.buildingLevel < RULES.maxLevel &&
        p.cash >= upgradeCost(t, t.buildingLevel, t.buildingLevel + 1);
      return canBuild ? this.pend('upgrade', p, { maxLevel: maxUpgradeLevel(t.buildingLevel) }) : this.finish();
    }

    const owner = this.player(t.ownerId);
    let rent = rentFor(t, this.s.tiles);
    if (p.rentMod && rent > 0) {
      // A card changed what this player pays the next time they owe rent.
      rent = Math.round(rent * p.rentMod.mult);
      this.log(`${p.name} ${p.rentMod.mult > 1 ? 'phải trả gấp đôi' : 'chỉ trả một nửa'} phí lần này.`, p.rentMod.mult > 1 ? 'bad' : 'good');
      p.rentMod = null;
    }
    // Short of cash but able to cover the rent by selling land to the bank: let them choose what to sell.
    if (p.cash < rent && p.cash + this.sellable(p).reduce((sum, x) => sum + sellValue(x), 0) >= rent) {
      this.log(`${p.name} không đủ ${money(rent)} trả phí cho ${owner.name} — phải bán bớt tài sản.`, 'bad');
      return this.pend('sell', p, { debt: rent, creditorId: owner.id, tileIndex: t.index });
    }
    this.payRent(p, owner, t, rent);
    if (p.bankrupt) return this.finish();

    const canBuyout =
      t.type === TILE.CITY && t.buildingLevel < RULES.maxLevel && p.cash >= buyoutCost(t);
    return canBuyout ? this.pend('buyout', p, { rentPaid: rent }) : this.finish();
  }

  /** Can this card do something for the player right now? Cards with no possible effect are never drawn. */
  cardUsable(card, p) {
    switch (card.effect) {
      case 'rent_scale':
        return this.s.tiles.some((t) => t.ownerId === p.id);
      case 'host':
        return this.s.tiles.some((t) => t.type === TILE.CITY && t.ownerId === p.id);
      case 'goto_host':
        return this.s.tiles.some((t) => championshipFactor(t) > 1 && t.index !== p.position);
      case 'blackout':
      case 'degrade':
        return this.targets(p, card.effect).length > 0;
      default:
        return true;
    }
  }

  /** Opponents' houses a blackout / downgrade card may hit. The top level is untouchable. */
  targets(p, kind) {
    return this.s.tiles.filter(
      (t) =>
        t.type === TILE.CITY &&
        t.ownerId &&
        t.ownerId !== p.id &&
        !this.player(t.ownerId)?.bankrupt &&
        t.buildingLevel < RULES.maxLevel &&
        (kind === 'degrade' ? t.buildingLevel >= 1 : !(t.blackout > 0)),
    );
  }

  /** Each pass of the start tile brings the owner's blacked-out tiles one step closer to power. */
  restorePower(p) {
    this.s.tiles
      .filter((t) => t.ownerId === p.id && t.blackout > 0)
      .forEach((t) => {
        t.blackout -= 1;
        this.log(t.blackout > 0 ? `${t.name} còn ${t.blackout} lần qua Cảng nữa là có điện lại.` : `${t.name} đã có điện trở lại.`, 'good');
      });
  }

  /** Everything a player could sell to the bank. */
  sellable(p) {
    return this.s.tiles.filter((x) => x.ownerId === p.id);
  }

  /** The Ông can fine, as far as cash goes; whoever cannot cover it goes bankrupt. */
  payTax(p, amount) {
    const paid = Math.min(amount, p.cash);
    p.cash -= paid;
    this.flow(p.id, 'bank', paid);
    this.deliver('PAY_TAX', { playerId: p.id, amount: paid });
    if (paid < amount) this.bankrupt(p);
  }

  /** Pay what is owed, as far as cash goes; whoever cannot cover it goes bankrupt. */
  payRent(p, owner, t, rent) {
    if (rent <= 0) {
      if (t.blackout > 0) this.log(`${t.name} đang mất điện — ${p.name} không phải trả phí.`, 'good');
      return;
    }
    const paid = Math.min(rent, p.cash);
    p.cash -= paid;
    owner.cash += paid;
    this.flow(p.id, owner.id, paid);
    this.log(`${p.name} trả ${money(paid)} phí cho ${owner.name} tại ${t.name}.`, 'bad');
    if (paid < rent) this.bankrupt(p);
  }

  bankrupt(p) {
    p.bankrupt = true;
    p.cash = 0;
    p.worldTourActive = false;
    p.lostIslandTurns = 0;
    this.again = false;
    this.s.tiles.forEach((t) => {
      if (t.ownerId === p.id) Object.assign(t, { ownerId: null, buildingLevel: 0, championshipMultiplier: 1, rentScale: 1, blackout: 0 });
    });
    this.deliver('BANKRUPT', { playerId: p.id });
  }

  // --- player actions -------------------------------------------------------
  buy(playerId, { level = 0 } = {}) {
    if (!this.isPending(playerId, 'buy')) return;
    const p = this.player(playerId);
    const t = this.s.tiles[p.position];
    const cap = this.s.pendingAction.maxLevel ?? 0;
    const target = t.type === TILE.CITY ? Math.max(0, Math.min(Number(level) || 0, cap)) : 0;
    const cost = buyCost(t, target);
    if (p.cash < cost) return;
    p.cash -= cost;
    this.flow(p.id, 'bank', cost);
    t.ownerId = p.id;
    t.buildingLevel = target;
    this.deliver('BUY_PROPERTY', { playerId, tileIndex: t.index, price: cost, buildingLevel: target });
    this.finish();
  }

  upgrade(playerId, { level }) {
    if (!this.isPending(playerId, 'upgrade')) return;
    const p = this.player(playerId);
    const t = this.s.tiles[p.position];
    const target = level ?? t.buildingLevel + 1;
    const cost = upgradeCost(t, t.buildingLevel, target);
    const cap = this.s.pendingAction.maxLevel ?? maxUpgradeLevel(t.buildingLevel);
    if (target <= t.buildingLevel || target > cap || target > RULES.maxLevel || p.cash < cost) return;
    p.cash -= cost;
    this.flow(p.id, 'bank', cost);
    t.buildingLevel = target;
    this.deliver('UPGRADE_PROPERTY', { playerId, tileIndex: t.index, buildingLevel: target, cost });
    this.finish();
  }

  buyout(playerId) {
    if (!this.isPending(playerId, 'buyout')) return;
    const p = this.player(playerId);
    const t = this.s.tiles[p.position];
    const cost = buyoutCost(t);
    if (p.cash < cost || t.buildingLevel >= RULES.maxLevel) return;
    const previous = this.player(t.ownerId);
    p.cash -= cost;
    previous.cash += cost;
    this.flow(p.id, previous.id, cost);
    t.ownerId = p.id;
    Object.assign(t, { rentScale: 1, blackout: 0 }); // a new owner starts clean
    this.deliver('BUYOUT_PROPERTY', { playerId, tileIndex: t.index, fromPlayerId: previous.id, cost });
    this.finish();
  }

  /** The tile picked for a blackout or downgrade card. */
  secretTarget(playerId, { tileIndex } = {}) {
    const pa = this.s.pendingAction;
    if (!pa || pa.playerId !== playerId || !['blackout', 'degrade'].includes(pa.type)) return;
    const p = this.player(playerId);
    const t = this.s.tiles[tileIndex];
    if (!t || !this.targets(p, pa.type).includes(t)) return;
    const owner = this.player(t.ownerId);
    if (pa.type === 'blackout') {
      t.blackout = 3;
      this.log(`${p.name} cắt điện ${t.name} của ${owner.name} — chỉ có lại điện sau khi ${owner.name} qua Cảng Hải Phòng 3 lần.`, 'good');
    } else {
      t.buildingLevel -= 1;
      this.log(`${p.name} làm ${t.name} của ${owner.name} xuống cấp còn ${LABELS.levels[t.buildingLevel]}.`, 'good');
    }
    this.finish();
  }

  /** Sell one property to the bank while covering a debt. The top level only ever leaves this way. */
  sell(playerId, { tileIndex } = {}) {
    if (!this.isPending(playerId, 'sell')) return;
    const p = this.player(playerId);
    const t = this.s.tiles[tileIndex];
    if (!t || t.ownerId !== p.id) return;
    const value = sellValue(t);
    p.cash += value;
    this.flow('bank', p.id, value);
    Object.assign(t, { ownerId: null, buildingLevel: 0, championshipMultiplier: 1, rentScale: 1, blackout: 0 });
    this.deliver('SELL_PROPERTY', { playerId, tileIndex: t.index, value });
    this.log(`${p.name} bán ${t.name} cho ngân hàng được ${money(value)}.`, 'bad');

    const { debt, creditorId, tileIndex: rentTile } = this.s.pendingAction;
    if (p.cash >= debt) {
      this.s.pendingAction = null;
      if (creditorId === 'bank') this.payTax(p, debt);
      else this.payRent(p, this.player(creditorId), this.s.tiles[rentTile], debt);
      return this.finish();
    }
    this.pend('sell', p, { debt, creditorId, tileIndex: rentTile });
  }

  /** Sell cheapest first, the top level last, until the debt is covered. */
  liquidate(p) {
    const order = this.sellable(p).sort(
      (a, b) =>
        (a.buildingLevel >= RULES.maxLevel) - (b.buildingLevel >= RULES.maxLevel) || sellValue(a) - sellValue(b),
    );
    for (const t of order) {
      if (!this.isPending(p.id, 'sell')) break;
      this.sell(p.id, { tileIndex: t.index });
    }
  }

  championship(playerId, { tileIndex }) {
    if (!this.isPending(playerId, 'championship')) return;
    const t = this.s.tiles[tileIndex];
    if (!t || t.type !== TILE.CITY || t.ownerId !== playerId) return;
    this.s.tiles.forEach((x) => (x.championshipMultiplier = 1));
    t.championshipMultiplier = 2;
    this.deliver('USE_WORLD_CHAMPIONSHIP', { playerId, tileIndex, multiplier: 2 });
    this.finish();
  }

  worldTour(playerId, { tileIndex }) {
    if (!this.isPending(playerId, 'world_tour')) return;
    const p = this.player(playerId);
    if (!this.s.tiles[tileIndex] || tileIndex === p.position) return;
    const fee = Math.min(RULES.tourFee, p.cash);
    p.cash -= fee;
    this.flow(p.id, 'bank', fee);
    p.worldTourActive = false;
    this.deliver('USE_WORLD_TOUR', { playerId, tileIndex, fee });
    this.teleport(p, tileIndex);
    this.s.pendingAction = null;
    this.s.gamePhase = 'moving';
    this.sync();
    this.after(600, () => this.land(p));
  }

  escape(playerId, { method }) {
    if (!this.isPending(playerId, 'island')) return;
    const p = this.player(playerId);
    if (method === 'pay') {
      if (p.cash < RULES.bail) return;
      p.cash -= RULES.bail;
      this.flow(p.id, 'bank', RULES.bail);
    } else if (method === 'card') {
      if (p.escapeCards < 1) return;
      p.escapeCards -= 1;
    } else {
      return this.roll(playerId);
    }
    p.lostIslandTurns = 0;
    this.deliver('ESCAPE_ISLAND', { playerId, method, success: true });
    this.s.pendingAction = null;
    this.s.gamePhase = 'rolling';
    this.sync();
    this.botThink();
  }

  skip(playerId) {
    const pa = this.s.pendingAction;
    if (!pa || pa.playerId !== playerId) return;
    const p = this.player(playerId);
    switch (pa.type) {
      case 'island':
        return this.roll(playerId);
      case 'secret':
        return this.applyCard(p, pa.card);
      case 'sell':
        return this.liquidate(p);
      case 'blackout':
      case 'degrade':
        this.log(`${p.name} bỏ qua lá bài.`);
        return this.finish();
      case 'world_tour':
        p.worldTourActive = false;
        this.s.pendingAction = null;
        this.s.gamePhase = 'rolling';
        this.log(`${p.name} bỏ lượt đi Siêu Metro.`);
        this.sync();
        return this.botThink();
      default:
        return this.finish();
    }
  }

  applyCard(p, card) {
    switch (card.effect) {
      case 'escape':
        p.escapeCards += 1;
        break;
      case 'cash':
        {
          const before = p.cash;
          p.cash = Math.max(0, p.cash + card.amount);
          const diff = p.cash - before;
          if (diff >= 0) this.flow('bank', p.id, diff);
          else this.flow(p.id, 'bank', -diff);
        }
        break;
      case 'collect':
        this.s.players
          .filter((o) => o.id !== p.id && !o.bankrupt)
          .forEach((o) => {
            const paid = Math.min(card.amount, o.cash);
            o.cash -= paid;
            p.cash += paid;
            this.flow(o.id, p.id, paid);
          });
        break;
      case 'island':
        this.sendToIsland(p);
        break;
      case 'start':
        this.teleport(p, CORNERS.START);
        this.paySalary(p);
        break;
      case 'tour':
        this.teleport(p, CORNERS.TOUR);
        p.worldTourActive = true;
        this.again = false;
        break;
      case 'rent_mod':
        p.rentMod = { mult: card.mult };
        this.log(`${p.name}: lần tới ${card.mult > 1 ? 'trả gấp đôi' : 'chỉ trả một nửa'} phí khi dừng ở đất người khác.`, card.tone);
        break;
      case 'rent_scale': {
        const mine = this.s.tiles.filter((t) => t.ownerId === p.id);
        mine.forEach((t) => (t.rentScale = (t.rentScale ?? 1) * card.scale));
        this.log(`${p.name}: phí của ${mine.length} ô đổi thành ${Math.round(card.scale * 100)}%.`, card.tone);
        break;
      }
      case 'host':
        return this.pend('championship', p);
      case 'goto_host': {
        const target = this.s.tiles.find((t) => championshipFactor(t) > 1);
        if (!target) break;
        this.log(`${p.name} đi thẳng tới ${target.name} xem SEA Games.`);
        this.teleport(p, target.index);
        this.s.pendingAction = null;
        this.s.gamePhase = 'moving';
        this.sync();
        return this.after(600, () => this.land(p));
      }
      case 'blackout':
      case 'degrade':
        return this.pend(card.effect, p);
      default:
    }
    this.finish();
  }

  // --- bots -----------------------------------------------------------------
  /**
   * Called whenever the game starts waiting on someone. Bots answer after a
   * short pause; with `humanTimeouts`, humans get a default move once their
   * time is up (quickly if they are disconnected).
   */
  botThink() {
    const token = ++this.thinkToken;
    const { pendingAction, currentTurnPlayerId } = this.s;
    const actor = this.player(pendingAction?.playerId ?? currentTurnPlayerId);
    if (!actor) return;

    let delay;
    if (actor.isBot) delay = pendingAction?.type === 'secret' ? 2600 : BOT_DELAY; // let humans read the card
    else if (!this.humanTimeouts) return;
    else if (!actor.connected) delay = AWAY_DELAY;
    else delay = (pendingAction ? RULES.actionSeconds + 1.5 : ROLL_SECONDS) * 1000;

    this.after(delay, () => {
      if (token !== this.thinkToken) return; // the game has moved on since
      if (actor.isBot) this.botAct(actor);
      else this.defaultAct(actor);
    });
  }

  /** The move made for a human who ran out of time: roll when it is their turn, otherwise decline. */
  defaultAct(p) {
    const { gamePhase, pendingAction, currentTurnPlayerId } = this.s;
    if (pendingAction?.playerId === p.id) this.act(p.id, 'SKIP_ACTION');
    else if (gamePhase === 'rolling' && currentTurnPlayerId === p.id) this.act(p.id, 'ROLL_DICE');
  }

  botAct(p) {
    const { tiles, gamePhase, pendingAction: pa } = this.s;
    if (gamePhase === 'rolling' && this.s.currentTurnPlayerId === p.id) return this.act(p.id, 'ROLL_DICE');
    if (!pa || pa.playerId !== p.id) return;
    const t = tiles[p.position];

    switch (pa.type) {
      case 'island':
        if (p.escapeCards > 0) return this.act(p.id, 'ESCAPE_ISLAND', { method: 'card' });
        if (p.cash > RULES.bail * 4) return this.act(p.id, 'ESCAPE_ISLAND', { method: 'pay' });
        return this.act(p.id, 'ESCAPE_ISLAND', { method: 'roll' });

      case 'buy': {
        let level = 0;
        while (level < (pa.maxLevel ?? 0) && p.cash - buyCost(t, level + 1) >= 250) level++;
        if (p.cash - buyCost(t, level) < 100) return this.act(p.id, 'SKIP_ACTION');
        return this.act(p.id, 'BUY_PROPERTY', { tileIndex: t.index, level });
      }

      case 'upgrade': {
        let level = t.buildingLevel;
        while (level < (pa.maxLevel ?? RULES.maxLevel) && p.cash - upgradeCost(t, t.buildingLevel, level + 1) >= 150) level++;
        if (level === t.buildingLevel) return this.act(p.id, 'SKIP_ACTION');
        return this.act(p.id, 'UPGRADE_PROPERTY', { tileIndex: t.index, level });
      }

      case 'buyout':
        return this.act(p.id, p.cash >= buyoutCost(t) * 1.5 ? 'BUYOUT_PROPERTY' : 'SKIP_ACTION', { tileIndex: t.index });

      case 'blackout':
      case 'degrade': {
        const options = this.targets(p, pa.type).sort((a, b) => rentFor(b, tiles) - rentFor(a, tiles));
        if (!options.length) return this.act(p.id, 'SKIP_ACTION');
        return this.act(p.id, 'SECRET_TARGET', { tileIndex: options[0].index });
      }

      case 'championship': {
        const best = tiles
          .filter((x) => x.type === TILE.CITY && x.ownerId === p.id)
          .sort((a, b) => rentFor(b, tiles) - rentFor(a, tiles))[0];
        return this.act(p.id, 'USE_WORLD_CHAMPIONSHIP', { tileIndex: best.index });
      }

      case 'world_tour': {
        const options = tiles.filter(
          (x) => (x.type === TILE.CITY || x.type === TILE.BEACH) && !x.ownerId && x.price + 100 <= p.cash,
        );
        const pick = options.length ? options[Math.floor(Math.random() * options.length)].index : CORNERS.START;
        return this.act(p.id, 'USE_WORLD_TOUR', { tileIndex: pick });
      }

      default:
        return this.act(p.id, 'SKIP_ACTION');
    }
  }
}
