// A greedy bot: score every legal move and take the best.
// Also used to play for humans who run out of time or drop their connection.

import { GATE, HOME_START, STABLE, TRACK_LEN, isOnTrack, squareOf } from './board.js';

/** How many opponent horses could reach `square` with one die (ignoring blocking). */
function threats(ctx, playerId, square) {
  let n = 0;
  for (const p of ctx.players) {
    if (p.id === playerId) continue;
    for (const progress of ctx.horses[p.id]) {
      if (!isOnTrack(progress)) continue;
      const from = squareOf(p.seat, progress);
      const dist = (square - from + TRACK_LEN) % TRACK_LEN;
      if (dist >= 1 && dist <= 6 && progress + dist <= GATE) n++;
    }
  }
  return n;
}

export function scoreMove(ctx, playerId, move, { endgame = false } = {}) {
  const me = ctx.players.find((p) => p.id === playerId);
  let score = 0;
  if (move.capture.length) {
    // Kicking a horse that has come far hurts its owner more.
    for (const c of move.capture) score += 100 + ctx.horses[c.playerId][c.horse];
  }
  if (move.from === STABLE) score += 55;
  if (move.to >= HOME_START) score += (endgame ? 90 : 60) + (move.to - HOME_START) * (endgame ? 12 : 4);
  else if (move.to === GATE) score += 40;
  if (move.dir < 0 && !move.capture.length) score -= 30;
  if (move.dir > 0 && isOnTrack(move.to)) score += (move.to - Math.max(0, move.from)) * 0.8;

  // Safety: leaving a threatened square is good, stopping on one is bad, more so for a horse that has come far.
  const risk = (progress) => 22 + progress * 0.6;
  if (isOnTrack(move.from)) score += risk(move.from) * threats(ctx, playerId, squareOf(me.seat, move.from));
  if (isOnTrack(move.to)) {
    const after = structuredClone(ctx.horses);
    after[playerId][move.horse] = move.to;
    for (const c of move.capture) after[c.playerId][c.horse] = STABLE;
    score -= risk(move.to) * threats({ ...ctx, horses: after }, playerId, squareOf(me.seat, move.to));
  }
  // Clearing your own start square lets the next horse come out.
  if (move.from === 0 && move.dir > 0) score += 6;
  return score;
}

/** Pick a move from `legal` (non-empty). `random` breaks ties. */
export function chooseMove(ctx, playerId, legal, { endgame = false, random = Math.random } = {}) {
  let best = null;
  let bestScore = -Infinity;
  for (const move of legal) {
    const s = scoreMove(ctx, playerId, move, { endgame }) + random() * 3;
    if (s > bestScore) {
      best = move;
      bestScore = s;
    }
  }
  return best;
}
