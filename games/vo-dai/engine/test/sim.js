// Checks the fight simulation and the room engine. Run with `npm test`.
//   1. hand-made situations: movement, platforms, hits, shields, KOs, recovery
//   2. bot-only matches on every stage, style and mode: numbers stay sane, matches end, scores add up
//   3. determinism: the same inputs give the same match (prediction depends on it)
//   4. the room engine on a virtual clock: lobby, countdown, inputs and acks, disconnects, game over
import { BTN, GRAB, ITEM_EVERY, LEDGE, MOVES, RESPAWN_TICKS, STAGES, STAGE_IDS, STYLES, STYLE_IDS, SETTING_CHOICES } from '../data.js';
import { botInput } from '../bots.js';
import { createWorld, hit, standings, step } from '../sim.js';
import { VoDaiEngine } from '../engine.js';

const failures = [];
const check = (ok, msg) => {
  if (ok) return;
  if (failures.length < 25) console.log('  FAIL', msg);
  failures.push(msg);
};
const run = (w, n, inputs = {}) => {
  for (let i = 0; i < n; i++) step(w, typeof inputs === 'function' ? inputs(i) : inputs);
  return w;
};
const duel = (stage = 'ha-long', a = 'brawler', b = 'brawler') => createWorld({ stage, mode: 'stock', stocks: 3, fighters: [{ id: 'a', style: a }, { id: 'b', style: b }] });
function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 1. hand-made situations ------------------------------------------------------------------
{
  const w = duel();
  const [a, b] = w.fighters;
  run(w, 30);
  check(a.grounded && a.y === 0 && b.y === 0, 'fighters stand on the ground');
  check(a.facing === 1 && b.facing === -1, 'fighters start facing each other');

  run(w, 1, { a: BTN.JUMP });
  check(!a.grounded && a.vy > 0, 'jump leaves the ground');
  let peak = 0;
  for (let i = 0; i < 120 && !a.grounded; i++) {
    step(w, {});
    peak = Math.max(peak, a.y);
  }
  check(a.grounded && peak > 2, `jump rises (${peak.toFixed(1)}) and lands`);

  run(w, 1, { a: BTN.JUMP });
  run(w, 4);
  run(w, 1, { a: BTN.JUMP });
  check(a.jumps === 2, 'double jump in the air');
  run(w, 2, { a: BTN.JUMP });
  check(a.jumps === 2, 'no third jump for a brawler');
  run(w, 120);
}
{
  // Walk off the edge and start falling.
  const w = duel();
  const a = w.fighters[0];
  a.x = STAGES['ha-long'].ground.x1 + 0.5;
  run(w, 40, { a: BTN.LEFT });
  check(!a.grounded && a.x < STAGES['ha-long'].ground.x1, 'walking off the edge starts a fall');
}
// Every style's ultimate (W + K) brings it back from below the edge, on every stage.
for (const stage of STAGE_IDS) {
  for (const styleId of STYLE_IDS) {
    const w = createWorld({ stage, mode: 'stock', stocks: 3, fighters: [{ id: 'a', style: styleId }, { id: 'b', style: 'brawler' }] });
    const [a, b] = w.fighters;
    const g = STAGES[stage].ground;
    b.x = g.x2 - 1;
    Object.assign(a, { x: g.x1 - 3.2, y: g.top - 1.2, vx: 0, vy: -4, grounded: false, jumps: STYLES[styleId].jumps, state: 'air' });
    run(w, 1, { a: BTN.UP | BTN.SPECIAL | BTN.RIGHT });
    for (let i = 0; i < 240 && !a.grounded && a.state !== 'ko'; i++) step(w, { a: BTN.RIGHT });
    check(a.grounded && a.state !== 'ko', `${STYLES[styleId].name} recovers with its ultimate on ${stage}`);
  }
}
{
  const ultDuel = (styleA, foes, { rage = 0 } = {}) => {
    const fighters = [{ id: 'a', style: styleA }, ...foes.map((_, i) => ({ id: `f${i}`, style: 'brawler' }))];
    const w = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, fighters });
    const [a, ...others] = w.fighters;
    a.x = 0;
    a.facing = 1;
    a.rage = rage;
    others.forEach((o, i) => Object.assign(o, { x: foes[i], facing: -1 }));
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    return { w, a, others };
  };

  // Dragon: hits on both sides, several times, then launches.
  {
    const { w, a, others } = ultDuel('brawler', [-0.9, 0.9]);
    check(a.state === 'ult' && w.events.some((e) => e.type === 'ult' && e.kind === 'dragon' && !e.super), 'W + K starts the ultimate');
    run(w, 60);
    check(others.every((o) => o.damage >= 12), `dragon fist hits both sides several times (${others.map((o) => o.damage.toFixed(0)).join(', ')})`);
    check(others.every((o) => o.vy > 0 || o.y > 1), 'and launches them upward');
    check(a.state === 'helpless' || a.grounded, 'helpless after the ultimate');
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    check(a.state !== 'ult' || a.grounded, 'no second ultimate before landing');
  }
  // Super version: stronger, empties the meter.
  {
    const normal = ultDuel('brawler', [0.9]);
    run(normal.w, 70);
    const strong = ultDuel('brawler', [0.9], { rage: 100 });
    check(strong.w.events.some((e) => e.type === 'ult' && e.super) && strong.a.rage < 5, 'a full Nộ meter fires the super version and empties');
    run(strong.w, 90);
    check(strong.others[0].damage > normal.others[0].damage * 1.3, `super hits harder (${normal.others[0].damage.toFixed(0)} → ${strong.others[0].damage.toFixed(0)})`);
  }
  // Tornado: pulls a fighter in from a distance.
  {
    const { w, others } = ultDuel('speedster', [3.6]);
    const x0 = others[0].x;
    run(w, 30);
    check(others[0].damage > 0 && Math.abs(others[0].x) < Math.abs(x0), 'the whirlwind pulls fighters in and hits them');
  }
  // Meteor: super armour on the way up, a crash and shockwave onto the ground below.
  {
    const { w, a, others } = ultDuel('heavy', [3.4]);
    const [o] = others;
    a.x = -11; // clear sky above, so the crash comes back down to the ground
    run(w, 8);
    o.x = a.x + 0.9;
    o.y = a.y;
    o.state = 'idle';
    o.grounded = false;
    run(w, 1, { f0: BTN.LEFT | BTN.ATTACK });
    run(w, 12);
    check(a.state === 'ult' && a.damage === 0 ? true : a.state === 'ult', 'super armour: hits do not stop the leap');
    o.x = a.x + 2.5;
    o.y = 0;
    o.vx = 0;
    o.vy = 0;
    o.grounded = true;
    o.state = 'idle';
    o.damage = 0;
    let crashed = false;
    for (let i = 0; i < 160; i++) {
      step(w, {});
      if (w.events.some((e) => e.type === 'shockwave')) crashed = true;
    }
    check(crashed && a.grounded, 'the meteor crashes onto the ground below');
    check(o.damage > 0, 'the shockwave reaches a fighter nearby');
  }
  {
    // Over the void: no crash, the leap is just a recovery.
    const w = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, fighters: [{ id: 'a', style: 'heavy' }, { id: 'b', style: 'brawler' }] });
    const a = w.fighters[0];
    Object.assign(a, { x: -16, y: -2, grounded: false, state: 'air', vy: 0 });
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    let crash = false;
    for (let i = 0; i < 60; i++) {
      step(w, {});
      if (a.ult?.stage === 'crash') crash = true;
    }
    check(!crash && a.state === 'helpless', 'no crash over the void: the meteor ends as a recovery');
  }
  // Lightning: bolts strike ahead and stun; no stun again straight away.
  {
    const { w, others } = ultDuel('ranged', [4.4]);
    const [o] = others;
    let stunned = false;
    for (let i = 0; i < 50; i++) {
      step(w, {});
      if (o.state === 'stun') stunned = true;
    }
    check(stunned && o.damage > 0, 'a lightning bolt stuns the fighter it strikes');
    run(w, 60);
    check(o.state !== 'stun', 'the stun wears off');
    hit(w, 'a', o, { dmg: 5, angle: 80, base: 3, grow: 0.2, dir: 1, stun: 30 }, o.x, o.y);
    check(o.state !== 'stun' || o.stunImmune === 0, 'no new stun right after one');
  }
  // Nộ meter: fills slowly by itself, faster from damage, more for the one taking it.
  {
    const w = duel();
    const [a, b] = w.fighters;
    run(w, 600);
    check(a.rage > 2.5 && a.rage < 3.5, `the meter fills slowly over time (${a.rage.toFixed(1)} after 10 s)`);
    const ra = a.rage;
    const rb = b.rage;
    hit(w, 'a', b, { dmg: 10, angle: 45, base: 5, grow: 0.5, dir: 1 }, 0, 0);
    check(Math.abs(a.rage - ra - 1) < 1e-9 && Math.abs(b.rage - rb - 1.3) < 1e-9, 'dealing 10% adds 1, taking 10% adds 1.3');
  }
  // Ground cooldown.
  {
    const w = duel();
    const a = w.fighters[0];
    a.ultCd = 40;
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    check(a.state !== 'ult', 'the ultimate waits for its cooldown on the ground');
  }
}
{
  // Thin platforms: land from above, drop through with down.
  const w = duel();
  const a = w.fighters[0];
  const p = STAGES['ha-long'].platforms[0];
  a.x = (p.x1 + p.x2) / 2;
  a.y = p.y + 2;
  a.grounded = false;
  a.state = 'air';
  run(w, 60);
  check(a.grounded && Math.abs(a.y - p.y) < 1e-6, 'lands on a thin platform');
  run(w, 1, { a: BTN.DOWN });
  run(w, 3);
  check(!a.grounded && a.y < p.y, 'down drops through a thin platform');
  // Jumping up through it from below.
  run(w, 60);
  check(a.grounded && a.y === 0, 'back on the ground');
  run(w, 1, { a: BTN.JUMP });
  run(w, 60);
  check(a.grounded && Math.abs(a.y - p.y) < 1e-6, 'one jump from below lands on a thin platform');
}
{
  // Hits: damage adds up and knockback grows with damage.
  const launch = (damage) => {
    const w = duel();
    const [a, b] = w.fighters;
    a.x = 0;
    b.x = 0.9;
    b.damage = damage;
    run(w, 1, { a: BTN.RIGHT | BTN.ATTACK });
    run(w, MOVES.side.s + 2);
    return { hit: b.damage - damage, speed: Math.hypot(b.vx, b.vy), b };
  };
  const low = launch(0);
  const high = launch(120);
  check(low.hit > 10 && low.b.state === 'hitstun', `side attack hits (${low.hit.toFixed(1)} damage)`);
  check(high.speed > low.speed * 1.8, `knockback grows with damage (${low.speed.toFixed(1)} → ${high.speed.toFixed(1)})`);
  check(high.b.lastHitBy === 'a', 'the hit is credited');

  const w = duel('ha-long', 'brawler', 'heavy');
  const [a, b] = w.fighters;
  a.x = 0;
  b.x = 0.9;
  b.damage = 120;
  run(w, 1, { a: BTN.RIGHT | BTN.ATTACK });
  run(w, MOVES.side.s + 2);
  check(Math.hypot(b.vx, b.vy) < high.speed, 'heavies fly less far');
}
{
  // Shields block, wear out and break.
  const w = duel();
  const [a, b] = w.fighters;
  a.x = 0;
  b.x = 0.9;
  run(w, 2, { b: BTN.SHIELD });
  run(w, 1, { a: BTN.RIGHT | BTN.ATTACK, b: BTN.SHIELD });
  run(w, MOVES.side.s + 2, { b: BTN.SHIELD });
  check(b.damage === 0 && b.shield < 50, 'shield blocks the hit and takes the damage');
  b.shield = 1;
  run(w, 30, { b: BTN.SHIELD });
  check(b.state === 'dizzy', 'a worn-out shield breaks and leaves the fighter dizzy');
  run(w, 1, { b: BTN.SHIELD | BTN.RIGHT });
}
{
  // Roll.
  const w = duel();
  const b = w.fighters[1];
  run(w, 2, { b: BTN.SHIELD });
  const x0 = b.x;
  run(w, 1, { b: BTN.SHIELD | BTN.LEFT });
  check(b.state === 'roll' && b.invuln > 0, 'shield + direction rolls, briefly untouchable');
  run(w, 20, { b: BTN.SHIELD | BTN.LEFT });
  check(b.x < x0 - 2, 'the roll covers ground');
}
{
  // KO, stocks, respawn and credit.
  const w = duel();
  const [a, b] = w.fighters;
  b.lastHitBy = 'a';
  b.lastHitTick = w.tick;
  b.x = 30;
  run(w, 1);
  check(b.state === 'ko' && b.stocks === 2 && a.kos === 1 && b.falls === 1, 'leaving the blast zone costs a stock and credits the hitter');
  run(w, RESPAWN_TICKS + 1);
  check(b.state === 'air' && b.invuln > 0 && b.damage === 0 && Math.abs(b.x) < 1, 'respawns above the stage, untouchable for a moment');
  b.x = -40;
  run(w, 1);
  run(w, RESPAWN_TICKS + 1);
  b.x = -40;
  run(w, 1);
  check(b.state === 'out' && w.over, 'last stock gone: out, and the duel is over');
  const ranking = standings(w);
  check(ranking[0].id === 'a' && ranking[1].id === 'b', 'the survivor ranks first');
}
{
  // Ranged projectile.
  const w = duel('ha-long', 'ranged', 'brawler');
  const [a, b] = w.fighters;
  a.x = -4;
  b.x = 2;
  run(w, 1, { a: BTN.RIGHT | BTN.SPECIAL });
  run(w, 3);
  run(w, 1, { a: BTN.SPECIAL });
  run(w, 3);
  run(w, 1, { a: BTN.SPECIAL });
  check(w.projectiles.length <= 2, 'at most two orbs in flight');
  run(w, 60);
  check(b.damage > 0 && w.projectiles.length === 0, 'the orb flies and hits');
}
{
  // Timed mode: falls are counted, nobody runs out.
  const w = createWorld({ stage: 'hoi-an', mode: 'timed', minutes: 2, fighters: [{ id: 'a', style: 'brawler' }, { id: 'b', style: 'speedster' }] });
  const b = w.fighters[1];
  for (let i = 0; i < 5; i++) {
    b.x = 50;
    run(w, RESPAWN_TICKS + 2);
  }
  check(b.falls === 5 && b.state !== 'out', 'timed: unlimited respawns, falls counted');
  run(w, 2 * 60 * 60);
  check(w.over && standings(w)[0].id === 'a', 'timed match ends on time; fewer falls ranks higher');
}

