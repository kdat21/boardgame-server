// The fight itself, as pure functions over a plain JSON "world":
//   createWorld(config) → world
//   step(world, inputs)  advances one tick (1/60 s) in place; inputs = { [fighterId]: buttonMask }
// The world holds everything the simulation needs, so it can be cloned, sent in a
// snapshot and replayed: the server steps it, practice mode steps it in the browser,
// and clients re-step their own fighter from the last snapshot to hide latency.
// Each step leaves what happened in `world.events` (hits, KOs…) for effects and sounds.

import {
  BTN,
  DIZZY_TICKS,
  DT,
  ITEMS,
  ITEM_EVERY,
  ITEM_LIFE,
  KO_CREDIT_TICKS,
  MAX_ITEMS,
  MAX_ORBS,
  MOVES,
  RAGE_DEAL,
  RAGE_MAX,
  RAGE_PASSIVE,
  RAGE_TAKE,
  RESPAWN_INVULN,
  RESPAWN_TICKS,
  ROLL_SPEED,
  ROLL_TICKS,
  SHIELD_MAX,
  SHIELD_REGEN,
  STAGES,
  STOCK_CAP_MINUTES,
  STUN_IMMUNE,
  STYLES,
  TICK_RATE,
  ULT_COOLDOWN,
} from './data.js';
import { plantMine, runUltimate, startUltimate, updateHazards } from './ultimates.js';
import { checkGrab, releaseGrab, runHeld, runHold, runLedge, tryLedge } from './grapple.js';

const JAB_WINDOW = 14; // ticks after a jab in which pressing attack continues the combo
const KB_SCALE = 0.15; // how fast knockback grows with damage

/**
 * @param config { stage, mode: 'stock'|'timed', stocks, minutes, fighters: [{ id, style }], items, seed }
 */
export function createWorld({ stage, mode, stocks = 3, minutes = 3, fighters, items = false, seed = 1 }) {
  const st = STAGES[stage];
  return {
    tick: 0,
    rng: seed >>> 0 || 1, // the world's own random numbers (item drops), so replays match
    itemsOn: Boolean(items),
    items: [], // { id, kind, x, y, life }
    hazards: [], // ultimates' delayed attacks (lightning bolts), see ./ultimates.js
    stage,
    mode,
    limit: (mode === 'timed' ? minutes : STOCK_CAP_MINUTES) * 60 * TICK_RATE,
    nextId: 1,
    over: false,
    fighters: fighters.map((f, i) => {
      const x = st.spawns[i % st.spawns.length];
      return {
        id: f.id,
        style: STYLES[f.style] ? f.style : 'brawler',
        x,
        y: st.ground.top,
        vx: 0,
        vy: 0,
        facing: x > 0 ? -1 : 1,
        grounded: true,
        jumps: 0, // jumps used since leaving the ground
        fastFall: false,
        dropT: 0, // falling through a thin platform
        state: 'idle', // idle run air attack hitstun shield roll dizzy helpless ko out
        stateT: 0,
        move: null, // { id, t, hit: [ids] }
        lastJab: -99,
        ultUsed: false, // the ultimate was used since last touching the ground
        ult: null, // the ultimate in progress, see ./ultimates.js
        ultCd: 0, // ticks before it can be used again from the ground
        rage: 0, // Nộ meter, 0 … RAGE_MAX
        stunT: 0,
        stunImmune: 0,
        armor: false, // hits deal damage but cannot launch
        damage: 0,
        stocks: mode === 'stock' ? stocks : null,
        kos: 0,
        falls: 0,
        shield: SHIELD_MAX,
        hitstun: 0,
        invuln: 0,
        lastHitBy: null,
        lastHitTick: -1e9,
        respawnT: 0,
        prev: 0,
        input: 0,
        outAt: null, // tick when eliminated (stock mode)
        ledgeSide: null, // -1 / 1 while hanging on the left / right ledge
        ledgeCd: 0, // ticks before a ledge can be caught again
        grab: null, // { id, t, escape, pummelCd } while holding someone
        heldBy: null, // id of whoever is holding this fighter
        powerT: 0, // ticks of extra power left (Rượu sâm)
      };
    }),
    projectiles: [],
    events: [],
  };
}

