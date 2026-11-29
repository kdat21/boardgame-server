// Computer fighters. A bot looks at the world and returns a button mask, exactly
// like a keyboard would, so the simulation cannot tell bots and people apart.
// Also used to fight for people who drop their connection.

import { BTN, RAGE_MAX, STAGES, STYLES } from './data.js';

const LEVELS = {
  easy: { think: 14, aggression: 0.35, shield: 0.05, mistake: 0.3 },
  normal: { think: 8, aggression: 0.6, shield: 0.18, mistake: 0.12 },
  hard: { think: 4, aggression: 0.85, shield: 0.35, mistake: 0.03 },
};

/**
 * @param memory  per-bot scratch object kept by the caller between ticks
 * @param random  () => [0, 1)
 */
export function botInput(world, id, memory, level = 'normal', random = Math.random) {
  const L = LEVELS[level] ?? LEVELS.normal;
  const me = world.fighters.find((f) => f.id === id);
  if (!me || me.state === 'ko' || me.state === 'out') return 0;
  const st = STAGES[world.stage];
  const g = st.ground;
  const s = STYLES[me.style];

  // Ledges, grabs and being grabbed have their own little routines.
  if (me.state === 'ledge') return onLedge(me, memory, L, random);
  if (me.state === 'held') {
    memory.mash = !memory.mash; // press, release, press…
    return memory.mash ? BTN.ATTACK | BTN.JUMP : 0;
  }
  if (me.state === 'hold') return holding(world, me, memory, random);
  memory.ledgeWait = undefined;
  memory.holdPlan = undefined;

  // Recovering is decided every tick: hesitation off-stage loses the stock.
  const offStage = me.x < g.x1 - 0.3 || me.x > g.x2 + 0.3 || me.y < g.top - 0.5;
  if (offStage && !me.grounded) {
    // Buttons must be released between presses, so alternate.
    const mask = memory.lastRecover & (BTN.JUMP | BTN.SPECIAL) ? memory.lastRecover & ~(BTN.JUMP | BTN.SPECIAL | BTN.UP) : recover(me, s, g, random);
    memory.lastRecover = mask;
    memory.mask = undefined;
    return mask;
  }
  memory.lastRecover = 0;

  // Otherwise think every few ticks and hold the decision in between, like a person would.
  memory.wait = (memory.wait ?? 0) - 1;
  if (memory.wait > 0 && memory.mask !== undefined) {
    // Release attack/jump/special after one tick so the next press registers as a new press.
    const held = memory.mask & ~(BTN.ATTACK | BTN.SPECIAL | BTN.JUMP);
    const out = memory.fresh ? memory.mask : held;
    memory.fresh = false;
    return out;
  }
  memory.wait = L.think + Math.floor(random() * L.think);
  memory.fresh = true;
  memory.mask = decide(world, me, s, st, L, random);
  return memory.mask;
}

/** On a ledge: wait a moment, then climb (mostly), get up kicking, jump or roll in. */
function onLedge(me, memory, L, random) {
  if (memory.ledgeWait === undefined) memory.ledgeWait = 4 + Math.floor(random() * L.think * 2);
  if (memory.ledgeWait-- > 0) return 0;
  const toward = me.facing > 0 ? BTN.RIGHT : BTN.LEFT;
  const r = random();
  return r < 0.55 ? toward : r < 0.72 ? BTN.ATTACK : r < 0.88 ? BTN.JUMP : BTN.SHIELD;
}

/** Holding someone: a knee or two, then throw them toward the nearer edge (or up when they are high). */
function holding(world, me, memory, random) {
  memory.holdPlan ??= { knees: Math.floor(random() * 3), t: 0 };
  const plan = memory.holdPlan;
  plan.t++;
  if (plan.t % 2 === 0) return 0; // release between presses
  if (plan.knees > 0 && plan.t > 4) {
    plan.knees--;
    return BTN.ATTACK;
  }
  if (plan.t < 6) return 0;
  const victim = world.fighters.find((f) => f.id === me.grab?.id);
  if (victim && victim.damage > 110 && random() < 0.4) return BTN.UP;
  const edge = me.x < 0 ? -1 : 1; // throw toward the nearer side of the stage
  return edge > 0 ? BTN.RIGHT : BTN.LEFT;
}

function recover(me, s, g, random) {
  let mask = me.x < 0 ? BTN.RIGHT : BTN.LEFT;
  const below = me.y < g.top + 0.5;
  if (me.vy < 2 && (below || random() < 0.15)) {
    if (me.jumps < s.jumps) mask |= BTN.JUMP;
    else if (!me.ultUsed && me.state !== 'helpless') mask |= BTN.UP | BTN.SPECIAL;
  }
  return mask;
}