{
  // Items: drop on a schedule from the world's own random numbers; walking over one takes it.
  const w = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, items: true, seed: 99, fighters: [{ id: 'a', style: 'brawler' }, { id: 'b', style: 'heavy' }] });
  const [a] = w.fighters;
  run(w, ITEM_EVERY);
  check(w.items.length === 1, 'an item drops after the interval');
  const it = w.items[0];
  a.damage = 60;
  a.x = it.x;
  a.y = it.y;
  a.grounded = true;
  a.onPlatform = it.y !== 0;
  run(w, 1);
  check(w.items.length === 0 && (it.kind === 'heal' ? a.damage === 20 : a.powerT > 0), `walking over the ${it.kind} item takes it`);
  const again = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, items: true, seed: 99, fighters: [{ id: 'a', style: 'brawler' }, { id: 'b', style: 'heavy' }] });
  run(again, ITEM_EVERY);
  check(again.items[0]?.x === it.x && again.items[0]?.kind === it.kind, 'item drops are the same for the same seed');
  const off = duel();
  run(off, ITEM_EVERY * 2);
  check(off.items.length === 0, 'no items when they are turned off');
}

// --- the two newer styles ---------------------------------------------------------------------
{
  const pair = (a, b, xa = 0, xb = 1.6, stage = 'ha-long') => {
    const w = createWorld({ stage, mode: 'stock', stocks: 3, fighters: [{ id: 'a', style: a }, { id: 'b', style: b }] });
    const [fa, fb] = w.fighters;
    Object.assign(fa, { x: xa, facing: Math.sign(xb - xa) || 1 });
    Object.assign(fb, { x: xb, facing: Math.sign(xa - xb) || -1 });
    return { w, fa, fb };
  };
  // Kiếm khách: a sword reaches where a fist does not.
  {
    const sword = pair('swordsman', 'brawler', 0, 1.75);
    run(sword.w, 1, { a: BTN.ATTACK });
    run(sword.w, 8);
    const fist = pair('brawler', 'brawler', 0, 1.75);
    run(fist.w, 1, { a: BTN.ATTACK });
    run(fist.w, 8);
    check(sword.fb.damage > 0 && fist.fb.damage === 0, 'the sword reaches further than a fist');
  }
  // Counter: a melee hit into the stance is cut back; the swordsman takes nothing.
  {
    const { w, fa: sw, fb: br } = pair('swordsman', 'brawler', 0, 1.2);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 2);
    run(w, 1, { b: BTN.LEFT | BTN.ATTACK });
    let countered = false;
    for (let i = 0; i < 14; i++) {
      step(w, {});
      if (w.events.some((e) => e.type === 'counter')) countered = true;
    }
    check(countered && sw.damage === 0 && br.damage > 10 && br.state === 'hitstun', `a counter cancels the hit and cuts back (${br.damage.toFixed(0)}%)`);
  }
  // A missed counter leaves an opening.
  {
    const { w, fa: sw } = pair('swordsman', 'brawler', 0, 6);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 30);
    check(sw.state === 'attack' && sw.move?.id === 'counter', 'a missed counter leaves the swordsman open');
  }
  // Orbs bounce back off the stance.
  {
    const { w, fa: sw, fb: mage } = pair('swordsman', 'ranged', 0, 4);
    run(w, 1, { b: BTN.SPECIAL });
    run(w, 14);
    run(w, 1, { a: BTN.SPECIAL });
    let reflected = false;
    for (let i = 0; i < 70; i++) {
      step(w, {});
      if (w.events.some((e) => e.type === 'counter' && e.reflect)) reflected = true;
      if (sw.move?.id === 'counter' && sw.move.t > 18) step(w, { a: BTN.SPECIAL }); // keep the stance up until the orb arrives
    }
    check(reflected && sw.damage === 0 && mage.damage > 0, 'a countered orb flies back and hits its owner');
  }
  // Nhất Kiếm Đoạn Không: dash through, the victim freezes, then the cut lands.
  {
    const { w, fa: sw, fb: foe } = pair('swordsman', 'brawler', -4, 0);
    const x0 = sw.x;
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    let frozen = false;
    let cut = false;
    for (let i = 0; i < 60; i++) {
      step(w, {});
      if (foe.state === 'stun') frozen = true;
      if (w.events.some((e) => e.type === 'cut')) cut = true;
    }
    check(sw.x > x0 + 7, `the blade dashes about 8 units (${(sw.x - x0).toFixed(1)})`);
    check(frozen && cut && foe.damage >= 12, 'everyone on the line freezes, then the cut lands');
  }
  // Pháo thủ: plant, arm, explode near a foe; never on its owner; at most two.
  {
    const { w, fa: tr, fb: foe } = pair('trapper', 'brawler', 0, 8);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 10);
    const mine = w.hazards.find((h) => h.kind === 'mine');
    check(mine && mine.owner === 'a' && Math.abs(mine.y) < 1e-6, 'K plants a firecracker at the feet');
    run(w, 40);
    check(w.hazards.some((h) => h.kind === 'mine'), 'the owner standing on it does not set it off');
    foe.x = mine.x + 0.3;
    run(w, 2);
    check(foe.damage > 0 && !w.hazards.some((h) => h.kind === 'mine') && foe.vy > 0, 'an armed firecracker pops a foe that comes near');
    for (let k = 0; k < 3; k++) {
      tr.x = -6 + k * 2;
      run(w, 1, { a: BTN.SPECIAL });
      run(w, 20);
    }
    check(w.hazards.filter((h) => h.kind === 'mine').length === 2, 'at most two firecrackers each');
  }
  {
    // Not armed yet: walking straight onto a fresh one does nothing.
    const { w, fb: foe } = pair('trapper', 'brawler', 0, 8);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 7);
    foe.x = w.hazards[0].x;
    run(w, 5);
    check(foe.damage === 0, 'a firecracker needs half a second to arm');
  }
  {
    // From the air it is tossed ahead and lands on the stage.
    const { w, fa: tr } = pair('trapper', 'brawler', 0, 9);
    tr.y = 2;
    tr.grounded = false;
    tr.state = 'air';
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 60);
    const mine = w.hazards.find((h) => h.kind === 'mine');
    check(mine && mine.landed && mine.x > tr.x - 0.5, 'in the air the firecracker is tossed ahead and lands');
  }
  // Pháo Hoa Giao Thừa: a rocket ride and a fan of shells that burst below.
  {
    const { w, fa: tr, fb: foe } = pair('trapper', 'brawler', 0, 1.5);
    const y0 = tr.y;
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    let maxY = y0;
    let bursts = 0;
    for (let i = 0; i < 70; i++) {
      step(w, {});
      maxY = Math.max(maxY, tr.y);
      bursts += w.events.filter((e) => e.type === 'burst').length;
    }
    check(maxY > y0 + 4 && bursts === 5, `rockets up (${(maxY - y0).toFixed(1)}) and fires 5 shells (${bursts})`);
    check(foe.damage > 0, 'a shell bursting nearby hits');
  }
  {
    // Super fireworks: 9 shells, and the owner's planted firecrackers go off too.
    const { w, fa: tr, fb: foe } = pair('trapper', 'brawler', 0, 9);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 40);
    foe.x = w.hazards[0].x + 1.2; // near, but not close enough to trigger it
    tr.rage = 100;
    run(w, 1, { a: BTN.UP | BTN.SPECIAL });
    let bursts = 0;
    for (let i = 0; i < 80; i++) {
      step(w, {});
      bursts += w.events.filter((e) => e.type === 'burst').length;
    }
    check(bursts === 9 && !w.hazards.some((h) => h.kind === 'mine') && foe.damage > 0, 'super fireworks: 9 shells, planted firecrackers go off');
  }
  {
    // Spins set off enemy firecrackers harmlessly.
    const { w, fa: tr, fb: br } = pair('trapper', 'brawler', 0, 5);
    run(w, 1, { a: BTN.SPECIAL });
    run(w, 40);
    tr.x = -8;
    br.x = w.hazards[0].x + 1.05; // outside the trigger, inside the spin
    br.facing = -1;
    run(w, 1, { b: BTN.UP | BTN.SPECIAL });
    run(w, 30);
    check(!w.hazards.some((h) => h.kind === 'mine') && w.fighters[1].damage === 0, "Võ sĩ's spin defuses a firecracker without being hurt");
  }
  // Six fighters.
  {
    const w = createWorld({ stage: 'hoi-an', mode: 'stock', stocks: 3, fighters: STYLE_IDS.map((style, i) => ({ id: `p${i}`, style })) });
    check(w.fighters.length === 6 && new Set(w.fighters.map((f) => f.x)).size === 6, 'six fighters start in six different places');
  }
}

