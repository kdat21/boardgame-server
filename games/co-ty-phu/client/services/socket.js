// Cờ Tỷ Phú's side of the wire: what each server event does to the game store,
// and the actions the UI can send. Connecting, reconnecting and room joining
// are generic and live in @boardgames/client-core.
//
// WIRE CONTRACT
// Every server→client payload may carry `state`, a full or partial snapshot
// ({ players, tiles, currentTurnPlayerId, dice, doublesCount, gamePhase,
// pendingAction, hostId }) which is merged into the store before the
// event-specific fields are applied. Tile references are read from
// `tileIndex` (or `tileId` / `index`).
//
//   client → server                         server → client
//   JOIN_ROOM { roomId, name, color,        JOIN_ROOM { playerId, roomId, state }
//               clientId }
//   START_GAME                              START_GAME { state }
//   ROLL_DICE                               ROLL_DICE { playerId, dice, doubles }
//                                           PLAYER_MOVED { playerId, from, to, path?, teleport?, dice? }
//   BUY_PROPERTY { tileIndex, level }       BUY_PROPERTY { playerId, tileIndex, buildingLevel, price, cash? }
//   SELL_PROPERTY { tileIndex }             SELL_PROPERTY { playerId, tileIndex, value }   (only while paying a debt)
//   UPGRADE_PROPERTY { tileIndex, level }   UPGRADE_PROPERTY { playerId, tileIndex, buildingLevel, cash? }
//   BUYOUT_PROPERTY { tileIndex }           BUYOUT_PROPERTY { playerId, tileIndex, fromPlayerId, cost }
//   USE_WORLD_CHAMPIONSHIP { tileIndex }    USE_WORLD_CHAMPIONSHIP { playerId, tileIndex, multiplier }
//   USE_WORLD_TOUR { tileIndex }            USE_WORLD_TOUR { playerId, tileIndex, fee }
//   ESCAPE_ISLAND { method: roll|pay|card } ESCAPE_ISLAND { playerId, method, success, turnsLeft? }
//                                           DRAW_SECRET { playerId, card: { title, text, tone } }
//                                           PAY_TAX { playerId, amount }
//                                           MONEY { from, to, amount }   (player ids or 'bank'; drives the coin animation)
//                                           BANKRUPT { playerId }
//                                           GAME_OVER { winnerId, reason }
//
// Not in the original event list, added because the flow needs them:
//   SKIP_ACTION (client)  decline a buy/upgrade/buyout, dismiss a card, skip a selection
//   GAME_STATE  (server)  bare snapshot
//   LOG         (server)  { message, tone } line for the event log
//   ERROR       (server)  { message, fatal? }
//   LEAVE_ROOM  (client)  give up the seat deliberately (a dropped connection keeps it)

import { session } from '@boardgames/client-core';
import { ANIM, LABELS, WIN_REASONS, money } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import { MockServer } from './mockServer';

export const GAME_ID = 'co-ty-phu';

export const EVENTS = {
  JOIN_ROOM: 'JOIN_ROOM',
  START_GAME: 'START_GAME',
  ROLL_DICE: 'ROLL_DICE',
  PLAYER_MOVED: 'PLAYER_MOVED',
  BUY_PROPERTY: 'BUY_PROPERTY',
  UPGRADE_PROPERTY: 'UPGRADE_PROPERTY',
  BUYOUT_PROPERTY: 'BUYOUT_PROPERTY',
  SELL_PROPERTY: 'SELL_PROPERTY',
  SECRET_TARGET: 'SECRET_TARGET',
  DRAW_SECRET: 'DRAW_SECRET',
  PAY_TAX: 'PAY_TAX',
  MONEY: 'MONEY',
  USE_WORLD_CHAMPIONSHIP: 'USE_WORLD_CHAMPIONSHIP',
  USE_WORLD_TOUR: 'USE_WORLD_TOUR',
  ESCAPE_ISLAND: 'ESCAPE_ISLAND',
  BANKRUPT: 'BANKRUPT',
  GAME_OVER: 'GAME_OVER',
  // extensions
  GAME_STATE: 'GAME_STATE',
  SKIP_ACTION: 'SKIP_ACTION',
  LOG: 'LOG',
  ERROR: 'ERROR',
};

