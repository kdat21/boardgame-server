// The real-time side of the client (wire contract in ../engine/engine.js).
//
// Every client frame (60 Hz) the keyboard mask is sent as INPUT { seq, m } and also
// applied straight away to a local copy of the world, so your own fighter reacts
// instantly ("prediction"). Each snapshot from the server replaces that copy, and the
// inputs the server has not acknowledged yet are replayed on top of it.
// Other fighters are drawn slightly in the past, interpolated between two snapshots,
// so they move smoothly even though snapshots arrive only 30 times a second.

import { session, useSession } from '@boardgames/client-core';
import { STYLES, TICK_RATE, step } from '@games/vo-dai-engine';
import { useVoDai } from './store.js';
import { MockServer } from './mockServer.js';
import { attachKeyboard, readMask } from './input.js';
import { sfx } from './sound.js';

export const GAME_ID = 'vo-dai';
const TICK_MS = 1000 / TICK_RATE;
const store = () => useVoDai.getState();
const myId = () => useSession.getState().myId;

/** Fast-changing state read by the 3D scene every frame. Not reactive on purpose. */
export const live = {
  snaps: [], // [{ tick, at, world, inputs }] newest last
  pred: null, // predicted world (accurate for my fighter)
  pending: [], // my inputs the server has not consumed yet: [{ seq, m }]
  seq: 0,
  fx: [], // effects to draw: { id, type, x, y, at, ... }
  focus: null, // { id, until } the camera punches in on an ultimate
  delayTicks: 4, // how far in the past other fighters are drawn (online)
};
let fxId = 0;

function resetLive() {
  live.snaps = [];
  live.pred = null;
  live.pending = [];
  live.fx = [];
}

// --- input loop --------------------------------------------------------------------------------
let loopTimer = null;
let loopStart = 0;
let framesSent = 0;
let detachKeys = null;

function startInputLoop() {
  if (loopTimer) return;
  detachKeys = attachKeyboard();
  loopStart = performance.now();
  framesSent = 0;
  const loop = () => {
    const due = Math.floor((performance.now() - loopStart) / TICK_MS) - framesSent;
    for (let i = 0; i < Math.min(due, 5); i++) sendFrame();
    framesSent += Math.max(due, 0);
    loopTimer = setTimeout(loop, TICK_MS / 2);
  };
  loopTimer = setTimeout(loop, TICK_MS);
}

function stopInputLoop() {
  clearTimeout(loopTimer);
  loopTimer = null;
  detachKeys?.();
  detachKeys = null;
}

function sendFrame() {
  const s = store().s;
  if (!s || (s.phase !== 'playing' && s.phase !== 'countdown')) return;
  const m = readMask();
  const seq = ++live.seq;
  session.send('INPUT', { seq, m });
  live.pending.push({ seq, m });
  if (live.pending.length > 120) live.pending.splice(0, live.pending.length - 120);
  if (s.phase === 'playing' && live.pred && !live.pred.over) {
    const latest = live.snaps.at(-1);
    step(live.pred, { ...(latest?.inputs ?? {}), [myId()]: m });
  }
}

// --- snapshots ----------------------------------------------------------------------------------
function onSnap(p) {
  const now = performance.now();
  if (live.snaps.length && p.tick < live.snaps.at(-1).tick) return; // out of order
  live.snaps.push({ tick: p.tick, at: now, world: p.world, inputs: p.inputs ?? {} });
  if (live.snaps.length > 40) live.snaps.splice(0, live.snaps.length - 40);

  // Reconcile: start from the server's world and replay what it has not seen yet.
  const me = myId();
  const ack = p.acks?.[me] ?? 0;
  live.pending = live.pending.filter((x) => x.seq > ack);
  const pred = structuredClone(p.world);
  if (store().s?.phase === 'playing' && !pred.over) {
    for (const { m } of live.pending) step(pred, { ...p.inputs, [me]: m });
  }
  pred.events = [];
  live.pred = pred;
}

/**
 * What to draw now: { tick, fighters: Map(id → fighter), projectiles, world }.
 * Other fighters are interpolated `delayTicks` behind the newest snapshot; mine comes
 * from the prediction.
 */