// --- ledges, grabs and throws ------------------------------------------------------------------------
{
  const g = STAGES['ha-long'].ground;
  /** A fighter falling just outside the left ledge. */
  const hanging = (style = 'brawler') => {
    const w = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, fighters: [{ id: 'a', style }, { id: 'b', style: 'brawler' }, { id: 'c', style: 'brawler' }] });
    const [a, b, c] = w.fighters;
    b.x = 5;
    c.x = 8;
    Object.assign(a, { x: g.x1 - 0.7, y: g.top - 1.2, vx: 0, vy: -2, grounded: false, state: 'air', jumps: 2, ultUsed: true });
    run(w, 10);
    return { w, a, b, c };
  };
  {
    const { a } = hanging();
    check(a.state === 'ledge' && a.ledgeSide === -1 && a.facing === 1, 'falling past the corner catches the ledge');
    check(a.jumps === 1 && !a.ultUsed && a.invuln > 0, 'the ledge gives back a jump and the ultimate, and a moment of safety');
  }
  {
    const { w, a } = hanging();
    run(w, 1, { a: BTN.RIGHT });
    run(w, 20);
    check(a.grounded && a.state === 'idle' && a.x > g.x1, 'toward the stage climbs up');
  }
  {
    const { w, a } = hanging();
    run(w, 1, { a: BTN.ATTACK });
    check(a.grounded && a.state === 'attack' && a.move?.id === 'getup', 'attack climbs up with a kick');
  }
  {
    const { w, a } = hanging();
    run(w, 1, { a: BTN.JUMP });
    check(a.state === 'air' && a.vy > 10, 'jump leaps off the ledge');
    run(w, 10);
    check(a.state !== 'ledge', 'no catching the ledge again straight away');
  }
  {
    const { w, a } = hanging();
    run(w, 1, { a: BTN.LEFT });
    run(w, 3);
    check(a.state === 'air' && a.y < g.top - 1.6, 'away from the stage lets go');
  }
  {
    const { w, a } = hanging();
    run(w, LEDGE.hangMax + 2);
    check(a.state !== 'ledge', 'after about 4 seconds the fighter lets go by itself');
  }
  {
    // One fighter per ledge.
    const { w, a, b } = hanging();
    Object.assign(b, { x: g.x1 - 0.7, y: g.top - 1.2, vx: 0, vy: -2, grounded: false, state: 'air' });
    run(w, 10);
    check(a.state === 'ledge' && b.state !== 'ledge', 'a taken ledge cannot be caught');
  }
  {
    // A hit knocks the hanger off.
    const { w, a, b } = hanging();
    run(w, 40);
    hit(w, 'b', a, { dmg: 10, angle: 45, base: 8, grow: 0.6, dir: -1 }, a.x, a.y);
    run(w, 1);
    check(a.state === 'hitstun' && a.ledgeSide === null, 'a hit knocks the fighter off the ledge');
    void b;
  }

  const close = (sa = 'brawler', sb = 'brawler') => {
    const w = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, fighters: [{ id: 'a', style: sa }, { id: 'b', style: sb }, { id: 'c', style: 'brawler' }] });
    const [a, b, c] = w.fighters;
    Object.assign(a, { x: 0, facing: 1 });
    Object.assign(b, { x: 0.9, facing: -1 });
    c.x = 9;
    return { w, a, b, c };
  };
  const grab = (w) => {
    run(w, 1, { a: BTN.SHIELD | BTN.ATTACK, b: BTN.SHIELD });
    run(w, 8, { b: BTN.SHIELD });
  };
  {
    const { w, a, b } = close();
    grab(w);
    check(a.state === 'hold' && b.state === 'held' && b.heldBy === 'a', 'shield + attack grabs, right through a shield');
  }
  {
    const { w, a, b } = close('brawler', 'swordsman');
    run(w, 1, { b: BTN.SPECIAL });
    run(w, 2);
    run(w, 1, { a: BTN.SHIELD | BTN.ATTACK });
    run(w, 8);
    check(a.state === 'hold' && b.state === 'held', 'a grab goes through a counter stance');
  }
  {
    const { w, a, b } = close();
    b.x = 3;
    run(w, 1, { a: BTN.SHIELD | BTN.ATTACK });
    run(w, 12);
    check(a.state === 'attack' && a.move?.id === 'grab' && b.state !== 'held', 'a missed grab leaves the grabber open');
  }
  {
    const { w, a, b } = close();
    Object.assign(b, { y: 1.5, grounded: false, state: 'air', vy: 0 });
    run(w, 1, { a: BTN.SHIELD | BTN.ATTACK });
    run(w, 8);
    check(b.state !== 'held', 'fighters in the air cannot be grabbed');
  }
  for (const [key, kind] of [[BTN.RIGHT, 'forward'], [BTN.LEFT, 'back'], [BTN.UP, 'up'], [BTN.DOWN, 'down']]) {
    const { w, a, b } = close();
    b.damage = 60;
    grab(w);
    run(w, 3);
    run(w, 1, { a: key });
    const went = kind === 'forward' ? b.vx > 2 : kind === 'back' ? b.vx < -2 : b.vy > 2;
    check(b.state === 'hitstun' && b.damage > 60 && went, `the ${kind} throw launches the right way`);
  }
  {
    const { w, a, b } = close();
    grab(w);
    run(w, 2);
    run(w, 1, { a: BTN.ATTACK });
    run(w, GRAB.pummelEvery);
    run(w, 1, { a: BTN.ATTACK });
    check(b.state === 'held' && b.damage >= 2 * GRAB.pummel, 'attack while holding knees the victim');
  }
  {
    // Mashing shortens the hold.
    const lasted = (mash) => {
      const { w, a, b } = close();
      grab(w);
      let t = 0;
      while (b.state === 'held' && t < 400) {
        step(w, { b: mash && t % 2 === 0 ? BTN.ATTACK : 0 });
        t++;
      }
      return t;
    };
    const idle = lasted(false);
    const mashing = lasted(true);
    check(mashing < idle * 0.4 && idle >= GRAB.hold - 2, `mashing slips out sooner (${mashing} vs ${idle} ticks)`);
  }
  {
    // A third party's hit frees the victim.
    const { w, a, b } = close();
    grab(w);
    hit(w, 'c', a, { dmg: 8, angle: 45, base: 8, grow: 0.6, dir: 1 }, a.x, a.y);
    check(a.grab === null && b.state !== 'held', 'hitting the holder frees the victim');
  }
}