const style = (f) => STYLES[f.style];
const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const approach = (v, target, amount) => (v < target ? Math.min(target, v + amount) : Math.max(target, v - amount));
export const isActive = (f) => f.state !== 'ko' && f.state !== 'out';
const moveFrame = (f) => {
  const m = MOVES[f.move.id];
  const t = f.move.t;
  return t < m.s ? 'startup' : t < m.s + m.a ? 'active' : 'recovery';
};

/** Advance the world one tick. `inputs` maps fighter id → button mask (missing = nothing held). */
export function step(world, inputs = {}) {
  if (world.over) return world;
  world.events = [];
  world.tick++;
  const st = STAGES[world.stage];

  for (const f of world.fighters) {
    f.prev = f.input;
    f.input = inputs[f.id] ?? 0;
    if (f.state === 'out') continue;
    if (f.state === 'ko') {
      if (--f.respawnT <= 0) respawn(world, f, st);
      continue;
    }
    control(world, f);
    // Hanging, climbing and being held: the position is set by the ledge or the holder.
    if (!['ledge', 'climb', 'held'].includes(f.state)) {
      physics(f, st);
      tryLedge(world, f);
    }
    if (outOfBounds(f, st)) knockOut(world, f);
  }

  for (const f of world.fighters) if (f.state === 'attack' && moveFrame(f) === 'active' && !MOVES[f.move.id].grab) resolveHits(world, f);
  moveProjectiles(world, st);
  updateHazards(world);
  if (world.itemsOn) updateItems(world, st);
  checkEnd(world);
  return world;
}