const store = () => useGameStore.getState();
let lastRollAt = 0;

// --- incoming events --------------------------------------------------------
const nameOf = (id) => store().players.find((p) => p.id === id)?.name ?? 'Ai đó';
const tileOf = (p) => store().tiles[p.tileIndex ?? p.tileId ?? p.index];
const syncCash = (p) => {
  if (p.playerId && p.cash != null) store().patchPlayer(p.playerId, { cash: p.cash });
};

const handlers = {
  [EVENTS.MONEY]: (p) => store().addFlight({ from: p.from, to: p.to, amount: p.amount }),

  [EVENTS.START_GAME]: () => store().pushLog('Trò chơi bắt đầu — xuất phát từ Cảng Hải Phòng!', 'good'),

  [EVENTS.ROLL_DICE]: (p) => {
    if (!p.dice) return;
    lastRollAt = Date.now();
    store().showRoll(p.dice);
    if (p.doublesCount != null) store().applySnapshot({ doublesCount: p.doublesCount });
    const text = `${nameOf(p.playerId)} đổ được ${p.dice[0]} + ${p.dice[1]}${p.dice[0] === p.dice[1] ? ' — đôi!' : ''}`;
    // Hold the result back until the dice have landed.
    setTimeout(() => store().pushLog(text), Math.round(ANIM.diceMs * 0.85));
  },

  [EVENTS.PLAYER_MOVED]: (p) => {
    const move = { playerId: p.playerId, from: p.from, to: p.to ?? p.position, path: p.path, teleport: p.teleport };
    // Servers that fold the roll into the move event still get a dice tumble first.
    if (p.dice && Date.now() - lastRollAt > 1500) {
      lastRollAt = Date.now();
      store().showRoll(p.dice);
      setTimeout(() => store().animateMove(move), ANIM.diceMs);
    } else {
      store().animateMove(move);
    }
  },

  [EVENTS.BUY_PROPERTY]: (p) => {
    const t = tileOf(p);
    if (!t) return;
    store().patchTile(t.index, { ownerId: p.playerId, buildingLevel: p.buildingLevel ?? 0 });
    syncCash(p);
    store().pushLog(`${nameOf(p.playerId)} mua ${t.name} với giá ${money(p.price ?? t.price)}.`, 'good');
  },

  [EVENTS.UPGRADE_PROPERTY]: (p) => {
    const t = tileOf(p);
    if (!t) return;
    const level = p.buildingLevel ?? p.level ?? t.buildingLevel + 1;
    store().patchTile(t.index, { buildingLevel: level });
    syncCash(p);
    store().pushLog(`${nameOf(p.playerId)} xây dựng tại ${t.name}: ${LABELS.levels[level]}.`, 'good');
  },

  [EVENTS.SELL_PROPERTY]: (p) => {
    const t = tileOf(p);
    if (!t) return;
    store().patchTile(t.index, { ownerId: null, buildingLevel: 0, championshipMultiplier: 1 });
  },

  [EVENTS.BUYOUT_PROPERTY]: (p) => {
    const t = tileOf(p);
    if (!t) return;
    const from = p.fromPlayerId ?? t.ownerId;
    store().patchTile(t.index, { ownerId: p.playerId });
    syncCash(p);
    store().pushLog(
      `${nameOf(p.playerId)} mua lại ${t.name} từ ${nameOf(from)}${p.cost ? ` với giá ${money(p.cost)}` : ''}!`,
      'bad',
    );
  },

  [EVENTS.DRAW_SECRET]: (p) => {
    if (!p.card) return;
    if (!p.state && !store().pendingAction) {
      useGameStore.setState({ pendingAction: { type: 'secret', playerId: p.playerId, card: p.card } });
    }
    store().pushLog(`${nameOf(p.playerId)} rút thẻ ${LABELS.secret}: ${p.card.title}.`);
  },

  [EVENTS.PAY_TAX]: (p) => {
    syncCash(p);
    store().pushLog(`${nameOf(p.playerId)} nộp ${money(p.amount)} cho Ông can.`, 'bad');
  },

  [EVENTS.USE_WORLD_CHAMPIONSHIP]: (p) => {
    const t = tileOf(p);
    if (!t) return;
    store().setTiles((x) => ({
      ...x,
      championshipMultiplier: x.index === t.index ? p.multiplier ?? 2 : 1,
    }));
    store().pushLog(`${nameOf(p.playerId)} tổ chức SEA Games tại ${t.name} — phí nhân đôi.`, 'good');
  },

  [EVENTS.USE_WORLD_TOUR]: (p) => {
    const t = tileOf(p);
    store().patchPlayer(p.playerId, { worldTourActive: false });
    syncCash(p);
    store().pushLog(`${nameOf(p.playerId)} đi Siêu Metro${t ? ` tới ${t.name}` : ''}.`);
  },

  [EVENTS.ESCAPE_ISLAND]: (p) => {
    const who = nameOf(p.playerId);
    if (p.success === false) {
      if (p.turnsLeft != null) store().patchPlayer(p.playerId, { lostIslandTurns: p.turnsLeft });
      store().pushLog(`${who} không đổ được đôi và ở lại Campuchia.`);
      return;
    }
    store().patchPlayer(p.playerId, { lostIslandTurns: 0 });
    const how = { pay: 'trả tiền', card: `dùng ${LABELS.escapeCard}`, roll: 'đổ được đôi' }[p.method];
    store().pushLog(`${who} ${how ?? 'thoát'} và rời Campuchia.`, 'good');
  },

  [EVENTS.BANKRUPT]: (p) => {
    store().patchPlayer(p.playerId, { bankrupt: true, cash: 0 });
    store().setTiles((t) =>
      t.ownerId === p.playerId ? { ...t, ownerId: null, buildingLevel: 0, championshipMultiplier: 1 } : t,
    );
    store().pushLog(`${nameOf(p.playerId)} đã phá sản và rời cuộc chơi.`, 'bad');
  },

  [EVENTS.GAME_OVER]: (p) => {
    const winnerId = p.winnerId ?? p.winner?.id ?? p.winner;
    store().setWinner({ winnerId, reason: p.reason });
    store().pushLog(`${nameOf(winnerId)} chiến thắng — ${WIN_REASONS[p.reason] ?? p.reason ?? 'kết thúc'}.`, 'good');
  },

  [EVENTS.LOG]: (p) => p.message && store().pushLog(p.message, p.tone),
  [EVENTS.ERROR]: (p) => store().pushLog(p.message ?? String(p), 'bad'),
};