// --- 2. bot matches ------------------------------------------------------------------------------
let matches = 0;
let totalTicks = 0;
let totalKos = 0;
const bad = (v) => !Number.isFinite(v);
function botMatch({ stage, mode, styles, level, seed, stocks = 3, minutes = 2 }) {
  const random = seeded(seed);
  const fighters = styles.map((style, i) => ({ id: `p${i}`, style }));
  const w = createWorld({ stage, mode, stocks, minutes, fighters, items: seed % 2 === 0, seed });
  const mem = {};
  const tag = `${stage}/${mode}/${styles.join('+')}/${level} seed ${seed}`;
  const trace = [];
  while (!w.over) {
    const inputs = {};
    for (const f of fighters) inputs[f.id] = botInput(w, f.id, (mem[f.id] ??= {}), level, random);
    trace.push(inputs);
    step(w, inputs);
    for (const f of w.fighters) {
      if (bad(f.x) || bad(f.y) || bad(f.vx) || bad(f.vy) || bad(f.damage)) {
        check(false, `${tag}: non-finite numbers at tick ${w.tick}`);
        return null;
      }
      if (f.stocks !== null && f.stocks < 0) check(false, `${tag}: negative stocks`);
      if (f.state !== 'ko' && f.state !== 'out' && f.y < STAGES[stage].blast.bottom - 1) check(false, `${tag}: fighter below the blast zone but alive`);
    }
    if (w.tick > w.limit + 1) {
      check(false, `${tag}: match ran past its limit`);
      break;
    }
  }
  matches++;
  totalTicks += w.tick;
  const ranking = standings(w);
  check(ranking.length === styles.length, `${tag}: everyone is ranked`);
  const kos = w.fighters.reduce((n, f) => n + f.kos, 0);
  const falls = w.fighters.reduce((n, f) => n + f.falls, 0);
  totalKos += falls;
  check(kos <= falls, `${tag}: credited KOs (${kos}) never exceed falls (${falls})`);
  if (mode === 'stock') {
    for (const f of w.fighters) check(f.falls === stocks - f.stocks, `${tag}: falls match lost stocks`);
    const alive = w.fighters.filter((f) => f.state !== 'out');
    check(alive.length <= 1 || w.tick >= w.limit, `${tag}: stock match ends with one standing (or the cap)`);
  }
  return { w, trace };
}

