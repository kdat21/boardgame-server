// Plays many bot-only games on a virtual clock and checks the rules hold:
// horses never stack or vanish, moves follow the path rules, every game ends
// and the final scores add up. Run with `npm test`.
import { GATE, HOME_START, LAST, STABLE, TRACK, cellOf, gateSquare, squareOf, startSquare } from '../board.js';
import { RULE_CHOICES, DEFAULT_RULES, hasWon, legalMoves, movesFor } from '../rules.js';
import { scoreOf } from '../scoring.js';
import { CoCaNguaEngine } from '../engine.js';

let now = 0;
let seq = 0;
let timers = [];
globalThis.setTimeout = (fn, ms = 0) => {
  const id = ++seq;
  timers.push({ id, t: now + ms, fn });
  return id;
};
globalThis.clearTimeout = (id) => {
  timers = timers.filter((x) => x.id !== id);
};
Date.now = () => now;

const failures = [];
const fail = (msg) => {
  if (failures.length < 25) console.log('  FAIL', msg);
  failures.push(msg);
};
const check = (ok, msg) => {
  if (!ok) fail(msg);
};

// --- board geometry ---------------------------------------------------------------
{
  const key = ([r, c]) => `${r},${c}`;
  check(TRACK.length === 56 && new Set(TRACK.map(key)).size === 56, 'track has 56 distinct squares');
  TRACK.forEach((cell, i) => {
    const next = TRACK[(i + 1) % 56];
    check(Math.abs(cell[0] - next[0]) + Math.abs(cell[1] - next[1]) === 1, `track squares ${i} and ${i + 1} are neighbours`);
  });
  const expect = { 0: [0, 6], 14: [8, 0], 28: [14, 8], 42: [6, 14] };
  for (const [seat, sq] of [[0, 0], [1, 14], [2, 28], [3, 42]]) check(startSquare(seat) === sq && key(TRACK[sq]) === key(expect[sq]), `seat ${seat} starts at ${expect[sq]}`);
  const gates = [[0, 7], [7, 0], [14, 7], [7, 14]];
  gates.forEach((g, seat) => check(key(TRACK[gateSquare(seat)]) === key(g), `seat ${seat} gate is ${g}`));
  check(key(cellOf(0, HOME_START)) === '1,7' && key(cellOf(0, LAST)) === '6,7', 'seat 0 home column runs down column 7');
  check(key(cellOf(1, HOME_START)) === '7,1' && key(cellOf(3, HOME_START)) === '7,13' && key(cellOf(2, HOME_START)) === '13,7', 'home columns of other seats');
}

