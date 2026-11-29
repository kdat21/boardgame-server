// Game data for Võ Đài Hỗn Chiến: inputs, fighting styles, moves and stages.
// Units: 1 = about half a fighter's height; y points up; time in ticks (60 per second).

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** A controller is a bitmask of these buttons. */
export const BTN = {
  LEFT: 1,
  RIGHT: 2,
  UP: 4, // also jumps when pressed
  DOWN: 8,
  JUMP: 16,
  ATTACK: 32,
  SPECIAL: 64,
  SHIELD: 128,
};
export const ALL_BUTTONS = 255;

export const PLAYER_COLORS = [
  { id: 'red', hex: '#ef4444' },
  { id: 'blue', hex: '#3b82f6' },
  { id: 'green', hex: '#22c55e' },
  { id: 'amber', hex: '#f59e0b' },
  { id: 'purple', hex: '#a855f7' },
  { id: 'teal', hex: '#14b8a6' },
];

// --- fighting styles -------------------------------------------------------------------
// The lobby figure is cosmetic; the style decides how a fighter moves and what its special does.
export const STYLES = {
  brawler: {
    name: 'Võ sĩ',
    blurb: 'Cân bằng, dễ chơi, mạnh ở mọi khoảng cách gần.',
    specialName: 'Mãnh Hổ Quyền', specialBlurb: 'Lao tới tung cú đấm mạnh, hất văng đối thủ phía trước.',
    ult: 'dragon', ultName: 'Long Quyền Thăng Thiên', ultBlurb: 'Xoáy thẳng lên trời, đánh cả trước lẫn sau, phá cầu năng lượng.',
    walk: 7.5, air: 6.5, accel: 70, airAccel: 32, jump: 14.5, airJump: 12.5, gravity: 38, fall: 15, fastFall: 22,
    weight: 0.97, jumps: 2, rise: 16, power: 0.92, w: 0.9, h: 1.6, special: 'lunge',
  },
  speedster: {
    name: 'Lốc xoáy',
    blurb: 'Nhanh nhất, nhảy ba lần, nhưng nhẹ ký nên dễ bị hất văng.',
    specialName: 'Phong Ảnh Bộ', specialBlurb: 'Lướt vụt về phía trước, xuyên qua đối thủ, không thể bị đánh trúng khi lướt.',
    ult: 'tornado', ultName: 'Vũ Điệu Lốc Xoáy', ultBlurb: 'Hóa lốc xoáy, hút đối thủ vào rồi hất văng ra.',
    walk: 10, air: 8.2, accel: 90, airAccel: 40, jump: 15, airJump: 13, gravity: 42, fall: 16, fastFall: 24,
    weight: 0.96, jumps: 3, rise: 17, power: 0.98, w: 0.85, h: 1.55, special: 'dash',
  },
  heavy: {
    name: 'Lực sĩ',
    blurb: 'Chậm, đánh rất đau, rất khó bị hất văng.',
    specialName: 'Địa Chấn', specialBlurb: 'Nện mạnh xuống đất, đánh văng cả hai bên. Trên không thì lao thẳng xuống.',
    ult: 'meteor', ultName: 'Thiên Thạch Giáng Thế', ultBlurb: 'Nhảy vọt không bị hất văng, rồi lao xuống như thiên thạch.',
    walk: 5.8, air: 5.2, accel: 50, airAccel: 24, jump: 13.5, airJump: 11.5, gravity: 36, fall: 14, fastFall: 20,
    weight: 1.12, jumps: 2, rise: 14.5, power: 1.03, w: 1.05, h: 1.75, special: 'slam',
  },
  ranged: {
    name: 'Pháp sư',
    blurb: 'Giữ khoảng cách, quấy rối từ xa.',
    specialName: 'Cầu Năng Lượng', specialBlurb: 'Bắn quả cầu bay thẳng về phía trước (tối đa 2 quả cùng lúc).',
    ult: 'lightning', ultName: 'Lôi Thần Giáng', ultBlurb: 'Gọi sét đánh xuống phía trước, làm tê liệt đối thủ.',
    walk: 7, air: 6.8, accel: 65, airAccel: 32, jump: 14.5, airJump: 12.5, gravity: 37, fall: 15, fastFall: 22,
    weight: 1, jumps: 2, rise: 16.5, power: 1, w: 0.9, h: 1.6, special: 'orb',
  },
  swordsman: {
    name: 'Kiếm khách',
    blurb: 'Đòn đánh với xa hơn mọi người, chuyên bắt bài và phản đòn.',
    specialName: 'Thế Thủ', specialBlurb: 'Thủ thế trong chớp mắt: nếu bị đánh cận chiến lúc đó, tự động chém trả cực mạnh; cầu năng lượng bị dội ngược lại. Thủ hụt thì để lộ sơ hở một lúc.',
    ult: 'blade', ultName: 'Nhất Kiếm Đoạn Không', ultBlurb: 'Lướt chém một đường dài (trên không: chéo lên, cũng là cách bay về võ đài); ai trên đường chém bị khựng lại rồi trúng vết chém hất văng.',
    walk: 7.8, air: 6.8, accel: 70, airAccel: 32, jump: 14.5, airJump: 12.5, gravity: 38, fall: 15, fastFall: 22,
    weight: 1, jumps: 2, rise: 16, power: 1.1, w: 0.9, h: 1.65, special: 'counter', reach: 1.4,
  },
  trapper: {
    name: 'Pháo thủ',
    blurb: 'Gài pháo khống chế võ đài, mạnh từ xa nhưng yếu khi bị áp sát.',
    specialName: 'Đặt Pháo', specialBlurb: 'Gài một bánh pháo dưới chân (trên không: ném ra trước). Sau nửa giây pháo sẵn sàng, nổ tung khi đối thủ đến gần. Tối đa 2 bánh; đối thủ chỉ thấy pháo mờ.',
    ult: 'fireworks', ultName: 'Pháo Hoa Giao Thừa', ultBlurb: 'Phóng vút lên trời như pháo thăng thiên (cũng là cách bay về võ đài), bắn 5 quả pháo hoa xòe xuống quanh mình.',
    walk: 7.2, air: 6.8, accel: 65, airAccel: 32, jump: 14.5, airJump: 12.5, gravity: 37, fall: 15, fastFall: 22,
    weight: 0.92, jumps: 2, rise: 16, power: 0.85, w: 0.9, h: 1.6, special: 'plant',
  },
};
export const STYLE_IDS = Object.keys(STYLES);