for (const stage of STAGE_IDS) {
  for (const mode of ['stock', 'timed']) {
    for (let n = 2; n <= 4; n++) {
      for (let k = 0; k < STYLE_IDS.length; k++) {
        const styles = Array.from({ length: n }, (_, i) => STYLE_IDS[(k + i) % STYLE_IDS.length]);
        botMatch({ stage, mode, styles, level: SETTING_CHOICES.botLevel[(n + k) % 3], seed: 1000 * n + 17 * k + stage.length, minutes: 2 });
      }
    }
  }
}

// --- balance: every style against every other, one on one ---------------------------------------
{
  const wins = Object.fromEntries(STYLE_IDS.map((x) => [x, 0]));
  const played = { ...wins };
  let seed = 500;
  for (let i = 0; i < STYLE_IDS.length; i++) {
    for (let j = i + 1; j < STYLE_IDS.length; j++) {
      for (const stage of STAGE_IDS) {
        for (let k = 0; k < 3; k++) {
          for (const [a, b] of [[STYLE_IDS[i], STYLE_IDS[j]], [STYLE_IDS[j], STYLE_IDS[i]]]) {
            const random = seeded(seed++);
            const w = createWorld({ stage, mode: 'stock', stocks: 3, fighters: [{ id: 'p0', style: a }, { id: 'p1', style: b }] });
            const mem = { p0: {}, p1: {} };
            while (!w.over) step(w, { p0: botInput(w, 'p0', mem.p0, 'normal', random), p1: botInput(w, 'p1', mem.p1, 'normal', random) });
            const [first, second] = standings(w);
            played[a]++;
            played[b]++;
            if (first.rank !== second.rank) wins[first.id === 'p0' ? a : b]++;
          }
        }
      }
    }
  }
  const rates = STYLE_IDS.map((x) => `${STYLES[x].name} ${Math.round((wins[x] / played[x]) * 100)}%`);
  console.log(`1v1 win rates: ${rates.join(' · ')}`);
  for (const x of STYLE_IDS) {
    const r = wins[x] / played[x];
    check(r >= 0.33 && r <= 0.67, `${STYLES[x].name} wins ${Math.round(r * 100)}% of 1v1 bot matches (should be 33–67%)`);
  }
}