// --- hand-made positions --------------------------------------------------------------
{
  const players = [{ id: 'a', seat: 0 }, { id: 'b', seat: 2 }];
  const at = (horses, value, rules = {}) => movesFor({ rules: { ...DEFAULT_RULES, ...rules }, players, horses, playerId: 'a', value });
  const H = (a, b) => ({ a, b });
  const S = STABLE;

  check(at(H([S, S, S, S], [S, S, S, S]), 5).length === 0, 'no exit without a 6');
  check(at(H([S, S, S, S], [S, S, S, S]), 6).length === 4, 'a 6 brings any horse out');
  check(at(H([S, S, S, S], [S, S, S, S]), 1, { exit: '1-6' }).length === 4, 'exit on 1 when allowed');
  check(at(H([0, S, S, S], [S, S, S, S]), 6).filter((m) => m.from === S).length === 0, 'own horse on start blocks an exit (one die)');
  check(at(H([0, S, S, S], [S, S, S, S]), 6, { dice: 2 }).filter((m) => m.from === S).length === 3, 'two dice: a second horse may join on the start square');
  // b's horse at its progress 28 sits on track square 56 % 56 = 0: a's start.
  const kick = at(H([S, S, S, S], [28, S, S, S]), 6);
  check(kick.length === 4 && kick[0].capture.length === 1, 'coming out kicks an opponent on the start square');
  check(at(H([S, S, S, S], [28, S, S, S]), 6, { captureOnStart: false }).length === 0, 'without captureOnStart, an opponent on the start blocks');

  // a at 3; b sitting on a's square 5 (b progress 33) blocks passing.
  check(at(H([3, S, S, S], [33, S, S, S]), 4).length === 0, 'cannot jump over a horse');
  check(at(H([3, S, S, S], [33, S, S, S]), 4, { jump: true }).length === 1, 'jumping allowed by setting');
  const cap = at(H([3, S, S, S], [33, S, S, S]), 2);
  check(cap.length === 1 && cap[0].capture[0]?.playerId === 'b', 'landing exactly captures');
  check(at(H([3, 4, S, S], [S, S, S, S]), 1).filter((m) => m.horse === 0).length === 0, 'cannot land on own horse');

  check(at(H([50, S, S, S], [S, S, S, S]), 6).filter((m) => m.horse === 0).length === 0, 'cannot run past the gate (exact)');
  check(at(H([50, S, S, S], [S, S, S, S]), 5)[0]?.to === GATE, 'stops exactly on the gate');
  check(at(H([GATE, S, S, S], [S, S, S, S]), 4)[0]?.to === HOME_START + 3, 'from the gate, roll 4 reaches step 4');
  check(at(H([HOME_START + 2, S, S, S], [S, S, S, S]), 4)[0]?.to === HOME_START + 3, 'step 3 → 4 needs a 4');
  check(at(H([HOME_START + 2, S, S, S], [S, S, S, S]), 1).length === 0, 'step 3 cannot move with a 1 (exact)');
  check(at(H([HOME_START + 2, S, S, S], [S, S, S, S]), 2, { home: 'free' })[0]?.to === HOME_START + 4, 'free climb moves by the roll');
  check(at(H([50, S, S, S], [S, S, S, S]), 6, { home: 'free' })[0]?.to === HOME_START, 'free climb runs from the track into the home column');
  check(at(H([GATE, HOME_START + 1, S, S], [S, S, S, S]), 4).filter((m) => m.horse === 0).length === 0, 'cannot jump a horse in the home column');

  // Reverse: b's horse 2 squares behind a's horse (a at 10 = square 10; b at progress 36 = square 8).
  check(at(H([10, S, S, S], [36, S, S, S]), 2).filter((m) => m.dir < 0).length === 0, 'no reverse by default');
  const back = at(H([10, S, S, S], [36, S, S, S]), 2, { reverse: 'capture' }).filter((m) => m.dir < 0);
  check(back.length === 1 && back[0].to === 8 && back[0].capture.length === 1, 'reverse capture kicks a horse behind');
  check(at(H([10, S, S, S], [36, S, S, S]), 3, { reverse: 'capture' }).filter((m) => m.dir < 0).length === 0, 'reverse capture only when it captures');
  check(at(H([10, S, S, S], [36, S, S, S]), 1, { reverse: 'any' }).filter((m) => m.dir < 0).length === 1, 'reverse any');
  check(at(H([2, S, S, S], [S, S, S, S]), 3, { reverse: 'any' }).filter((m) => m.dir < 0).length === 0, 'never behind the own start square');

  const dbl = legalMoves({ rules: { ...DEFAULT_RULES, dice: 2 }, players, horses: H([S, S, S, S], [S, S, S, S]), playerId: 'a' }, [{ value: 6, used: false }, { value: 6, used: false }]);
  check(dbl.length === 4, 'a double offers each move once');
  check(hasWon([58, 59, 60, 61]) && !hasWon([57, 59, 60, 61]), 'win: four horses on steps 3–6');
  const sc = scoreOf([61, 57, 10, S]);
  check(sc.home === 8 && sc.track === 10, 'score: home steps then track progress');
}

// --- full games -----------------------------------------------------------------------
const reasons = {};
let games = 0;
let totalRolls = 0;

