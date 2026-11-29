// The ultimates (W + K), one per style. Each is driven tick by tick from sim.js while
// the fighter is in the 'ult' state, and each also lifts the fighter, so it doubles as
// the way back to the stage. A super version (meter full) is bigger and stronger.
//
//   dragon     Võ sĩ     spins straight up, hitting both sides several times, then a launching uppercut
//   tornado    Lốc xoáy  a steerable whirlwind that rises slowly, pulls fighters in, then flings them
//   meteor     Lực sĩ    a big leap with super armour; if there is ground below, crashes down onto it
//                        and sends out a shockwave; over the void it just ends (safe recovery)
//   lightning  Pháp sư   a floating hop while bolts strike in a row ahead, stunning whoever they hit
//   blade      Kiếm khách a pause, then an untouchable dash-slash; everyone on the line freezes and
//                        is cut a moment later. Horizontal on the ground, diagonally up in the air
//   fireworks  Pháo thủ  rockets up (steerable) and fires a fan of firework shells that burst below
//
// Also here: the delayed attacks these leave behind ("hazards": lightning bolts, sword cuts,
// firework shells, Pháo thủ's firecrackers) and planting a firecracker (Pháo thủ's K).
// Everything here is deterministic, like the rest of the simulation.

import { DT, MAX_MINES, MINE, STAGES, SUPER_POWER, SUPER_SIZE, STYLES } from './data.js';
import { hit, hurtbox, isActive, overlaps, setState } from './sim.js';

const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const approach = (v, target, amount) => (v < target ? Math.min(target, v + amount) : Math.max(target, v - amount));

/** Length of each ultimate, normal and super (ticks). The meteor ends on landing instead. */
const LENGTH = {
  dragon: [40, 52],
  tornado: [60, 90],
  meteor: [34, 34], // the rise; the crash that may follow lasts until landing
  lightning: [46, 70],
  blade: [32, 34], // 8 pause + 10 dash + recovery
  fireworks: [40, 52],
};

export function startUltimate(world, f, isSuper) {
  const kind = STYLES[f.style].ult;
  f.ult = { kind, t: 0, super: isSuper, stage: 'go', hits: {}, crashed: false, marked: [] };
  f.move = null;
  f.fastFall = false;
  setState(f, 'ult');
  world.events.push({ type: 'ult', id: f.id, kind, super: isSuper, x: f.x, y: f.y });
}