function decide(world, me, s, st, L, random) {
  const g = st.ground;
  const foes = world.fighters.filter((f) => f.id !== me.id && f.state !== 'ko' && f.state !== 'out');
  if (!foes.length) return 0;
  const target = foes.reduce((a, b) => (Math.hypot(b.x - me.x, b.y - me.y) < Math.hypot(a.x - me.x, a.y - me.y) ? b : a));
  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const toward = dx > 0 ? BTN.RIGHT : BTN.LEFT;
  const away = dx > 0 ? BTN.LEFT : BTN.RIGHT;
  if (['hitstun', 'dizzy', 'attack', 'roll', 'ult', 'stun'].includes(me.state)) return 0;

  // Ultimate (W + K) when the situation suits this style's; much keener with a full Nộ meter.
  if (!me.ultUsed && me.ultCd === 0) {
    const close = foes.filter((o) => Math.abs(o.x - me.x) < 2.6 && Math.abs(o.y - me.y) < 2.2);
    const stunned = foes.some((o) => o.state === 'stun' && Math.abs(o.x - me.x) < 3);
    const fits = {
      dragon: close.length >= 2 || (Math.abs(dx) < 1.3 && dy > 0.8 && dy < 3.5) || stunned,
      tornado: close.length >= 2 || (close.length === 1 && target.damage > 60),
      meteor: me.grounded && Math.abs(dx) < 2.8 && Math.abs(dy) < 1.2,
      lightning: Math.abs(dy) < 1.2 && Math.abs(dx) > 1.8 && Math.abs(dx) < 9,
      // Never dash off the edge: the whole 8-unit line must stay over the stage.
      blade: me.grounded && Math.abs(dy) < 1 && Math.abs(dx) > 2 && Math.abs(dx) < 7.5 && me.x + Math.sign(dx) * 8.5 > g.x1 && me.x + Math.sign(dx) * 8.5 < g.x2,
      fireworks: foes.some((o) => Math.abs(o.x - me.x) < 5 && o.y <= me.y + 0.5) && (close.length >= 1 || target.damage > 50),
    }[s.ult];
    const keen = me.rage >= RAGE_MAX ? 0.9 : 0.35;
    if (fits && random() < keen * L.aggression) return BTN.UP | BTN.SPECIAL | toward;
  }

  // Danger: a foe is swinging at us up close.
  const threatened = target.state === 'attack' && Math.abs(dx) < 2.2 && Math.abs(dy) < 1.8;
  if (threatened && me.grounded && random() < L.shield) return random() < 0.5 ? BTN.SHIELD : BTN.SHIELD | away;

  if (random() < L.mistake) return [0, toward, away, BTN.JUMP][Math.floor(random() * 4)];

  // Kiếm khách: read an attack coming in and counter it.
  if (s.special === 'counter' && target.state === 'attack' && target.move && Math.abs(dx) < 2.4 && Math.abs(dy) < 1.5 && target.move.t < 6 && random() < L.shield + 0.25) return BTN.SPECIAL;
  // Pháo thủ: plant a firecracker in the path of someone coming in.
  const myMines = (world.hazards ?? []).filter((h) => h.kind === 'mine' && h.owner === me.id).length;
  if (s.special === 'plant' && me.grounded && myMines < 2 && Math.abs(dx) > 2.5 && Math.abs(dx) < 8 && Math.abs(dy) < 1.2 && random() < L.aggression * 0.6) return BTN.SPECIAL;

  // Grab: the answer to a shield (and to a counter stance); now and then anyone up close.
  if (me.grounded && target.grounded && Math.abs(dx) < 1.3 && Math.abs(dy) < 0.6) {
    const shielding = target.state === 'shield' || (target.state === 'attack' && target.move?.id === 'counter');
    if ((shielding && random() < 0.7) || random() < 0.08) return BTN.SHIELD | BTN.ATTACK;
  }

  // In reach: hit (a sword reaches further).
  const reach = 1.8 * (s.reach ?? 1);
  if (Math.abs(dx) < reach && Math.abs(dy) < 1.4 && random() < L.aggression + 0.25) {
    if (me.grounded) {
      if (target.damage > 90 && random() < 0.6) return toward | BTN.ATTACK; // strong side attack to finish
      if (dy > 0.8) return BTN.UP | BTN.ATTACK;
      const r = random();
      return r < 0.45 ? BTN.ATTACK : r < 0.75 ? toward | BTN.ATTACK : r < 0.9 ? BTN.DOWN | BTN.ATTACK : toward | BTN.SPECIAL;
    }
    if (dy > 0.6) return BTN.UP | BTN.ATTACK;
    if (dy < -0.6 && target.y > g.top - 0.5) return BTN.DOWN | BTN.ATTACK;
    return toward | BTN.ATTACK;
  }
  // Ranged style: keep a distance and shoot when lined up.
  if (s.special === 'orb') {
    if (Math.abs(dy) < 1 && Math.abs(dx) > 2.5 && Math.abs(dx) < 12 && random() < L.aggression + 0.2) return toward | BTN.SPECIAL;
    const edgeBehind = (dx > 0 && me.x < g.x1 + 2) || (dx < 0 && me.x > g.x2 - 2);
    if (Math.abs(dx) < 2.2 && Math.abs(dy) < 1.5 && me.grounded && !edgeBehind && random() < 0.45) return away | (random() < 0.5 ? BTN.JUMP : 0);
  }
  if (s.special === 'lunge' && Math.abs(dy) < 0.8 && Math.abs(dx) > 2 && Math.abs(dx) < 4.5 && random() < L.aggression * 0.4) return toward | BTN.SPECIAL;

  // Grab a nearby item when no one is close.
  const item = (world.items ?? []).find((it) => Math.abs(it.x - me.x) < 7 && Math.abs(it.y - me.y) < 1.5);
  const worthIt = item && (item.kind === 'power' || me.damage > 30);
  if (worthIt && Math.abs(dx) > 3) return item.x > me.x ? BTN.RIGHT : BTN.LEFT;

  // Move in, without walking off the stage after someone who is off it.
  let mask = toward;
  const edgeAhead = (dx > 0 && me.x > g.x2 - 1.2) || (dx < 0 && me.x < g.x1 + 1.2);
  if (me.grounded && !me.onPlatform && edgeAhead) mask = 0;
  if (dy > 1.5 && me.grounded && random() < 0.7) mask |= BTN.JUMP;
  if (dy < -1.5 && me.onPlatform && random() < 0.5) mask |= BTN.DOWN;
  if (!me.grounded && me.vy < 0 && dy > 1 && me.jumps < s.jumps && random() < 0.4) mask |= BTN.JUMP;
  return mask;
}

export const BOT_LEVELS = Object.keys(LEVELS);