/** Everything the server (or the practice engine) says ends up here. */
function onEvent(event, p) {
  // Snapshot first, so handlers see up-to-date names and tiles.
  if (event === EVENTS.GAME_STATE) store().applySnapshot(p.state ?? p);
  else if (p.state) store().applySnapshot(p.state);
  handlers[event]?.(p);
}

/** Route session traffic to this game. Returns the function that undoes it. */
export const bindSession = () => session.bindGame({ onEvent, onReset: () => store().resetGame() });

// --- outgoing API -----------------------------------------------------------
const send = session.send;

export const actions = {
  connect: (info) => session.connect({ ...info, game: GAME_ID }),
  startPractice: (info) => session.startLocal({ ...info, createServer: (deliver) => new MockServer(deliver) }),
  leave: session.leave,
  startGame: () => send(EVENTS.START_GAME),
  rollDice: () => send(EVENTS.ROLL_DICE),
  buy: (tileIndex, level = 0) => send(EVENTS.BUY_PROPERTY, { tileIndex, level }),
  secretTarget: (tileIndex) => send(EVENTS.SECRET_TARGET, { tileIndex }),
  sell: (tileIndex) => send(EVENTS.SELL_PROPERTY, { tileIndex }),
  upgrade: (tileIndex, level) => send(EVENTS.UPGRADE_PROPERTY, { tileIndex, level }),
  buyout: (tileIndex) => send(EVENTS.BUYOUT_PROPERTY, { tileIndex }),
  hostChampionship: (tileIndex) => send(EVENTS.USE_WORLD_CHAMPIONSHIP, { tileIndex }),
  worldTour: (tileIndex) => send(EVENTS.USE_WORLD_TOUR, { tileIndex }),
  escapeIsland: (method) => send(EVENTS.ESCAPE_ISLAND, { method }),
  skip: () => send(EVENTS.SKIP_ACTION),
};
