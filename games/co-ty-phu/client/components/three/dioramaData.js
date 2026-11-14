// Layout of the centre-of-the-board diorama: Vietnam as a tabletop island, north at the far
// edge (-z), the East Sea on the right (+x). Units are world units on the board's centre
// square (about ±5.2). Everything here is plain data so it can be checked without a renderer.

/** Where each landmark stands, keyed by tile id. `ry` turns it, `s` scales it. */
export const CENTER_DIORAMA_PLACEMENTS = {
  0: { x: 1.3, z: -2.6 }, // Cảng Hải Phòng
  1: { x: -2.9, z: -4.4 }, // Hà Giang
  2: { x: -3.5, z: -3.3 }, // Sa Pa
  3: { x: -1.0, z: -4.4 }, // Cao Bằng
  4: { x: 1.3, z: -3.8 }, // Vịnh Hạ Long
  5: { x: -2.4, z: -3.1 }, // Phú Thọ
  6: { x: 0.35, z: -2.4 }, // Hưng Yên
  7: { x: -0.8, z: -1.4 }, // Ninh Bình
  9: { x: -2.7, z: -2.0 }, // Tà Xùa
  10: { x: 0.3, z: -0.5 }, // Vinh
  11: { x: -0.7, z: 0.6 }, // Phong Nha
  12: { x: 1.2, z: -1.3 }, // Bãi Biển Sầm Sơn
  14: { x: 1.1, z: 0.4 }, // Huế
  15: { x: 1.9, z: 1.3 }, // Đà Nẵng
  16: { x: -0.4, z: 1.8 }, // SEA Games
  17: { x: 2.2, z: 2.2 }, // Hội An
  18: { x: 2.1, z: 3.1 }, // Quy Nhơn
  19: { x: 1.8, z: 4.0 }, // Bãi Biển Kỳ Co
  21: { x: 0.9, z: 3.3 }, // Nha Trang
  22: { x: 0.1, z: 2.8 }, // Đà Lạt
  23: { x: 0.7, z: 4.4 }, // Mũi Né
  24: { x: -1.5, z: 2.4 }, // Siêu Metro
  25: { x: -0.4, z: 4.5 }, // Vũng Tàu
  26: { x: -2.1, z: 4.3 }, // Cần Thơ
  27: { x: -4.2, z: 3.9 }, // Bãi Sao Phú Quốc (offshore island)
  29: { x: 0.3, z: -3.7 }, // Ông can
  30: { x: -1.0, z: -3.3 }, // Hà Nội
  31: { x: -1.1, z: 3.6 }, // TP. Hồ Chí Minh
};

/** Coastline of the mainland, [x, z], clockwise from the north-west. Smoothed when drawn. */
export const LAND_OUTLINE = [
  [-4.0, -4.9], [1.5, -4.9], [2.0, -3.7], [1.9, -2.7], [1.6, -1.9], [1.7, -0.9], [2.1, 0.1],
  [2.6, 1.1], [2.9, 2.3], [2.8, 3.3], [2.6, 4.1], [1.6, 4.9], [0.0, 5.0], [-1.3, 5.0],
  [-2.6, 4.7], [-3.2, 3.9], [-2.9, 3.0], [-2.0, 2.3], [-1.3, 1.3], [-1.3, 0.1], [-1.7, -0.9],
  [-2.3, -1.4], [-3.4, -1.7], [-4.3, -2.6], [-4.3, -3.9],
];

/** Phú Quốc, off the south-west coast. */
export const ISLAND = { x: -4.2, z: 3.9, rx: 0.62, rz: 0.85, rot: -0.4 };

/** Rivers: each is a list of [x, z] waypoints and a width at source / mouth. */
export const RIVERS = [
  // Sông Hồng, winding through the delta to the sea beyond Hải Phòng.
  { points: [[-1.95, -4.9], [-1.95, -4.2], [-1.85, -3.2], [-1.4, -2.7], [-0.5, -2.55], [0.6, -3.0], [1.35, -3.2], [2.4, -3.2]], w: [0.08, 0.2] },
  // A distributary heading south-east towards the coast past Thanh Hóa.
  { points: [[-0.5, -2.55], [-0.4, -1.85], [0.7, -1.7], [1.7, -1.95], [2.4, -2.0]], w: [0.07, 0.12] },
  // Mekong and its mouth.
  { points: [[-3.1, 2.9], [-2.0, 3.35], [-1.55, 4.0], [-1.3, 4.9], [-1.2, 5.4]], w: [0.09, 0.22] },
  { points: [[-2.0, 3.35], [-2.6, 4.0], [-2.8, 4.9], [-2.8, 5.4]], w: [0.07, 0.15] },
];

// --- geometry helpers shared by the renderer and the checks ----------------------------
export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