/** Run one tick of a fighter's ultimate. `dir` is the held left/right (-1, 0, 1). */
export function runUltimate(world, f, dir) {
  const u = f.ult;
  const s = STYLES[f.style];
  const size = u.super ? SUPER_SIZE : 1;
  const power = u.super ? SUPER_POWER : 1;
  const len = LENGTH[u.kind][u.super ? 1 : 0];
  f.armor = false;

  switch (u.kind) {
    case 'dragon': {
      // Rise in a spin; light hits carry fighters up with you, the last one launches.
      if (u.t === 3) {
        f.vy = 15.5;
        f.grounded = false;
      }
      if (u.t > 3 && u.t < len - 8) f.vy = Math.max(f.vy, 9);
      f.vx = approach(f.vx, dir * s.air * 0.45, s.airAccel * DT);
      const box = around(f, 2.2 * size, 2.5 * size, 1.1);
      clearProjectiles(world, f, box);
      defuseMines(world, f, box);
      if (u.t >= 4 && u.t < len - 6) area(world, f, box, { dmg: 3 * power, angle: 88, base: 5, grow: 0, every: 7, both: true, carry: true });
      if (u.t === len - 6) area(world, f, around(f, 2.4 * size, 2.2 * size, 1.6), { dmg: 7 * power, angle: 82, base: 7 * power, grow: 0.8, once: 'final', both: true });
      break;
    }
    case 'tornado': {
      // Steer left and right while drifting up; pull everyone close into the funnel.
      f.grounded = false;
      f.vy = u.t < 6 ? 7 : approach(f.vy, 5, 30 * DT);
      f.vx = approach(f.vx, dir * 7.5, 40 * DT);
      const box = around(f, 2.6 * size, 2.8 * size, 1.2);
      clearProjectiles(world, f, box);
      defuseMines(world, f, box);
      const reach = 4.2 * size;
      for (const o of world.fighters) {
        if (o === f || !isActive(o) || o.invuln > 0 || o.state === 'shield') continue;
        const dx = f.x - o.x;
        const dy = f.y + 0.6 - o.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.3 && d < reach) {
          o.x += (dx / d) * 5.5 * DT;
          o.y += (dy / d) * 3.5 * DT;
        }
      }
      if (u.t >= 6 && u.t < len - 4) area(world, f, box, { dmg: 2.2 * power, angle: 90, base: 3, grow: 0, every: 8, both: true, carry: true });
      if (u.t === len - 4) area(world, f, around(f, 3.2 * size, 3 * size, 1.2), { dmg: 7 * power, angle: 45, base: 9.5 * power, grow: 0.95, once: 'final', both: true });
      break;
    }
    case 'meteor': {
      if (u.stage === 'go') {
        // Leap with super armour, steering a little.
        f.armor = u.t < 30;
        if (u.t === 4) {
          f.vy = 19;
          f.grounded = false;
        }
        f.vx = approach(f.vx, dir * 5, 30 * DT);
        if (u.t >= len) {
          // Crash only onto something solid below; over the void the leap was the recovery.
          if (groundBelow(world, f)) {
            u.stage = 'crash';
            u.t = 0;
          } else {
            f.ult = null;
            setState(f, 'helpless');
            return;
          }
        }
      } else if (u.stage === 'crash') {
        f.armor = true;
        f.vx = approach(f.vx, 0, 20 * DT);
        f.vy = -26;
        const below = { x1: f.x - 0.6 * size, x2: f.x + 0.6 * size, y1: f.y - 0.8, y2: f.y + 0.6 };
        area(world, f, below, { dmg: 12 * power, angle: -65, base: 8 * power, grow: 0.75, once: 'spike' });
        if (f.grounded) {
          u.stage = 'impact';
          u.t = 0;
          world.events.push({ type: 'shockwave', id: f.id, x: f.x, y: f.y, size, super: u.super });
        }
      } else {
        // Shockwave along the ground, both ways.
        const w = 6 * size;
        if (u.t < 5) area(world, f, { x1: f.x - w / 2, x2: f.x + w / 2, y1: f.y - 0.2, y2: f.y + 1.3 * size }, { dmg: 13 * power, angle: 62, base: 10.5 * power, grow: 0.95, once: 'wave', both: true });
        if (u.t >= 18) return finish(f);
      }
      break;
    }
    case 'lightning': {
      // A floating hop; bolts strike one after another, further ahead each time.
      if (u.t === 2) {
        f.vy = 14;
        f.grounded = false;
      }
      if (u.t > 10) f.vy = Math.max(f.vy, -1.5);
      f.vx = approach(f.vx, dir * 7, 35 * DT);
      const bolts = u.super ? 5 : 3;
      const gap = 10;
      if (u.t >= 12 && (u.t - 12) % gap === 0 && (u.t - 12) / gap < bolts) {
        const n = (u.t - 12) / gap;
        world.hazards.push({
          id: world.nextId++,
          owner: f.id,
          kind: 'bolt',
          x: f.x + f.facing * (2.2 + n * 2.3),
          y: f.y,
          w: 1.4 * size,
          warn: 16, // ticks of glowing warning before it strikes
          life: 22, // total ticks: the strike lasts life - warn
          t: 0,
          dmg: 7 * power,
          stun: u.super ? 42 : 32,
          hit: [],
          super: u.super,
        });
      }
      break;
    }
    case 'blade': {
      // A held breath, then the dash. Everyone the blade passes is frozen and marked for the cut.
      const dashLen = u.super ? 11 : 8;
      if (u.t === 0) {
        const away = offStage(world, f);
        if (away) f.facing = f.x < 0 ? 1 : -1; // off the stage the dash always heads back
        const angle = f.grounded ? 0 : away ? 0.85 : 0.5; // radians above horizontal
        u.dir = [Math.cos(angle) * f.facing, Math.sin(angle)];
        u.from = [f.x, f.y];
      }
      if (u.t < 8) {
        f.vx = 0;
        f.vy = Math.max(f.vy, 0) * 0.5;
      } else if (u.t < 18) {
        f.invuln = Math.max(f.invuln, 2);
        const speed = (dashLen / 10) / DT;
        f.vx = u.dir[0] * speed;
        f.vy = u.dir[1] * speed;
        f.grounded = false;
        // The swept box between last tick and this one.
        const nx = f.x + f.vx * DT;
        const ny = f.y + f.vy * DT;
        const box = { x1: Math.min(f.x, nx) - 0.6, x2: Math.max(f.x, nx) + 0.6, y1: Math.min(f.y, ny) - 0.2, y2: Math.max(f.y, ny) + 1.8 };
        for (const o of world.fighters) {
          if (o === f || !isActive(o) || o.invuln > 0 || u.marked.includes(o.id)) continue;
          if (!overlaps(box, hurtbox(o))) continue;
          u.marked.push(o.id);
          if (o.state !== 'stun' && o.stunImmune === 0 && !o.armor) {
            o.state = 'stun';
            o.stateT = 0;
            o.stunT = 26;
            o.move = null;
            o.ult = null;
            o.vx = 0;
            o.vy = 0;
          }
          const cuts = u.super ? 3 : 1;
          for (let c = 0; c < cuts; c++) {
            const last = c === cuts - 1;
            world.hazards.push({
              id: world.nextId++, owner: f.id, kind: 'cut', target: o.id, x: o.x, y: o.y + 1,
              warn: 22 + c * 6, life: 23 + c * 6, t: 0, hit: [], super: u.super,
              dmg: (last ? 12 : 4) * power, angle: 40, base: last ? 11 * power : 2, grow: last ? 1.0 : 0, dir: u.dir[0] >= 0 ? 1 : -1,
            });
          }
          world.events.push({ type: 'mark', id: o.id, by: f.id, x: o.x, y: o.y + 1 });
        }
      } else {
        f.vx *= 0.7;
        if (u.dir[1] > 0) f.vy *= 0.6;
      }
      break;
    }
    case 'fireworks': {
      // A rocket ride up, steering a little, then a fan of shells that burst around and below.
      if (u.t === 2) {
        f.vy = 18;
        f.grounded = false;
      }
      if (u.t > 2 && u.t < 24) f.vy = Math.max(f.vy, 9);
      f.vx = approach(f.vx, dir * 5, 30 * DT);
      const shells = u.super ? 9 : 5;
      const spread = u.super ? 1.6 : 2;
      if (u.t >= 14 && u.t < 14 + shells * 3 && (u.t - 14) % 3 === 0) {
        const i = (u.t - 14) / 3;
        const dx = (i - (shells - 1) / 2) * spread;
        world.hazards.push({
          id: world.nextId++, owner: f.id, kind: 'shell',
          x0: f.x, y0: f.y + 1, x: f.x + dx, y: f.y - 2.2 - Math.abs(dx) * 0.35,
          warn: 18, life: 24, t: 0, hit: [], super: u.super, color: i % 5,
          radius: (u.super ? 2.3 : 1.8), dmg: 9 * power, angle: 70, base: 9 * power, grow: 0.85,
        });
      }
      // The super one also sets off every firecracker its owner has planted.
      if (u.super && u.t === 14) for (const h of world.hazards) if (h.kind === 'mine' && h.owner === f.id) h.detonate = true;
      break;
    }
    default:
  }

  if (f.ult !== u) return; // knocked out of it (a counter, a hit through no armour)
  u.t++;
  if (u.kind !== 'meteor' && u.t >= len) finish(f);
}