export function sample(now = performance.now()) {
  const snaps = live.snaps;
  if (!snaps.length) return null;
  const newest = snaps.at(-1);
  const estTick = newest.tick + (now - newest.at) / TICK_MS;
  const renderTick = estTick - live.delayTicks;
  let a = snaps[0];
  let b = newest;
  for (let i = snaps.length - 1; i > 0; i--) {
    if (snaps[i - 1].tick <= renderTick) {
      a = snaps[i - 1];
      b = snaps[i];
      break;
    }
  }
  const span = b.tick - a.tick;
  const k = span > 0 ? Math.min(1, Math.max(0, (renderTick - a.tick) / span)) : 1;
  const fighters = new Map();
  for (const fb of b.world.fighters) {
    const fa = a.world.fighters.find((f) => f.id === fb.id) ?? fb;
    // Don't slide across the screen when someone respawns: snap instead.
    const jump = Math.abs(fa.x - fb.x) + Math.abs(fa.y - fb.y) > 6;
    fighters.set(fb.id, { ...fb, x: jump ? fb.x : fa.x + (fb.x - fa.x) * k, y: jump ? fb.y : fa.y + (fb.y - fa.y) * k });
  }
  const me = myId();
  const mine = live.pred?.fighters.find((f) => f.id === me);
  if (mine) fighters.set(me, mine);
  const projectiles = b.world.projectiles.map((pb) => {
    const pa = a.world.projectiles.find((x) => x.id === pb.id);
    return pa ? { ...pb, x: pa.x + (pb.x - pa.x) * k } : pb;
  });
  return { tick: renderTick, fighters, projectiles, items: b.world.items ?? [], hazards: b.world.hazards ?? [], world: newest.world };
}

// --- effects ----------------------------------------------------------------------------------------
function onFx({ events = [] }) {
  const now = performance.now();
  const s = store().s;
  const name = (id) => s?.players.find((p) => p.id === id)?.name ?? '—';
  const me = myId();
  for (const e of events) {
    switch (e.type) {
      case 'hit':
        live.fx.push({ id: ++fxId, type: 'hit', x: e.x, y: e.y, power: e.kb, at: now });
        sfx.hit(e.kb);
        break;
      case 'block':
        live.fx.push({ id: ++fxId, type: 'block', x: e.x, y: e.y, at: now });
        sfx.block();
        break;
      case 'ko': {
        live.fx.push({ id: ++fxId, type: 'ko', x: e.x, y: e.y, at: now });
        sfx.ko();
        store().flash(e.id === me ? 'BẠN BỊ HẠ!' : 'KO!');
        store().pushLog(e.by ? `${name(e.by)} hất văng ${name(e.id)}!` : `${name(e.id)} tự rơi khỏi võ đài.`, e.by === me ? 'good' : e.id === me ? 'bad' : 'info');
        break;
      }
      case 'shieldbreak':
        live.fx.push({ id: ++fxId, type: 'shieldbreak', x: e.x, y: e.y, at: now });
        sfx.shieldBreak();
        break;
      case 'jump':
        if (e.id === me) sfx.jump();
        break;
      case 'ult': {
        const p = s?.players.find((x) => x.id === e.id);
        const st = STYLES[p?.style];
        live.fx.push({ id: ++fxId, type: 'ultburst', x: e.x, y: e.y + 0.8, at: now, color: p?.color, super: e.super });
        // The full show (camera punch-in, flash, big name) for your own ultimates and anyone's
        // super; with up to six fighters, everyone else's get a smaller call-out.
        const big = e.id === me || e.super;
        if (big) live.focus = { id: e.id, until: now + 650 };
        store().ultimate({ name: st?.ultName ?? 'Tuyệt chiêu', color: p?.color ?? '#f5c842', super: e.super, small: !big });
        sfx.ult(e.kind, e.super);
        if (e.super) store().pushLog(`${name(e.id)} tung SIÊU ${st?.ultName ?? 'tuyệt chiêu'}!`, e.id === me ? 'good' : 'info');
        break;
      }
      case 'shockwave':
        live.fx.push({ id: ++fxId, type: 'shockwave', x: e.x, y: e.y, at: now, size: e.size });
        sfx.shockwave();
        break;
      case 'bolt':
        live.fx.push({ id: ++fxId, type: 'boltflash', x: e.x, y: e.y + 2, at: now });
        sfx.bolt();
        break;
      case 'stun':
        live.fx.push({ id: ++fxId, type: 'hit', x: e.x, y: e.y, power: 4, at: now });
        sfx.stun();
        break;
      case 'counter':
        live.fx.push({ id: ++fxId, type: 'counter', x: e.x, y: e.y, at: now });
        sfx.counter();
        if (e.id === me) store().flash(e.reflect ? 'DỘI LẠI!' : 'PHẢN ĐÒN!');
        break;
      case 'mark':
        live.fx.push({ id: ++fxId, type: 'block', x: e.x, y: e.y, at: now });
        break;
      case 'cut':
        live.fx.push({ id: ++fxId, type: 'cut', x: e.x, y: e.y, at: now, super: e.super });
        sfx.cut();
        break;
      case 'burst':
        live.fx.push({ id: ++fxId, type: 'burst', x: e.x, y: e.y, at: now, color: e.color, super: e.super });
        sfx.burst();
        break;
      case 'firecracker':
        live.fx.push({ id: ++fxId, type: 'firecracker', x: e.x, y: e.y + 0.4, at: now });
        sfx.firecracker();
        break;
      case 'fizzle':
        live.fx.push({ id: ++fxId, type: 'block', x: e.x, y: e.y + 0.3, at: now });
        break;
      case 'ledge':
        live.fx.push({ id: ++fxId, type: 'ledge', x: e.x, y: e.y, at: now });
        if (e.id === me) sfx.ledge();
        break;
      case 'grab':
        live.fx.push({ id: ++fxId, type: 'block', x: e.x, y: e.y, at: now });
        sfx.grab();
        break;
      case 'pummel':
        live.fx.push({ id: ++fxId, type: 'hit', x: e.x, y: e.y, power: 2, at: now });
        sfx.hit(2);
        break;
      case 'throw':
        sfx.throw();
        if (e.by === me) store().flash(e.kind === 'back' ? 'NÉM NGƯỢC!' : e.kind === 'up' ? 'TUNG LÊN!' : e.kind === 'down' ? 'QUẬT XUỐNG!' : 'NÉM!');
        break;
      case 'escape':
        if (e.id === me) store().flash('THOÁT!');
        sfx.block();
        break;
      case 'plant':
        if (e.id === me) sfx.plant();
        break;
      case 'item':
        live.fx.push({ id: ++fxId, type: 'item', x: e.x, y: e.y + 0.5, at: now });
        sfx.item();
        store().pushLog(`${name(e.id)} ${e.kind === 'heal' ? 'ăn bánh chưng, hồi 40%' : 'uống rượu sâm, đánh mạnh hơn trong 8 giây'}.`, e.id === me ? 'good' : 'info');
        break;
      case 'swing':
        sfx.swing(e.move);
        break;
      default:
    }
  }
  if (live.fx.length > 40) live.fx.splice(0, live.fx.length - 40);
}