// --- control ------------------------------------------------------------------------------
function control(world, f) {
  const s = style(f);
  const held = f.input;
  const pressed = held & ~f.prev;
  const dir = (held & BTN.RIGHT ? 1 : 0) - (held & BTN.LEFT ? 1 : 0);
  const jumpPressed = pressed & (BTN.JUMP | BTN.UP);
  f.stateT++;
  if (f.invuln > 0) f.invuln--;
  if (f.powerT > 0) f.powerT--;
  if (f.ultCd > 0) f.ultCd--;
  if (f.stunImmune > 0) f.stunImmune--;
  f.rage = Math.min(RAGE_MAX, f.rage + RAGE_PASSIVE);
  if (f.state !== 'shield' && f.shield < SHIELD_MAX) f.shield = Math.min(SHIELD_MAX, f.shield + SHIELD_REGEN);

  switch (f.state) {
    case 'ledge':
    case 'climb':
      runLedge(world, f, pressed, dir);
      return;
    case 'hold':
      runHold(world, f, pressed);
      return;
    case 'held':
      runHeld(world, f, pressed);
      return;
    case 'ult':
      runUltimate(world, f, dir);
      return;
    case 'stun':
      f.vx *= 0.85;
      if (--f.stunT <= 0) {
        f.stunImmune = STUN_IMMUNE;
        setState(f, f.grounded ? 'idle' : 'air');
      }
      return;
    case 'hitstun':
      f.vx *= 0.97;
      if (--f.hitstun <= 0) setState(f, f.grounded ? 'idle' : 'air');
      return;
    case 'dizzy':
      f.vx = approach(f.vx, 0, s.accel * DT);
      if (f.stateT >= DIZZY_TICKS) {
        f.shield = SHIELD_MAX * 0.4;
        setState(f, f.grounded ? 'idle' : 'air');
      }
      return;
    case 'roll':
      f.vx = f.rollDir * ROLL_SPEED * (1 - f.stateT / (ROLL_TICKS + 4));
      if (f.stateT >= ROLL_TICKS) setState(f, 'idle');
      return;
    case 'shield':
      f.vx = approach(f.vx, 0, s.accel * DT);
      f.shield -= 0.12; // holding a shield slowly wears it down
      if (!(held & BTN.SHIELD) || !f.grounded) return setState(f, f.grounded ? 'idle' : 'air');
      if (pressed & BTN.ATTACK) return startMove(world, f, 'grab', 0); // shield + attack: grab
      if (pressed & (BTN.LEFT | BTN.RIGHT)) {
        f.rollDir = pressed & BTN.LEFT ? -1 : 1;
        f.invuln = Math.max(f.invuln, ROLL_TICKS - 4);
        setState(f, 'roll');
      }
      if (f.shield <= 0) breakShield(world, f);
      return;
    case 'attack':
      runMove(world, f, dir);
      return;
    case 'helpless':
      f.vx = approach(f.vx, dir * s.air * 0.7, s.airAccel * DT);
      return;
    default:
  }

  // Free to act: idle, run, air.
  if (f.grounded) {
    f.vx = approach(f.vx, dir * s.walk, s.accel * DT);
    if (dir) f.facing = dir;
    setState(f, dir ? 'run' : 'idle');
  } else {
    f.vx = approach(f.vx, dir * s.air, s.airAccel * DT);
    if ((pressed & BTN.DOWN) && f.vy < 6) f.fastFall = true;
  }

  if (pressed & BTN.ATTACK && held & BTN.SHIELD && f.grounded) return startMove(world, f, 'grab', 0);
  if (held & BTN.SHIELD && f.grounded && f.shield > 0) {
    setState(f, 'shield');
    return;
  }

  if (pressed & BTN.SPECIAL) {
    if (held & BTN.UP) {
      // W + K: the ultimate. Once per jump, after a cooldown — except off the stage,
      // where it is the way back and always works.
      const g = STAGES[world.stage].ground;
      const offStage = f.x < g.x1 || f.x > g.x2 || f.y < g.top - 0.5;
      if (!f.ultUsed && (f.ultCd === 0 || offStage)) {
        f.ultUsed = true;
        f.ultCd = ULT_COOLDOWN;
        if (dir) f.facing = dir;
        const isSuper = f.rage >= RAGE_MAX;
        if (isSuper) f.rage = 0;
        return startUltimate(world, f, isSuper);
      }
    } else return startMove(world, f, s.special, dir);
  }
  if (pressed & BTN.ATTACK) return startMove(world, f, pickAttack(world, f, held, dir), dir);

  if (jumpPressed) {
    if (f.grounded) {
      f.vy = s.jump;
      f.grounded = false;
      f.jumps = 1;
      f.fastFall = false;
      setState(f, 'air');
      world.events.push({ type: 'jump', id: f.id });
    } else if (f.jumps < s.jumps) {
      f.vy = s.airJump;
      f.jumps++;
      f.fastFall = false;
      if (dir) f.vx = dir * s.air;
      world.events.push({ type: 'jump', id: f.id, air: true });
    }
  }
  // Down on a thin platform drops through it.
  if (f.grounded && f.onPlatform && (pressed & BTN.DOWN)) {
    f.grounded = false;
    f.dropT = 12;
    setState(f, 'air');
  }
  if (!f.grounded && f.state !== 'air') setState(f, 'air');
}

function pickAttack(world, f, held, dir) {
  if (f.grounded) {
    if (held & BTN.UP) return 'up';
    if (held & BTN.DOWN) return 'down';
    if (dir) return 'side';
    if (world.tick - f.lastJab <= JAB_WINDOW && f.lastJabId && MOVES[f.lastJabId].chain) return MOVES[f.lastJabId].chain;
    return 'jab1';
  }
  if (held & BTN.UP) return 'uair';
  if (held & BTN.DOWN) return 'dair';
  if (dir) return 'fair';
  return 'nair';
}

function startMove(world, f, id, dir) {
  const m = MOVES[id];
  if (!m) return;
  if (dir && (f.grounded || m.special || id === 'fair')) f.facing = dir;
  if (m.projectile && world.projectiles.filter((p) => p.owner === f.id).length >= MAX_ORBS) return;
  f.move = { id, t: 0, hit: [] };
  if (id.startsWith('jab')) {
    f.lastJab = world.tick;
    f.lastJabId = id;
  }
  setState(f, 'attack');
  if (f.grounded && !m.selfVx) f.vx *= 0.3;
  world.events.push({ type: 'swing', id: f.id, move: id });
}

