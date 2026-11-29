// Board geometry for Cờ Cá Ngựa, on a 15 × 15 grid of cells (row, col), row 0 at the top.
//
//      0 1 2 3 4 5 6 7 8 9 ...14
//  r0  A A A A A A ▼ ◎ o D D D D D D     ▼▶▲◀  start square of each seat
//  r1  A A A A A A o 1 o D D D D D D     ◎     gate: last track square before the home column
//  ..              o 2..5 o              1–6   home column steps
//  r6  o o o o o o o 6 o o o o o o ◀     A–D   stables in the corners
//  r7  ◎ 1 2 3 4 5 6 ✦ 6 5 4 3 2 1 ◎     ✦     centre (decoration)
//  r8  ▶ o o o o o o 6 o o o o o o o
//  ..              o 5..2 o
//  r13 B B B B B B o 1 o C C C C C C
//  r14 B B B B B B o ◎ ▲ C C C C C C
//
// Seats: 0 top, 1 left, 2 bottom, 3 right. Horses run counter-clockwise on
// screen and turns go in the same order (0 → 1 → 2 → 3). The track has 56
// squares, 14 per quarter; each quarter is seat 0's quarter turned 90°.
//
// A horse is one number, its progress along its own path:
//   -1        in the stable
//   0 … 55    on the track, counted from its own start square (55 is its gate)
//   56 … 61   home column steps 1 … 6

export const GRID = 15;
export const SEATS = 4;
export const HORSES = 4;
export const QUARTER_LEN = 14;
export const TRACK_LEN = 56;
export const HOME_LEN = 6;
export const STABLE = -1;
export const GATE = TRACK_LEN - 1; // 55
export const HOME_START = TRACK_LEN; // progress of home step 1
export const LAST = HOME_START + HOME_LEN - 1; // 61, home step 6

/** Turn a cell a quarter counter-clockwise around the board centre; `n` times. Works on fractional cells too. */
export function rotate([r, c], n = 1) {
  let cell = [r, c];
  for (let i = 0; i < ((n % 4) + 4) % 4; i++) cell = [GRID - 1 - cell[1], cell[0]];
  return cell;
}

const QUARTER = [
  [0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0],
];

/** TRACK[i] is the cell of track square i. Square 0 is seat 0's start. */
export const TRACK = Array.from({ length: SEATS }, (_, s) => QUARTER.map((cell) => rotate(cell, s))).flat();

/** HOME[seat][k] is the cell of home step k + 1. */
export const HOME = Array.from({ length: SEATS }, (_, s) => Array.from({ length: HOME_LEN }, (_, k) => rotate([k + 1, 7], s)));

/** STABLE_SLOTS[seat][h] is where horse h waits in its stable (fractional cells, inside the corner square). */
export const STABLE_SLOTS = Array.from({ length: SEATS }, (_, s) =>
  [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]].map((cell) => rotate(cell, s)),
);

/** Centre of each seat's 6 × 6 corner stable. */
export const STABLE_CENTER = Array.from({ length: SEATS }, (_, s) => rotate([2.5, 2.5], s));

export const CENTER = [7, 7];

/** Which seats are used for a given number of players: two players sit opposite each other. */
export const SEATING = { 1: [0], 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

export const startSquare = (seat) => seat * QUARTER_LEN;
export const gateSquare = (seat) => (seat * QUARTER_LEN + GATE) % TRACK_LEN;

/** Track square under a horse with this progress, or null when it is in the stable or the home column. */
export function squareOf(seat, progress) {
  if (progress < 0 || progress > GATE) return null;
  return (seat * QUARTER_LEN + progress) % TRACK_LEN;
}

export const isOnTrack = (progress) => progress >= 0 && progress <= GATE;
export const isHome = (progress) => progress >= HOME_START;
/** Home step 1–6, or 0 when not in the home column. */
export const homeStep = (progress) => (progress >= HOME_START ? progress - HOME_START + 1 : 0);

/** Cell (row, col) of a horse, for drawing. */
export function cellOf(seat, progress, horse = 0) {
  if (progress < 0) return STABLE_SLOTS[seat][horse];
  if (progress <= GATE) return TRACK[squareOf(seat, progress)];
  return HOME[seat][progress - HOME_START];
}

/** Every cell's role, for drawing the board: { r, c, kind, seat, index }. */
export function boardCells() {
  const cells = [];
  TRACK.forEach(([r, c], i) => {
    const seat = Math.floor(i / QUARTER_LEN);
    const local = i % QUARTER_LEN;
    // The gate square belongs (in colour) to the seat whose home column it opens.
    const kind = local === 0 ? 'start' : local === QUARTER_LEN - 1 ? 'gate' : 'track';
    const owner = kind === 'gate' ? (seat + 1) % SEATS : seat;
    cells.push({ r, c, kind, seat: owner, index: i });
  });
  HOME.forEach((steps, seat) => steps.forEach(([r, c], k) => cells.push({ r, c, kind: 'home', seat, index: k + 1 })));
  return cells;
}
