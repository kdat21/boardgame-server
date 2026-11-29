// Ledges, grabs and throws.
//
// Ledges: a fighter falling past a corner of the main stage catches it (one fighter per
// ledge). Hanging refreshes the jumps and the ultimate and is briefly untouchable. From the
// ledge: toward the stage climbs, attack climbs with a kick, jump jumps, shield rolls in,
// away or down lets go. After about 4 seconds the fighter lets go by itself.
//
// Grabs: shield + attack on the ground grabs whoever stands in front — it goes through shields
// and counter stances. While holding: attack knees the victim, a direction throws it (toward
// the way you face: forward; away: back; up; down). The victim mashes buttons to slip out
// sooner; the more damage they have, the longer the hold lasts.

import { BTN, GRAB, LEDGE, MOVES, STAGES, STYLES, THROWS } from './data.js';
import { hit, hurtbox, isActive, overlaps, setState } from './sim.js';

const style = (f) => STYLES[f.style];

// --- ledges ---------------------------------------------------------------------------------------
/** The two ledges of a stage: { side: -1 left / 1 right, x, y }. */
export function ledgesOf(world) {
  const g = STAGES[world.stage].ground;
  return [
    { side: -1, x: g.x1, y: g.top },
    { side: 1, x: g.x2, y: g.top },
  ];
}

/** Called after physics for airborne fighters: catch a ledge if one is in reach. */
export function tryLedge(world, f) {
  if (f.ledgeCd > 0) f.ledgeCd--;
  if (f.grounded || f.ledgeCd > 0 || f.vy > 0.5) return;
  if (!['air', 'helpless'].includes(f.state)) return;
  const s = style(f);
  const half = s.w / 2;
  for (const l of ledgesOf(world)) {
    const hangX = l.x + l.side * (half + 0.02);
    const dx = (f.x - hangX) * l.side; // how far outside the ledge (positive) or over the stage
    if (dx < -0.35 || dx > 0.9) continue;
    if (f.y < l.y - s.h - 0.7 || f.y > l.y - 0.25) continue;
    if (world.fighters.some((o) => o !== f && o.state === 'ledge' && o.ledgeSide === l.side)) continue; // taken
    f.state = 'ledge';
    f.stateT = 0;
    f.ledgeSide = l.side;
    f.facing = -l.side; // face the stage
    f.x = hangX;
    f.y = l.y - s.h + 0.1;
    f.vx = 0;
    f.vy = 0;
    f.grounded = false;
    f.fastFall = false;
    f.jumps = 1;
    f.ultUsed = false;
    f.move = null;
    f.invuln = Math.max(f.invuln, LEDGE.invuln);
    world.events.push({ type: 'ledge', id: f.id, x: l.x, y: l.y });
    return;
  }
}

function standOnStage(f, world) {
  const l = ledgesOf(world).find((x) => x.side === f.ledgeSide);
  f.x = l.x - l.side * 0.6;
  f.y = l.y;
  f.vx = 0;
  f.vy = 0;
  f.grounded = true;
  f.onPlatform = false;
  f.jumps = 0;
  f.ledgeSide = null;
}

function letGo(f) {
  f.ledgeSide = null;
  f.ledgeCd = LEDGE.regrab;
  setState(f, 'air');
}

/** Control while hanging or climbing. Returns true when handled. */
export function runLedge(world, f, pressed, dir) {
  const s = style(f);
  if (f.state === 'climb') {
    const l = ledgesOf(world).find((x) => x.side === f.ledgeSide);
    const k = Math.min(1, f.stateT / LEDGE.climb);
    f.y = l.y - s.h + 0.1 + (s.h - 0.1) * k;
    f.invuln = Math.max(f.invuln, 2);
    if (f.stateT >= LEDGE.climb) {
      standOnStage(f, world);
      setState(f, 'idle');
    }
    return true;
  }
  // Hanging.
  const toward = f.facing;
  if (pressed & (BTN.JUMP | BTN.UP)) {
    f.ledgeSide = null;
    f.ledgeCd = LEDGE.regrab;
    f.vy = s.jump * 1.05;
    f.vx = toward * 2;
    setState(f, 'air');
    world.events.push({ type: 'jump', id: f.id });
    return true;
  }
  if (pressed & BTN.ATTACK) {
    standOnStage(f, world);
    f.invuln = Math.max(f.invuln, 8);
    f.move = { id: 'getup', t: 0, hit: [] };
    setState(f, 'attack');
    return true;
  }
  if (pressed & BTN.SHIELD) {
    standOnStage(f, world);
    f.rollDir = toward;
    f.invuln = Math.max(f.invuln, 14);
    setState(f, 'roll');
    return true;
  }
  const side = pressed & (BTN.LEFT | BTN.RIGHT);
  if (side && dir === toward) {
    setState(f, 'climb');
    return true;
  }
  if ((side && dir === -toward) || pressed & BTN.DOWN || f.stateT >= LEDGE.hangMax) {
    f.vy = -2;
    letGo(f);
    return true;
  }
  return true;
}