function runMove(world, f, dir) {
  const s = style(f);
  const m = MOVES[f.move.id];
  const t = f.move.t;
  const phase = moveFrame(f);

  if (m.selfVx && phase === 'active') f.vx = f.facing * m.selfVx;
  else if (m.selfVx && phase === 'recovery') f.vx *= 0.8;
  if (m.lunge && t === m.s) f.vx = f.facing * m.lunge * 2.5;
  if (m.airVy && !f.grounded && phase === 'active') f.vy = m.airVy;
  if (m.intangible) f.invuln = phase === 'active' ? 2 : f.invuln;
  if (m.projectile && t === m.s) spawnProjectile(world, f, m.projectile);
  if (m.plant && t === m.s) plantMine(world, f);
  if (m.grab && phase === 'active') {
    checkGrab(world, f);
    if (f.state === 'hold') return;
  }

  if (f.grounded) f.vx = approach(f.vx, 0, (m.selfVx && phase === 'active' ? 0 : s.accel * 0.5) * DT);
  else f.vx = approach(f.vx, dir * s.air, s.airAccel * 0.6 * DT);

  f.move.t++;
  if (f.move.t >= m.s + m.a + m.r) {
    f.move = null;
    if (m.helpless && !f.grounded) setState(f, 'helpless');
    else setState(f, f.grounded ? 'idle' : 'air');
  }
}

function spawnProjectile(world, f, p) {
  world.projectiles.push({ id: world.nextId++, owner: f.id, x: f.x + f.facing * 0.8, y: f.y + p.y, vx: f.facing * p.vx, life: p.life, facing: f.facing });
  world.events.push({ type: 'orb', id: f.id });
}

export function setState(f, state) {
  if (f.state === state) return;
  f.state = state;
  f.stateT = 0;
}

// --- physics --------------------------------------------------------------------------------
function physics(f, st) {
  const s = style(f);
  if (f.dropT > 0) f.dropT--;
  const prevY = f.y;
  const prevTop = f.y + s.h;

  if (!f.grounded) {
    const cap = f.fastFall ? s.fastFall : s.fall;
    f.vy = Math.max(-cap, f.vy - s.gravity * DT * (f.fastFall ? 1.6 : 1));
  }
  f.x += f.vx * DT;
  f.y += f.vy * DT;

  const g = st.ground;
  const half = s.w / 2;
  const overGround = f.x + half > g.x1 && f.x - half < g.x2;
  // Land on the main block.
  if (overGround && f.vy <= 0 && prevY >= g.top - 0.001 && f.y <= g.top) {
    land(f, g.top, false);
  } else if (overGround && f.y < g.top && f.y + s.h > g.bottom) {
    // Inside the block: came from the side or from below.
    if (prevTop <= g.bottom + 0.001 && f.vy > 0) {
      f.y = g.bottom - s.h;
      f.vy = 0;
    } else if (prevY < g.top) {
      if (f.x < (g.x1 + g.x2) / 2) f.x = g.x1 - half;
      else f.x = g.x2 + half;
      if (f.state === 'hitstun') f.vx *= -0.4;
      else f.vx = 0;
    }
  }
  // Land on thin platforms when falling onto them from above.
  if (!f.grounded && f.vy <= 0 && f.dropT === 0) {
    for (const p of st.platforms) {
      if (f.x >= p.x1 && f.x <= p.x2 && prevY >= p.y - 0.001 && f.y <= p.y) {
        land(f, p.y, true);
        break;
      }
    }
  }
  // Walked off an edge.
  if (f.grounded) {
    const on = f.onPlatform ? st.platforms.find((p) => Math.abs(p.y - f.y) < 0.01 && f.x >= p.x1 && f.x <= p.x2) : f.x + half > g.x1 && f.x - half < g.x2 && Math.abs(f.y - g.top) < 0.01;
    if (!on) {
      f.grounded = false;
      f.jumps = Math.max(f.jumps, 1);
      if (['idle', 'run'].includes(f.state)) setState(f, 'air');
      if (f.state === 'shield') setState(f, 'air');
    }
  }
}

