// Keyboard → button mask. Two layouts work at once:
//   W A S D move (W also jumps) · Space jump · J attack · K special · L / Shift shield
//   Arrow keys move (↑ also jumps) · Z attack · X special · C shield
import { BTN } from '@games/vo-dai-engine';

export const KEYS = {
  KeyA: BTN.LEFT,
  KeyD: BTN.RIGHT,
  KeyW: BTN.UP,
  KeyS: BTN.DOWN,
  Space: BTN.JUMP,
  KeyJ: BTN.ATTACK,
  KeyK: BTN.SPECIAL,
  KeyL: BTN.SHIELD,
  ShiftLeft: BTN.SHIELD,
  ShiftRight: BTN.SHIELD,
  ArrowLeft: BTN.LEFT,
  ArrowRight: BTN.RIGHT,
  ArrowUp: BTN.UP,
  ArrowDown: BTN.DOWN,
  KeyZ: BTN.ATTACK,
  KeyX: BTN.SPECIAL,
  KeyC: BTN.SHIELD,
};

/** The controls, for the help panel. */
export const CONTROLS = [
  ['Di chuyển', 'A D', '← →'],
  ['Nhảy (2 lần trên không)', 'W / Space', '↑'],
  ['Rơi nhanh · xuống khỏi bục', 'S', '↓'],
  ['Đánh (kèm hướng: đòn mạnh)', 'J', 'Z'],
  ['Đặc biệt (theo lối đánh)', 'K', 'X'],
  ['Tuyệt chiêu (Nộ đầy: siêu tuyệt chiêu)', 'W + K', '↑ + X'],
  ['Đỡ · đỡ + hướng: lăn né', 'L / Shift', 'C'],
  ['Túm (đỡ + đánh) · rồi hướng: ném · đánh: thúc gối', 'L + J', 'C + Z'],
];

const held = new Set();
let attached = false;

function onDown(e) {
  if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
  e.preventDefault(); // no page scrolling on Space / arrows
  held.add(e.code);
}
function onUp(e) {
  held.delete(e.code);
}
function clear() {
  held.clear();
}

/** Start listening (idempotent). Returns a function that stops it. */
export function attachKeyboard() {
  if (!attached) {
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clear);
    attached = true;
  }
  return () => {
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
    window.removeEventListener('blur', clear);
    attached = false;
    held.clear();
  };
}

export function readMask() {
  let m = 0;
  for (const code of held) m |= KEYS[code];
  return m;
}

/** Phones and tablets without a keyboard cannot play this game. */
export const isTouchOnly = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