function finish(f) {
  f.ult = null;
  f.armor = false;
  setState(f, f.grounded ? 'idle' : 'helpless');
}

/** Box centred on the fighter's body, `lift` above its feet. */
function around(f, w, h, lift) {
  return { x1: f.x - w / 2, x2: f.x + w / 2, y1: f.y + lift - h / 2, y2: f.y + lift + h / 2 };
}

function offStage(world, f) {
  const g = STAGES[world.stage].ground;
  return f.x < g.x1 || f.x > g.x2 || f.y < g.top - 0.5;
}

function groundBelow(world, f) {
  const st = STAGES[world.stage];
  const g = st.ground;
  if (f.x > g.x1 && f.x < g.x2 && f.y >= g.top) return true;
  return st.platforms.some((p) => f.x >= p.x1 && f.x <= p.x2 && f.y >= p.y);
}

/** Spins and whirlwinds set off enemy firecrackers harmlessly. */
function defuseMines(world, f, box) {
  world.hazards = world.hazards.filter((h) => {
    if (h.kind !== 'mine' || h.owner === f.id) return true;
    const gone = h.x > box.x1 && h.x < box.x2 && h.y > box.y1 - 0.5 && h.y < box.y2;
    if (gone) world.events.push({ type: 'fizzle', id: f.id, x: h.x, y: h.y });
    return !gone;
  });
}