function land(f, y, platform) {
  const wasAir = !f.grounded;
  f.y = y;
  f.vy = 0;
  f.grounded = true;
  f.onPlatform = platform;
  f.jumps = 0;
  f.fastFall = false;
  f.ultUsed = false;
  if (!wasAir) return;
  if (f.state === 'helpless' || f.state === 'air') setState(f, 'idle');
  else if (f.state === 'attack' && MOVES[f.move.id].air) {
    f.move = null;
    setState(f, 'idle');
  } else if (f.state === 'hitstun' && f.hitstun > 10) {
    f.hitstun = Math.min(f.hitstun, 10); // tumble and get up
  }
}

function outOfBounds(f, st) {
  const b = st.blast;
  return f.x < b.left || f.x > b.right || f.y < b.bottom || f.y > b.top;
}

function knockOut(world, f) {
  const by = world.tick - f.lastHitTick <= KO_CREDIT_TICKS ? f.lastHitBy : null;
  world.events.push({ type: 'ko', id: f.id, by, x: f.x, y: f.y });
  f.falls++;
  if (by) {
    const killer = world.fighters.find((o) => o.id === by);
    if (killer) killer.kos++;
  }
  releaseGrab(world, f);
  f.move = null;
  f.ult = null;
  f.armor = false;
  f.stunT = 0;
  f.ledgeSide = null;
  f.vx = 0;
  f.vy = 0;
  if (world.mode === 'stock') {
    f.stocks--;
    if (f.stocks <= 0) {
      f.state = 'out';
      f.outAt = world.tick;
      return;
    }
  }
  f.state = 'ko';
  f.respawnT = RESPAWN_TICKS;
}

function respawn(world, f, st) {
  f.x = 0;
  f.y = Math.max(st.ground.top, ...st.platforms.map((p) => p.y)) + 3;
  f.vx = 0;
  f.vy = 0;
  f.damage = 0;
  f.grounded = false;
  f.jumps = 1;
  f.ultUsed = false;
  f.ultCd = 0;
  f.grab = null;
  f.heldBy = null;
  f.ledgeSide = null;
  f.ledgeCd = 0;
  f.shield = SHIELD_MAX;
  f.hitstun = 0;
  f.invuln = RESPAWN_INVULN;
  f.lastHitBy = null;
  f.powerT = 0;
  f.state = 'air';
  f.stateT = 0;
  world.events.push({ type: 'respawn', id: f.id });
}

function breakShield(world, f) {
  f.shield = 0;
  setState(f, 'dizzy');
  f.vy = 9;
  f.grounded = false;
  world.events.push({ type: 'shieldbreak', id: f.id, x: f.x, y: f.y });
}

// --- hits ----------------------------------------------------------------------------------------
export const hurtbox = (f) => {
  const s = style(f);
  return { x1: f.x - s.w / 2, x2: f.x + s.w / 2, y1: f.y, y2: f.y + s.h };
};
export const overlaps = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

/** The active hitbox of a fighter's move, in world space. */
export function hitboxOf(f) {
  if (!f.move) return null;
  const m = MOVES[f.move.id];
  if (!m.box) return null;
  // Kiếm khách's sword: normal attacks reach further.
  const reach = m.special ? 1 : style(f).reach ?? 1;
  const cx = f.x + f.facing * m.box.x * reach;
  const cy = f.y + m.box.y;
  const w = m.box.w * reach;
  return { x1: cx - w / 2, x2: cx + w / 2, y1: cy - m.box.h / 2, y2: cy + m.box.h / 2 };
}

