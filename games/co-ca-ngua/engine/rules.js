// Rules as pure functions: which moves a die allows, and what a move does.
// The engine (engine.js), the bots and the tests all use these.

import { GATE, HORSES, HOME_START, LAST, STABLE, isOnTrack, squareOf } from './board.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export const PLAYER_COLORS = [
  { id: 'red', hex: '#ef4444' },
  { id: 'blue', hex: '#3b82f6' },
  { id: 'green', hex: '#22c55e' },
  { id: 'amber', hex: '#f59e0b' },
  { id: 'purple', hex: '#a855f7' },
  { id: 'teal', hex: '#14b8a6' },
];

/** House rules the host can change in the waiting room. */
export const DEFAULT_RULES = {
  exit: '6', // '6' | '1-6'  which roll brings a horse out of the stable
  jump: false, // may a horse pass over other horses?
  home: 'exact', // 'exact' | 'free'  how horses climb the home column
  dice: 1, // 1 | 2  two dice: each die is its own move; a double rolls again
  reverse: 'off', // 'off' | 'capture' | 'any'  may a horse on the track move backwards?
  captureOnStart: true, // a horse coming out kicks an opponent sitting on its start square
  mode: 'normal', // 'normal' | 'timed'
  minutes: 15, // length of a timed game
};

export const RULE_CHOICES = {
  exit: ['6', '1-6'],
  jump: [false, true],
  home: ['exact', 'free'],
  dice: [1, 2],
  reverse: ['off', 'capture', 'any'],
  captureOnStart: [true, false],
  mode: ['normal', 'timed'],
  minutes: [5, 10, 15, 20, 30],
};

/** Keep only known rules with allowed values; anything else falls back to the current value. */
export function sanitizeRules(input, base = DEFAULT_RULES) {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  for (const [key, allowed] of Object.entries(RULE_CHOICES)) {
    if (key in input && allowed.includes(input[key])) out[key] = input[key];
  }
  return out;
}

/** Extra turns in a row are capped so a lucky streak cannot go on forever. */
export const MAX_EXTRA_TURNS = 3;

export const exitValues = (rules) => (rules.exit === '1-6' ? [1, 6] : [6]);

/**
 * Pity dice: every roll without a 6 raises the player's chance of a 6 on the next roll,
 * and rolling a 6 resets it. `misses` is how many rolls in a row the player went without one.
 */
export const SIX_BASE = 1 / 6;
export const SIX_STEP = 0.05; // +5 points per roll without a 6
export const SIX_MAX = 0.6;

export const sixChance = (misses) => Math.min(SIX_MAX, SIX_BASE + Math.max(0, misses) * SIX_STEP);

/** One die face, 1–6. A 6 comes up with `sixChance(misses)`; the other faces share the rest evenly. */
export function rollDie(random, misses) {
  const p = sixChance(misses);
  const r = random();
  if (r < p) return 6;
  return 1 + Math.min(4, Math.floor(((r - p) / (1 - p)) * 5));
}

/** True when this roll gives another roll: a 6 with one die, a double with two. */
export function earnsExtraTurn(rules, dice) {
  if (rules.dice === 2) return dice.length === 2 && dice[0] === dice[1];
  return dice[0] === 6;
}

/**
 * Who stands on each track square: Map(square → [{ playerId, horse }]).
 * `players` is [{ id, seat }]; `horses` is { [playerId]: progress[] }.
 */
export function occupancy(players, horses) {
  const map = new Map();
  for (const p of players) {
    (horses[p.id] ?? []).forEach((progress, h) => {
      const sq = squareOf(p.seat, progress);
      if (sq === null) return;
      if (!map.has(sq)) map.set(sq, []);
      map.get(sq).push({ playerId: p.id, horse: h });
    });
  }
  return map;
}