// --- grabs ------------------------------------------------------------------------------------------
const GRABBABLE = new Set(['idle', 'run', 'shield', 'attack', 'dizzy', 'stun']);

/** During the grab's active frames: catch the first fighter standing in front. */
export function checkGrab(world, f) {
  const m = MOVES.grab;
  const cx = f.x + f.facing * m.box.x;
  const box = { x1: cx - m.box.w / 2, x2: cx + m.box.w / 2, y1: f.y + m.box.y - m.box.h / 2, y2: f.y + m.box.y + m.box.h / 2 };
  const o = world.fighters.find(
    (x) => x !== f && isActive(x) && x.grounded && x.invuln === 0 && !x.armor && GRABBABLE.has(x.state) && overlaps(box, hurtbox(x)),
  );
  if (!o) return;
  f.move = null;
  f.grab = { id: o.id, t: 0, escape: Math.min(GRAB.maxHold, GRAB.hold + o.damage * GRAB.perDamage), pummelCd: 0 };
  setState(f, 'hold');
  f.vx = 0;
  o.move = null;
  o.ult = null;
  o.stunT = 0;
  o.heldBy = f.id;
  setState(o, 'held');
  o.vx = 0;
  o.vy = 0;
  o.facing = -f.facing;
  world.events.push({ type: 'grab', id: o.id, by: f.id, x: o.x, y: o.y + 1 });
}

/** Separate a holder and its victim (escape, a third party's hit, a KO). */
export function releaseGrab(world, f) {
  const holder = f.grab ? f : world.fighters.find((x) => x.grab?.id === f.id);
  if (!holder?.grab) return;
  const victim = world.fighters.find((x) => x.id === holder.grab.id);
  holder.grab = null;
  if (holder.state === 'hold') setState(holder, 'idle');
  if (victim) {
    victim.heldBy = null;
    if (victim.state === 'held') {
      setState(victim, victim.grounded ? 'idle' : 'air');
      victim.vx = 5 * (victim.x > holder.x ? 1 : -1); // pushed away from the holder
      victim.vy = 5;
      victim.grounded = false;
      victim.invuln = Math.max(victim.invuln, 10);
    }
  }
}

/** Control while holding someone: knee them, throw them, or lose them. */
export function runHold(world, f, pressed) {
  const g = f.grab;
  const o = g && world.fighters.find((x) => x.id === g.id);
  if (!o || !isActive(o) || o.state !== 'held') {
    f.grab = null;
    setState(f, 'idle');
    return;
  }
  g.t++;
  if (g.pummelCd > 0) g.pummelCd--;
  f.vx = 0;
  o.x = f.x + f.facing * 0.75;
  o.y = f.y;
  if (--g.escape <= 0) {
    world.events.push({ type: 'escape', id: o.id, by: f.id, x: o.x, y: o.y + 1 });
    return releaseGrab(world, f);
  }
  const fwd = f.facing > 0 ? BTN.RIGHT : BTN.LEFT;
  const back = f.facing > 0 ? BTN.LEFT : BTN.RIGHT;
  const kind = pressed & BTN.UP ? 'up' : pressed & BTN.DOWN ? 'down' : pressed & fwd ? 'forward' : pressed & back ? 'back' : null;
  if (kind) return doThrow(world, f, o, kind);
  if (pressed & BTN.ATTACK && g.pummelCd === 0) {
    g.pummelCd = GRAB.pummelEvery;
    o.damage = Math.min(999, o.damage + GRAB.pummel);
    o.lastHitBy = f.id;
    o.lastHitTick = world.tick;
    world.events.push({ type: 'pummel', id: o.id, by: f.id, x: o.x, y: o.y + 1, dmg: GRAB.pummel });
  }
}

function doThrow(world, f, o, kind) {
  const t = THROWS[kind];
  const power = style(f).power;
  f.grab = null;
  o.heldBy = null;
  o.state = 'air';
  o.grounded = false;
  if (kind === 'back') {
    f.facing = -f.facing;
    o.x = f.x + f.facing * 0.6;
  }
  f.move = { id: 'throw', t: 0, hit: [], kind };
  setState(f, 'attack');
  world.events.push({ type: 'throw', id: o.id, by: f.id, kind, x: o.x, y: o.y + 1 });
  hit(world, f.id, o, { dmg: t.dmg * power, angle: t.angle, base: t.base * power, grow: t.grow, dir: f.facing }, o.x, o.y + 1);
}

/** The victim: mash any button to slip out sooner. */
export function runHeld(world, f, pressed) {
  const holder = world.fighters.find((x) => x.grab?.id === f.id);
  if (!holder) {
    f.heldBy = null;
    setState(f, f.grounded ? 'idle' : 'air');
    return;
  }
  if (pressed) holder.grab.escape -= GRAB.mash;
}