// --- moves -------------------------------------------------------------------------------
// Frames: startup (s), active (a), recovery (r). The hitbox is centred at (x forward, y up)
// from the fighter's feet, size w × h. Knockback speed = (base + grow × damage × 0.15) / weight,
// launched at `angle` degrees above the forward direction. `both` hits on either side.
export const MOVES = {
  jab1: { s: 3, a: 3, r: 7, box: { x: 0.75, y: 1.0, w: 0.8, h: 0.5 }, dmg: 3, angle: 20, base: 2.5, grow: 0.1, chain: 'jab2' },
  jab2: { s: 3, a: 3, r: 7, box: { x: 0.75, y: 1.0, w: 0.8, h: 0.5 }, dmg: 3, angle: 20, base: 2.5, grow: 0.1, chain: 'jab3' },
  jab3: { s: 4, a: 3, r: 14, box: { x: 0.8, y: 1.0, w: 1.0, h: 0.6 }, dmg: 5, angle: 35, base: 7, grow: 0.55 },
  side: { s: 9, a: 4, r: 18, box: { x: 0.95, y: 0.9, w: 1.2, h: 0.6 }, dmg: 12, angle: 38, base: 9, grow: 1.05, lunge: 3 },
  up: { s: 6, a: 6, r: 15, box: { x: 0.2, y: 1.9, w: 1.2, h: 0.9 }, dmg: 10, angle: 88, base: 9, grow: 0.95 },
  down: { s: 6, a: 4, r: 16, box: { x: 0, y: 0.3, w: 2.4, h: 0.5 }, dmg: 9, angle: 25, base: 8, grow: 0.8, both: true },
  nair: { s: 4, a: 8, r: 10, box: { x: 0, y: 0.8, w: 1.6, h: 1.6 }, dmg: 8, angle: 45, base: 6, grow: 0.7, both: true, air: true },
  fair: { s: 6, a: 4, r: 12, box: { x: 0.85, y: 0.8, w: 1.0, h: 0.8 }, dmg: 10, angle: 40, base: 8, grow: 0.9, air: true },
  uair: { s: 5, a: 5, r: 10, box: { x: 0, y: 1.9, w: 1.3, h: 0.7 }, dmg: 9, angle: 80, base: 7, grow: 0.85, air: true },
  dair: { s: 8, a: 5, r: 14, box: { x: 0, y: -0.1, w: 0.9, h: 0.7 }, dmg: 11, angle: -70, base: 6, grow: 0.8, air: true },
  // Neutral / side specials, one per style.
  lunge: { s: 8, a: 8, r: 18, box: { x: 0.7, y: 1.0, w: 1.0, h: 0.8 }, dmg: 11, angle: 38, base: 8.5, grow: 0.85, selfVx: 14, special: true },
  dash: { s: 4, a: 10, r: 10, box: { x: 0, y: 0.8, w: 1.2, h: 1.4 }, dmg: 7, angle: 45, base: 8, grow: 0.8, selfVx: 20, intangible: true, special: true },
  slam: { s: 14, a: 5, r: 22, box: { x: 0, y: 0.4, w: 3.2, h: 0.8 }, dmg: 15, angle: 55, base: 11, grow: 1.0, both: true, airVy: -20, special: true },
  orb: { s: 10, a: 1, r: 16, projectile: { vx: 13, life: 70, r: 0.35, y: 1.0, dmg: 8, angle: 30, base: 6, grow: 0.55 }, special: true },
};
export const MAX_ORBS = 2;
// Kiếm khách's K: a counter stance. Pháo thủ's K: plant a firecracker.
MOVES.counter = { s: 2, a: 20, r: 22, special: true, counter: true };
MOVES.riposte = { s: 0, a: 0, r: 14, special: true }; // the cut back after a successful counter (its hit is dealt at once)
MOVES.plant = { s: 6, a: 1, r: 12, special: true, plant: true };
export const MAX_MINES = 2;
export const MINE = { arm: 30, life: 20 * TICK_RATE, trigger: 0.95, radius: 1.7, dmg: 9, angle: 80, base: 8, grow: 0.75 };