/**
 * Every move one die value allows one player.
 * Returns [{ horse, value, dir, from, to, path, capture }] where `path` is the
 * progress of every square stepped on (ending at `to`) and `capture` lists the
 * opponents kicked back to their stables.
 */
export function movesFor({ rules, players, horses, playerId, value }) {
  const me = players.find((p) => p.id === playerId);
  if (!me) return [];
  const mine = horses[playerId];
  const occ = occupancy(players, horses);
  const at = (progress) => occ.get(squareOf(me.seat, progress)) ?? [];
  const ownHomeAt = (progress) => mine.some((p) => p === progress);
  const blocked = (progress) => (isOnTrack(progress) ? at(progress).length > 0 : ownHomeAt(progress));
  const pathClear = (steps) => rules.jump || steps.slice(0, -1).every((p) => !blocked(p));
  const moves = [];

  /** Land on `to` along `steps`: own horse blocks, opponents are captured (only on the track). */
  const land = (horse, dir, from, steps, { mustCapture = false, stackOwn = false } = {}) => {
    const to = steps[steps.length - 1];
    if (!pathClear(steps)) return;
    let capture = [];
    if (isOnTrack(to)) {
      const there = at(to);
      if (there.some((x) => x.playerId === playerId) && !stackOwn) return;
      capture = there.filter((x) => x.playerId !== playerId);
      if (capture.length && from === STABLE && !rules.captureOnStart) return;
    } else if (ownHomeAt(to)) return;
    if (mustCapture && !capture.length) return;
    moves.push({ horse, value, dir, from, to, path: steps, capture });
  };

  mine.forEach((from, horse) => {
    if (from === STABLE) {
      // With two dice a double 6 brings two horses out, so they may share the start square.
      if (exitValues(rules).includes(value)) land(horse, 1, from, [0], { stackOwn: rules.dice === 2 });
      return;
    }

    // Forward.
    if (from < GATE) {
      const to = from + value;
      const limit = rules.home === 'free' ? LAST : GATE;
      if (to <= limit) land(horse, 1, from, range(from + 1, to));
    } else if (from === GATE) {
      // Exact: roll n to reach step n. Free: same, the roll counts the steps.
      const to = GATE + value;
      if (to <= LAST) land(horse, 1, from, range(from + 1, to));
    } else if (from < LAST) {
      if (rules.home === 'exact') {
        // Each step up needs exactly that step's number.
        const nextStep = from - HOME_START + 2;
        if (value === nextStep) land(horse, 1, from, [from + 1]);
      } else if (from + value <= LAST) {
        land(horse, 1, from, range(from + 1, from + value));
      }
    }

    // Backward, on the track only, never behind the horse's own start square.
    if (rules.reverse !== 'off' && isOnTrack(from) && from - value >= 0) {
      land(horse, -1, from, range(from - 1, from - value), { mustCapture: rules.reverse === 'capture' });
    }
  });
  return moves;
}

/** Moves for every unused die. `dice` is [{ value, used }]; each move carries its die index. */
export function legalMoves(ctx, dice) {
  const out = [];
  const seen = new Set();
  dice.forEach((d, die) => {
    if (d.used) return;
    if (seen.has(d.value)) return; // a double: the second die offers the same moves
    seen.add(d.value);
    for (const m of movesFor({ ...ctx, value: d.value })) out.push({ ...m, die });
  });
  return out;
}

/** Apply a move to `horses` in place. Returns the captured horses with where they were. */
export function applyMove(horses, playerId, move) {
  horses[playerId][move.horse] = move.to;
  for (const c of move.capture) horses[c.playerId][c.horse] = STABLE;
  return move.capture;
}

function range(from, to) {
  const out = [];
  if (from <= to) for (let i = from; i <= to; i++) out.push(i);
  else for (let i = from; i >= to; i--) out.push(i);
  return out;
}

/** All four horses on home steps 3–6. */
export const hasWon = (progresses) => progresses.length === HORSES && progresses.every((p) => p >= HOME_START + 2);