function runGame(rules, nPlayers, gameNo) {
  timers = [];
  now = 0;
  const withHuman = gameNo % 4 === 0;
  let shadow = null;
  let engine;
  let over = null;
  const emit = (event, p) => {
    if (event === 'START_GAME') shadow = structuredClone(p.state.horses);
    if (event === 'GAME_OVER') over = p;
    if (event !== 'MOVED') return;
    const s = engine.state;
    const me = s.players.find((x) => x.id === p.playerId);
    const tag = `${JSON.stringify(rules)}/${nPlayers} #${gameNo}`;
    if (shadow[p.playerId][p.horse] !== p.from) fail(`${tag}: MOVED from ${p.from} but horse was at ${shadow[p.playerId][p.horse]}`);
    if (!rules.jump) {
      for (const step of p.path.slice(0, -1)) {
        const sq = squareOf(me.seat, step);
        const busy =
          sq === null
            ? shadow[p.playerId].includes(step)
            : s.players.some((o) => shadow[o.id].some((pr) => squareOf(o.seat, pr) === sq));
        if (busy) fail(`${tag}: jumped over a horse at progress ${step}`);
      }
    }
    if (p.to < 0 || p.to > LAST || (p.dir < 0 && p.to < 0)) fail(`${tag}: bad target ${p.to}`);
    for (const c of p.capture) {
      if (shadow[c.playerId][c.horse] !== c.from) fail(`${tag}: captured horse was not where reported`);
      shadow[c.playerId][c.horse] = STABLE;
    }
    shadow[p.playerId][p.horse] = p.to;
  };
  engine = new CoCaNguaEngine({ emit, humanTimeouts: withHuman, random: Math.random });
  for (let i = 0; i < nPlayers; i++) engine.addPlayer({ id: `p${i}`, name: `P${i}`, isBot: i > 0 || !withHuman });
  if (!withHuman) engine.state.hostId = 'p0';
  engine.configure('p0', rules);
  engine.start('p0');
  const tag = `${JSON.stringify(rules)}/${nPlayers} #${gameNo}`;
  if (engine.state.phase !== 'playing') return fail(`${tag}: did not start`);

  let steps = 0;
  while (engine.state.phase === 'playing' && steps++ < 2_000_000) {
    if (!timers.length) {
      fail(`${tag}: stalled at stage ${engine.state.turn.stage}`);
      break;
    }
    timers.sort((a, b) => a.t - b.t || a.id - b.id);
    const ev = timers.shift();
    now = ev.t;
    ev.fn();

    const s = engine.state;
    // Horses never share a square, except a player's own start square with two dice.
    const seen = new Map();
    for (const p of s.players) {
      const hs = s.horses[p.id];
      if (JSON.stringify(hs) !== JSON.stringify(shadow[p.id])) {
        fail(`${tag}: state and replayed moves disagree for ${p.id}`);
        return;
      }
      const home = hs.filter((x) => x >= HOME_START);
      if (new Set(home).size !== home.length) fail(`${tag}: two horses on one home step`);
      hs.forEach((pr) => {
        if (pr < STABLE || pr > LAST) fail(`${tag}: progress out of range ${pr}`);
        const sq = squareOf(p.seat, pr);
        if (sq === null) return;
        const other = seen.get(sq);
        if (other && !(other === p.id && rules.dice === 2 && pr === 0)) fail(`${tag}: two horses on square ${sq}`);
        seen.set(sq, p.id);
      });
    }
  }
  const s = engine.state;
  games++;
  totalRolls += s.rolls;
  if (s.phase !== 'ended') return fail(`${tag}: game did not finish`);
  reasons[s.reason] = (reasons[s.reason] ?? 0) + 1;
  check(over && over.ranking.length === nPlayers, `${tag}: GAME_OVER carries every player`);
  for (const row of s.ranking) {
    const sc = scoreOf(s.horses[row.playerId]);
    check(sc.home === row.home && sc.track === row.track, `${tag}: ranking scores add up`);
  }
  if (s.reason === 'finished') check(hasWon(s.horses[s.winnerId]) && s.ranking[0].playerId === s.winnerId, `${tag}: winner has four horses on steps 3–6`);
  if (s.reason === 'time') check(rules.mode === 'timed', `${tag}: only timed games end on time`);
  if (rules.mode !== 'timed') check(s.reason !== 'time', `${tag}: a normal game never ends on time`);
  engine.close();
}

const t0 = process.hrtime.bigint();
// The default rules get the most games; every combination of house rules gets a few.
for (let i = 0; i < 1200; i++) runGame({ ...DEFAULT_RULES }, 2 + (i % 3), i);
const keys = Object.keys(RULE_CHOICES).filter((k) => k !== 'minutes');
const combos = keys.reduce((acc, k) => acc.flatMap((r) => RULE_CHOICES[k].map((v) => ({ ...r, [k]: v }))), [{}]);
let n = 0;
for (const combo of combos) for (let i = 0; i < 6; i++) runGame({ ...combo, minutes: 5 }, 2 + (n % 3), n++);

// The roll cap is a safety net; it should almost never be what ends a game.
check((reasons.limit ?? 0) <= games * 0.01, `too many games hit the roll cap (${reasons.limit})`);
const secs = Number(process.hrtime.bigint() - t0) / 1e9;
console.log(`${games} games (${combos.length} rule combinations), ${Math.round(totalRolls / games)} rolls per game on average, ${secs.toFixed(1)}s`);
console.log('endings:', reasons);
console.log(failures.length ? `\n${failures.length} check(s) failed` : 'All checks passed');
process.exit(failures.length ? 1 : 0);