// --- session wiring -----------------------------------------------------------------------------------
let lastPhase = null;
function onRoom(s) {
  store().setRoom(s);
  if (s.phase !== lastPhase) {
    if (s.phase === 'countdown') {
      resetLive();
      sfx.countdown();
    }
    if (s.phase === 'playing') {
      store().flash('ĐÁNH!');
      sfx.go();
    }
    if (s.phase === 'countdown' || s.phase === 'playing') startInputLoop();
    else stopInputLoop();
    lastPhase = s.phase;
  }
}

function onEvent(event, p) {
  switch (event) {
    case 'JOIN_ROOM':
      live.delayTicks = useSession.getState().mode === 'practice' ? 1 : 4;
      if (p.state) onRoom(p.state);
      break;
    case 'START_GAME':
    case 'GAME_STATE':
      onRoom(p.state ?? p);
      break;
    case 'SNAP':
      onSnap(p);
      break;
    case 'FX':
      onFx(p);
      break;
    case 'GAME_OVER':
      sfx.win();
      break;
    case 'LOG':
      if (p.message) store().pushLog(p.message, p.tone);
      break;
    case 'ERROR':
      store().pushLog(p.message ?? 'Có lỗi xảy ra.', 'bad');
      break;
    default:
  }
}

function reset() {
  stopInputLoop();
  resetLive();
  lastPhase = null;
  store().reset();
}

export const bindSession = () => session.bindGame({ onEvent, onReset: reset });

export const actions = {
  connect: (info) => session.connect({ ...info, game: GAME_ID }),
  startPractice: (info) => session.startLocal({ ...info, createServer: (deliver) => new MockServer(deliver) }),
  leave: session.leave,
  startGame: () => session.send('START_GAME'),
  configure: (settings) => session.send('CONFIGURE', settings),
  setStyle: (style) => session.send('SET_STYLE', { style }),
  addBot: () => session.send('ADD_BOT'),
  removeBot: (id) => session.send('REMOVE_BOT', { id }),
};

export { STYLES };
