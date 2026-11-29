// Points, used to rank everyone at the end (and to decide a timed game).
//   home  = sum of the home-column step numbers of the player's horses (step 6 is worth 6); counts first
//   track = sum of the progress (0–55) of the player's horses still on the track; breaks ties

import { homeStep, isOnTrack } from './board.js';

export function scoreOf(progresses = []) {
  let home = 0;
  let track = 0;
  for (const p of progresses) {
    if (isOnTrack(p)) track += p;
    else home += homeStep(p);
  }
  return { home, track };
}

/** Compare two scores: negative when `a` ranks ahead of `b`. */
export const compareScores = (a, b) => b.home - a.home || b.track - a.track;

/**
 * Final standings: [{ playerId, home, track, rank, winner }], best first.
 * `winnerId` (who brought all horses home, if anyone) is placed first. Equal scores share a rank.
 */
export function rankPlayers(players, horses, winnerId = null) {
  const rows = players.map((p) => ({ playerId: p.id, ...scoreOf(horses[p.id]), winner: p.id === winnerId }));
  rows.sort((a, b) => Number(b.winner) - Number(a.winner) || compareScores(a, b));
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    row.rank = prev && !row.winner && !prev.winner && compareScores(prev, row) === 0 ? prev.rank : i + 1;
  });
  return rows;
}