// --- 3. determinism --------------------------------------------------------------------------------
{
  const cfg = { stage: 'ha-long', mode: 'stock', styles: ['brawler', 'ranged', 'heavy'], level: 'hard', seed: 42 };
  const first = botMatch(cfg);
  const second = botMatch(cfg);
  check(first && second && JSON.stringify(first.w) === JSON.stringify(second.w), 'same seed, same match');
  // Replaying the recorded inputs from a mid-match snapshot reproduces the end exactly.
  const fresh = createWorld({ stage: 'ha-long', mode: 'stock', stocks: 3, fighters: cfg.styles.map((style, i) => ({ id: `p${i}`, style })), items: true, seed: 42 });
  first.trace.slice(0, 600).forEach((inp) => step(fresh, inp));
  const snap = JSON.parse(JSON.stringify(fresh));
  first.trace.slice(600).forEach((inp) => step(snap, inp));
  check(JSON.stringify(snap.fighters) === JSON.stringify(first.w.fighters), 'a snapshot plus the same inputs replays to the same result');
}

// --- 4. room engine on a virtual clock ---------------------------------------------------------------
{
  let now = 0;
  let seq = 0;
  let timers = [];
  const realSetTimeout = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const realNow = Date.now;
  globalThis.setTimeout = (fn, ms = 0) => {
    const id = ++seq;
    timers.push({ id, t: now + ms, fn });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timers = timers.filter((x) => x.id !== id);
  };
  Date.now = () => now;
  const advance = (ms) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.t - b.t || a.id - b.id);
      const next = timers[0];
      if (!next || next.t > end) break;
      timers.shift();
      now = next.t;
      next.fn();
    }
    now = end;
  };

  const events = [];
  const engine = new VoDaiEngine({ emit: (e, p, o) => events.push({ e, p, o }), humanTimeouts: true, random: seeded(7) });
  engine.addPlayer({ id: 'h1', name: 'An' });
  engine.addPlayer({ id: 'h2', name: 'Bình' });
  engine.act('h2', 'CONFIGURE', { mode: 'timed' });
  check(engine.state.settings.mode === 'stock', 'only the host configures');
  engine.act('h1', 'CONFIGURE', { mode: 'timed', minutes: 2, stage: 'hoi-an', bogus: 1, stocks: 99 });
  check(engine.state.settings.mode === 'timed' && engine.state.settings.stage === 'hoi-an' && engine.state.settings.stocks === 3, 'settings are sanitised');
  engine.act('h2', 'SET_STYLE', { style: 'heavy' });
  engine.act('h2', 'SET_STYLE', { style: 'wizard' });
  check(engine.player('h2').style === 'heavy', 'players pick their own style');
  engine.act('h1', 'ADD_BOT');
  check(engine.state.players.length === 3 && engine.state.players[2].isBot, 'host adds a bot');
  engine.act('h1', 'START_GAME');
  check(engine.state.phase === 'countdown', 'countdown first');
  advance(3100);
  check(engine.state.phase === 'playing', 'then the fight');
  // h1 sends inputs: walk right. h2 disconnects: a bot fights for them.
  const x0 = engine.world.fighters[0].x;
  for (let i = 1; i <= 30; i++) engine.act('h1', 'INPUT', { seq: i, m: BTN.RIGHT });
  engine.setConnected('h2', false);
  advance(700);
  const snap = events.filter((x) => x.e === 'SNAP').at(-1);
  check(snap?.o?.volatile && snap.p.acks.h1 === 30, `snapshots are volatile and acknowledge inputs (ack ${snap?.p.acks.h1})`);
  check(engine.world.fighters[0].input === BTN.RIGHT && engine.world.fighters[0].x !== x0, 'queued inputs drive the fighter (the last one is held)');
  engine.act('h1', 'INPUT', { seq: 5, m: BTN.LEFT });
  engine.act('h1', 'INPUT', { seq: 'x', m: 1 });
  check(!(engine.queues.get('h1') ?? []).length, 'stale and malformed inputs are ignored');
  const h2moves = engine.world.fighters[1].input !== 0 || events.some((x) => x.e === 'FX');
  check(h2moves, 'the game goes on while a player is away');
  advance(2 * 60 * 1000 + 1000);
  const over = events.find((x) => x.e === 'GAME_OVER');
  check(engine.state.phase === 'ended' && over?.p.reason === 'time' && over.p.ranking.length === 3, 'timed match ends with a ranking');
  engine.close();
  globalThis.setTimeout = realSetTimeout;
  globalThis.clearTimeout = realClear;
  Date.now = realNow;
}

console.log(`${matches} bot matches, ${Math.round(totalTicks / matches / 60)} s on average, ${(totalKos / matches).toFixed(1)} KOs per match`);
console.log(failures.length ? `\n${failures.length} check(s) failed` : 'All checks passed');
process.exit(failures.length ? 1 : 0);