// --- ultimates (W + K) ---------------------------------------------------------------------------
// One per style; the moves themselves live in ./ultimates.js. Usable once per jump and after a
// cooldown, except off the stage: there it is the way back and always works.
// The Nộ (rage) meter fills slowly by itself and faster from dealing and taking damage. When it is
// full, W + K fires the super version (bigger, stronger) and empties the meter.
export const RAGE_MAX = 100;
export const RAGE_PASSIVE = 0.3 / TICK_RATE; // per tick: about 5½ minutes to fill from time alone
export const RAGE_DEAL = 0.1; // per % of damage dealt
export const RAGE_TAKE = 0.13; // per % of damage taken: a comeback for whoever is losing
// Tuned with bot matches (see test/sim.js): in an active fight the meter fills in about 75–90 s.
export const ULT_COOLDOWN = 6 * TICK_RATE; // before the ultimate can be used again (ignored off the stage)
export const SUPER_POWER = 1.4; // super version: damage and knockback
export const SUPER_SIZE = 1.35; // super version: hit areas
export const STUN_IMMUNE = 60; // after a stun wears off, no new stun for this long

// --- ledges, grabs and throws (see ./grapple.js) ---------------------------------------------------
export const LEDGE = {
  hangMax: 4 * TICK_RATE, // let go by itself after this long
  invuln: 30, // untouchable for a moment after catching the ledge
  regrab: 36, // after leaving a ledge, no catching one again for this long
  climb: 14, // ticks to climb up
};
export const GRAB = {
  hold: 90, // ticks a grab lasts before the victim slips out (more when they are badly hurt)
  perDamage: 0.4, // extra hold ticks per % of the victim's damage
  maxHold: 180,
  mash: 8, // each button the victim presses shortens the hold by this much
  pummel: 2.5, // damage of a knee while holding
  pummelEvery: 14,
};
MOVES.grab = { s: 6, a: 4, r: 24, box: { x: 0.75, y: 0.9, w: 0.9, h: 1.1 }, grab: true };
MOVES.getup = { s: 6, a: 4, r: 14, box: { x: 0.7, y: 0.6, w: 1.4, h: 0.7 }, dmg: 6, angle: 35, base: 7, grow: 0.4 };
MOVES.throw = { s: 0, a: 0, r: 16 }; // the thrower's follow-through (the throw itself lands at once)
/** Throws, by direction: forward, back (the thrower turns around), up, down. */
export const THROWS = {
  forward: { dmg: 8, angle: 40, base: 8, grow: 0.9 },
  back: { dmg: 9, angle: 45, base: 9, grow: 1.0 },
  up: { dmg: 7, angle: 88, base: 9, grow: 0.85 },
  down: { dmg: 6, angle: 70, base: 5, grow: 0.45 },
};