function resolveHits(world, f) {
  const box = hitboxOf(f);
  if (!box) return;
  const m = MOVES[f.move.id];
  const move = f.move;
  for (const o of world.fighters) {
    if (f.move !== move) return; // countered mid-swing
    if (o === f || !isActive(o) || o.invuln > 0 || f.move.hit.includes(o.id)) continue;
    if (!overlaps(box, hurtbox(o))) continue;
    f.move.hit.push(o.id);
    const dir = m.both ? sign(o.x - f.x) || f.facing : f.facing;
    const power = (m.special ? 1 : style(f).power) * (f.powerT > 0 ? ITEMS.power.mult : 1);
    hit(world, f.id, o, { dmg: m.dmg * power, angle: m.angle, base: m.base * power, grow: m.grow, dir, melee: true }, (box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2);
  }
}

/** Kiếm khách's counter stance is up: its first `a` ticks after a 2-tick start. */
export const isCountering = (o) => o.state === 'attack' && o.move?.id === 'counter' && o.move.t >= MOVES.counter.s && o.move.t < MOVES.counter.s + MOVES.counter.a;

/**
 * Land a hit on fighter `o`. `stun` (ticks) freezes the target instead of launching it,
 * unless it was stunned very recently. Super armour takes the damage without the launch.
 */
export function hit(world, byId, o, { dmg, angle, base, grow, dir, stun = 0, melee = false }, x, y) {
  const by = world.fighters.find((f) => f.id === byId);
  // A hit breaks a grab (on the holder or the held) and knocks a fighter off a ledge.
  if (o.grab || o.state === 'held') releaseGrab(world, o);
  if (o.ledgeSide !== null && o.ledgeSide !== undefined) {
    o.ledgeSide = null;
    o.ledgeCd = 36;
  }
  // Counter: a melee hit into Kiếm khách's stance is cancelled and cut back at once.
  if (melee && by && isCountering(o)) {
    o.move = { id: 'riposte', t: 0, hit: [] };
    o.facing = sign(by.x - o.x) || o.facing;
    o.invuln = Math.max(o.invuln, 12);
    world.events.push({ type: 'counter', id: o.id, by: byId, x: (o.x + by.x) / 2, y: o.y + 1 });
    hit(world, o.id, by, { dmg: 9 + dmg * 0.5, angle: 38, base: 10, grow: 1.05, dir: o.facing }, (o.x + by.x) / 2, by.y + 1);
    return;
  }
  if (o.state === 'shield') {
    o.shield -= dmg * 1.4;
    o.vx = dir * 3;
    world.events.push({ type: 'block', id: o.id, by: byId, x, y });
    if (o.shield <= 0) breakShield(world, o);
    return;
  }
  o.damage = Math.min(999, o.damage + dmg);
  o.lastHitBy = byId;
  o.lastHitTick = world.tick;
  // Nộ: both sides of a hit charge their meter, the one taking it a bit more.
  if (by) by.rage = Math.min(RAGE_MAX, by.rage + dmg * RAGE_DEAL);
  o.rage = Math.min(RAGE_MAX, o.rage + dmg * RAGE_TAKE);

  if (o.armor) {
    world.events.push({ type: 'hit', id: o.id, by: byId, x, y, dmg: Math.round(dmg), kb: 0, armor: true });
    return;
  }
  if (stun && o.stunImmune === 0 && o.state !== 'stun') {
    o.stunT = stun;
    o.move = null;
    o.ult = null;
    o.vx = 0;
    o.vy = Math.max(0, o.vy) * 0.2;
    o.state = 'stun';
    o.stateT = 0;
    world.events.push({ type: 'stun', id: o.id, by: byId, x, y, dmg: Math.round(dmg) });
    return;
  }
  const kb = (base + grow * o.damage * KB_SCALE) / style(o).weight;
  const rad = (angle * Math.PI) / 180;
  o.vx = Math.cos(rad) * kb * dir;
  o.vy = Math.sin(rad) * kb;
  if (o.vy > 0 || kb > 9) o.grounded = false;
  if (o.grounded && o.vy < 0) o.vy = -o.vy * 0.5; // spiked into the floor: bounce
  if (o.vy > 0) o.grounded = false;
  o.hitstun = Math.max(8, Math.round(kb * 1.6));
  o.move = null;
  o.ult = null;
  o.stunT = 0;
  o.fastFall = false;
  o.state = 'hitstun';
  o.stateT = 0;
  world.events.push({ type: 'hit', id: o.id, by: byId, x, y, dmg: Math.round(dmg), kb: Math.round(kb) });
}

function moveProjectiles(world, st) {
  const g = st.ground;
  world.projectiles = world.projectiles.filter((p) => {
    p.x += p.vx * DT;
    p.life--;
    if (p.life <= 0) return false;
    if (p.x > g.x1 && p.x < g.x2 && p.y < g.top && p.y > g.bottom) return false;
    const spec = MOVES.orb.projectile;
    const box = { x1: p.x - spec.r, x2: p.x + spec.r, y1: p.y - spec.r, y2: p.y + spec.r };
    for (const o of world.fighters) {
      if (o.id === p.owner || !isActive(o) || o.invuln > 0) continue;
      if (!overlaps(box, hurtbox(o))) continue;
      if (isCountering(o)) {
        // Reflected: the orb turns around and now belongs to the swordsman.
        p.owner = o.id;
        p.vx = -p.vx * 1.15;
        p.life = spec.life;
        o.move = { id: 'riposte', t: 0, hit: [] };
        world.events.push({ type: 'counter', id: o.id, x: p.x, y: p.y, reflect: true });
        return true;
      }
      hit(world, p.owner, o, { dmg: spec.dmg, angle: spec.angle, base: spec.base, grow: spec.grow, dir: sign(p.vx) }, p.x, p.y);
      return false;
    }
    return true;
  });
}

// --- items ------------------------------------------------------------------------------------------
function nextRandom(world) {
  // mulberry32, state kept in the world
  let t = (world.rng = (world.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function updateItems(world, st) {
  world.items = world.items.filter((it) => --it.life > 0);
  if (world.tick % ITEM_EVERY === 0 && world.items.length < MAX_ITEMS) {
    const surfaces = [{ x1: st.ground.x1, x2: st.ground.x2, y: st.ground.top }, ...st.platforms];
    const surf = surfaces[Math.floor(nextRandom(world) * surfaces.length)];
    const x = surf.x1 + 0.8 + nextRandom(world) * (surf.x2 - surf.x1 - 1.6);
    const kind = nextRandom(world) < 0.5 ? 'heal' : 'power';
    world.items.push({ id: world.nextId++, kind, x, y: surf.y, life: ITEM_LIFE });
    world.events.push({ type: 'itemspawn', kind, x, y: surf.y });
  }
  world.items = world.items.filter((it) => {
    const taker = world.fighters.find((f) => isActive(f) && f.state !== 'hitstun' && Math.abs(f.x - it.x) < 0.8 && it.y >= f.y - 0.3 && it.y <= f.y + style(f).h);
    if (!taker) return true;
    if (it.kind === 'heal') taker.damage = Math.max(0, taker.damage - ITEMS.heal.heal);
    else taker.powerT = ITEMS.power.ticks;
    world.events.push({ type: 'item', id: taker.id, kind: it.kind, x: it.x, y: it.y });
    return false;
  });
}

// --- the end -----------------------------------------------------------------------------------
function checkEnd(world) {
  const alive = world.fighters.filter((f) => f.state !== 'out');
  if ((world.mode === 'stock' && alive.length <= 1) || world.tick >= world.limit) {
    world.over = true;
    world.events.push({ type: 'end' });
  }
}

/**
 * Final standings, best first: [{ id, rank, kos, falls, damage, stocks, score }].
 * Stock: fighters still standing (more stocks, then less damage), then the
 * eliminated, last out ranking highest. Timed: KOs minus falls, then fewer falls, then less damage.
 */
export function standings(world) {
  const rows = world.fighters.map((f) => ({
    id: f.id,
    kos: f.kos,
    falls: f.falls,
    damage: Math.round(f.damage),
    stocks: f.stocks,
    score: f.kos - f.falls,
    outAt: f.outAt,
  }));
  const key =
    world.mode === 'stock'
      ? (r) => [r.outAt === null ? 1 : 0, r.outAt ?? 0, r.stocks ?? 0, -r.damage]
      : (r) => [r.score, -r.falls, -r.damage];
  rows.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  });
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && key(prev).join() === key(r).join() ? prev.rank : i + 1;
  });
  return rows;
}