/** Spins and whirlwinds swat away enemy orbs. */
function clearProjectiles(world, f, box) {
  world.projectiles = world.projectiles.filter((p) => {
    if (p.owner === f.id) return true;
    const gone = p.x > box.x1 && p.x < box.x2 && p.y > box.y1 && p.y < box.y2;
    if (gone) world.events.push({ type: 'block', id: f.id, by: p.owner, x: p.x, y: p.y });
    return !gone;
  });
}

/**
 * Hit everyone in `box`. `every`: hit the same fighter again after that many ticks
 * (multi-hit); `once`: a named hit each fighter takes at most once per ultimate.
 */
function area(world, f, box, spec) {
  const u = f.ult;
  for (const o of world.fighters) {
    if (f.ult !== u) return; // countered
    if (o === f || !isActive(o) || o.invuln > 0) continue;
    if (!overlaps(box, hurtbox(o))) continue;
    const key = spec.once ? `${spec.once}:${o.id}` : o.id;
    const last = u.hits[key];
    if (spec.once ? last !== undefined : last !== undefined && world.tick - last < spec.every) continue;
    u.hits[key] = world.tick;
    const dir = spec.both ? sign(o.x - f.x) || f.facing : f.facing;
    hit(world, f.id, o, { ...spec, dir, melee: true }, (box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2);
    // Multi-hits carry the victim along inside the spin instead of knocking it out of reach.
    if (spec.carry && o.state === 'hitstun') {
      o.vx = f.vx + (f.x - o.x) * 4;
      o.vy = f.vy + 1;
      o.grounded = false;
    }
  }
}

/** Pháo thủ's K: plant a firecracker at the feet, or toss one ahead from the air. */
export function plantMine(world, f) {
  const mine = {
    id: world.nextId++, owner: f.id, kind: 'mine', x: f.x + f.facing * 0.4, y: f.y,
    vx: f.grounded ? 0 : f.facing * 6, vy: f.grounded ? 0 : 3, landed: f.grounded,
    t: 0, warn: MINE.arm, life: MINE.life, hit: [],
  };
  world.hazards.push(mine);
  // At most MAX_MINES each: the oldest goes.
  const mines = world.hazards.filter((h) => h.kind === 'mine' && h.owner === f.id);
  if (mines.length > MAX_MINES) world.hazards = world.hazards.filter((h) => h !== mines[0]);
  world.events.push({ type: 'plant', id: f.id, x: mine.x, y: mine.y });
}

/** Land a hazard's area hit on fighters inside `box`, once each. */
function hazardArea(world, h, box, spec) {
  for (const o of world.fighters) {
    if (o.id === h.owner || !isActive(o) || o.invuln > 0 || h.hit.includes(o.id)) continue;
    if (!overlaps(box, hurtbox(o))) continue;
    h.hit.push(o.id);
    hit(world, h.owner, o, { ...spec, dir: spec.dir ?? (sign(o.x - h.x) || 1) }, o.x, o.y + 1);
  }
}

/**
 * Delayed attacks. Each has `t` counting up, a `warn` time before it acts and a total `life`.
 *   bolt   lightning column that stuns            cut    a sword cut on one marked fighter
 *   shell  firework that flies out, then bursts   mine   firecracker: arms, waits, explodes near a foe
 */
export function updateHazards(world) {
  const st = STAGES[world.stage];
  world.hazards = world.hazards.filter((h) => {
    h.t++;
    switch (h.kind) {
      case 'bolt':
        if (h.t > h.warn) {
          if (h.t === h.warn + 1) world.events.push({ type: 'bolt', id: h.owner, x: h.x, y: h.y });
          hazardArea(world, h, { x1: h.x - h.w / 2, x2: h.x + h.w / 2, y1: h.y - 4, y2: h.y + 9 }, { dmg: h.dmg, angle: 80, base: 3, grow: 0.2, stun: h.stun });
        }
        return h.t < h.life;
      case 'cut': {
        if (h.t !== h.warn) return h.t < h.life;
        const o = world.fighters.find((x) => x.id === h.target);
        if (o && isActive(o) && o.invuln === 0) {
          if (o.state === 'stun') {
            o.stunT = 0;
            o.state = 'air';
          }
          world.events.push({ type: 'cut', id: o.id, by: h.owner, x: o.x, y: o.y + 1, super: h.super });
          hit(world, h.owner, o, { dmg: h.dmg, angle: h.angle, base: h.base, grow: h.grow, dir: h.dir }, o.x, o.y + 1);
        }
        return h.t < h.life;
      }
      case 'shell':
        if (h.t === h.warn) {
          world.events.push({ type: 'burst', id: h.owner, x: h.x, y: h.y, color: h.color, super: h.super });
          const r = h.radius;
          hazardArea(world, h, { x1: h.x - r, x2: h.x + r, y1: h.y - r, y2: h.y + r }, { dmg: h.dmg, angle: h.angle, base: h.base, grow: h.grow });
        }
        return h.t < h.life;
      case 'mine': {
        // Tossed firecrackers fall until they land; ones that miss the stage are lost.
        if (!h.landed) {
          h.vy -= 30 * DT;
          const ny = h.y + h.vy * DT;
          h.x += h.vx * DT;
          const surfaces = [{ x1: st.ground.x1, x2: st.ground.x2, y: st.ground.top }, ...st.platforms];
          const floor = surfaces.find((p) => h.x >= p.x1 && h.x <= p.x2 && h.y >= p.y && ny <= p.y);
          if (floor) {
            h.y = floor.y;
            h.landed = true;
          } else h.y = ny;
          if (h.y < st.blast.bottom) return false;
        }
        const armed = h.t >= h.warn;
        const near = armed && world.fighters.some((o) => o.id !== h.owner && isActive(o) && o.invuln === 0 && Math.abs(o.x - h.x) < MINE.trigger && o.y >= h.y - 0.6 && o.y <= h.y + 1.2);
        if (h.detonate || near) {
          world.events.push({ type: 'firecracker', id: h.owner, x: h.x, y: h.y });
          const r = MINE.radius;
          hazardArea(world, h, { x1: h.x - r, x2: h.x + r, y1: h.y - 0.5, y2: h.y + r }, { dmg: MINE.dmg, angle: MINE.angle, base: MINE.base, grow: MINE.grow });
          return false;
        }
        return h.t < h.life;
      }
      default:
        return false;
    }
  });
}