export const SHIELD_MAX = 50;
export const SHIELD_REGEN = 10 / TICK_RATE;
export const ROLL_TICKS = 18;
export const ROLL_SPEED = 13;
export const DIZZY_TICKS = 120;
export const RESPAWN_TICKS = 90;
export const RESPAWN_INVULN = 120;
export const KO_CREDIT_TICKS = 8 * TICK_RATE; // a fall counts as a KO for whoever hit you this recently

// --- items ---------------------------------------------------------------------------------------
// Pick-ups that appear on the stage (host can turn them off). Walk over one to take it.
export const ITEMS = {
  heal: { name: 'Bánh chưng', heal: 40 },
  power: { name: 'Rượu sâm', ticks: 8 * TICK_RATE, mult: 1.35 },
};
export const ITEM_EVERY = 14 * TICK_RATE;
export const ITEM_LIFE = 12 * TICK_RATE;
export const MAX_ITEMS = 2;

// --- stages --------------------------------------------------------------------------------
// `ground` is the solid main block (top at y = 0); `platforms` are thin, jump-through ledges.
export const STAGES = {
  'ha-long': {
    name: 'Vịnh Hạ Long',
    ground: { x1: -13, x2: 13, top: 0, bottom: -3 },
    platforms: [
      { x1: -8, x2: -3, y: 2.4 },
      { x1: 3, x2: 8, y: 2.4 },
      { x1: -2.5, x2: 2.5, y: 4.8 },
    ],
    blast: { left: -26, right: 26, bottom: -12, top: 17 },
    spawns: [-9, 9, -3.5, 3.5, -11.5, 11.5],
    sky: ['#9fd6e8', '#e8f4ef'],
  },
  'hoi-an': {
    name: 'Phố cổ Hội An',
    ground: { x1: -14, x2: 14, top: 0, bottom: -2.5 },
    platforms: [
      { x1: -11.2, x2: -6.3, y: 2.4 },
      { x1: 6.3, x2: 11.2, y: 2.4 },
      { x1: -3.5, x2: 3.5, y: 4.4 },
    ],
    blast: { left: -27, right: 27, bottom: -12, top: 17 },
    spawns: [-9.8, 9.8, -3.5, 3.5, -12.5, 12.5],
    sky: ['#2b1d4a', '#d9845a'],
  },
  'ruong-bac-thang': {
    name: 'Ruộng bậc thang',
    ground: { x1: -10, x2: 10, top: 0, bottom: -3.5 },
    platforms: [
      { x1: -15.5, x2: -11.3, y: -1.6 },
      { x1: 11.3, x2: 15.5, y: -1.6 },
      { x1: -3.5, x2: 3.5, y: 2.6 },
    ],
    blast: { left: -28, right: 28, bottom: -13, top: 17 },
    spawns: [-7, 7, -13.4, 13.4, -2.5, 2.5],
    sky: ['#f6d69a', '#bfe3c0'],
  },
};
export const STAGE_IDS = Object.keys(STAGES);

// --- match settings (host, waiting room) -------------------------------------------------------
export const DEFAULT_SETTINGS = { mode: 'stock', stocks: 3, minutes: 3, stage: 'random', botLevel: 'normal', items: true };
export const SETTING_CHOICES = {
  mode: ['stock', 'timed'],
  stocks: [1, 2, 3, 5],
  minutes: [2, 3, 5],
  stage: ['random', ...STAGE_IDS],
  botLevel: ['easy', 'normal', 'hard'],
  items: [true, false],
};
/** A stock match that drags on is decided on stocks and damage after this long. */
export const STOCK_CAP_MINUTES = 7;

export function sanitizeSettings(input, base = DEFAULT_SETTINGS) {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  for (const [key, allowed] of Object.entries(SETTING_CHOICES)) if (key in input && allowed.includes(input[key])) out[key] = input[key];
  return out;
}
