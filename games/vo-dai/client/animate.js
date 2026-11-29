// Limb animation for the fighters. The lobby figures are rigged (head, arms, legs — see
// Figure's `rig` in @boardgames/ui/three); every frame this picks a target pose from what
// the fighter is doing and eases each joint toward it.
//
// Angles, in radians, relative to a figure standing straight with arms hanging:
//   x  swings a limb: negative = forward/up in front, positive = backward
//   z  spreads it sideways: positive = outward (mirrored for the left side)
// `null` for an arm keeps the character's own resting pose (e.g. holding a trophy up).

import { MOVES } from '@games/vo-dai-engine';

const P = (armL, armR, legL = [0, 0], legR = [0, 0], head = [0, 0]) => ({ armL, armR, legL, legR, head });

/** 0 → 1 through a move: wind-up, strike, follow-through. */
function moveProgress(f) {
  const m = MOVES[f.move?.id];
  if (!m) return { phase: 'none', k: 0 };
  const t = f.move.t;
  if (t < m.s) return { phase: 'startup', k: m.s ? t / m.s : 1 };
  if (t < m.s + m.a) return { phase: 'active', k: 1 };
  return { phase: 'recovery', k: m.r ? 1 - (t - m.s - m.a) / m.r : 0 };
}

/** A punch: the arm draws back during the wind-up, shoots out on the strike. */
const punch = ({ phase, k }) => (phase === 'startup' ? 0.7 * k : phase === 'active' ? -1.7 : -1.7 * k);

function attackPose(f, t) {
  const pr = moveProgress(f);
  const p = punch(pr);
  switch (f.move?.id) {
    case 'jab2':
      return P([p, 0.1], [0.5, 0.1], [-0.3, 0], [0.3, 0]);
    case 'jab1':
    case 'jab3':
    case 'side':
    case 'fair':
    case 'lunge':
    case 'getup':
      return P([0.6, 0.1], [p, 0.1], [0.4, 0], [-0.4, 0]);
    case 'up':
    case 'uair':
      return P([0.3, 0.3], [pr.phase === 'startup' ? 0.3 : -3 * Math.max(pr.k, 0.4), 0.1], [0, 0], [0, 0], [-0.3, 0]);
    case 'down':
      return P([0, 0.7], [0, 0.7], [0.4, 0.1], [pr.phase === 'startup' ? 0.6 : -1.5 * pr.k, 0.2]);
    case 'dair':
      return P([0, 1.3], [0, 1.3], [0.1, 0], [-0.1, 0]);
    case 'nair':
      return P([0, 1.3], [0, 1.3], [0, 0.6], [0, 0.6]);
    case 'slam':
      return pr.phase === 'startup' ? P([-2.9, 0.2], [-2.9, 0.2], [-0.4, 0], [-0.4, 0]) : P([-0.9, 0.2], [-0.9, 0.2], [0.3, 0.2], [0.3, 0.2]);
    case 'orb':
      return P([-1.6, -0.1], [-1.6, -0.1], [0.3, 0], [-0.3, 0]);
    case 'dash':
      return P([1, 0.2], [1, 0.2], [-0.9, 0], [0.6, 0], [0.3, 0]);
    case 'counter':
      return P([-1.2, -0.4], [-2.3, 0.3], [0.3, 0.25], [-0.3, 0.25]);
    case 'riposte':
      return P([0.5, 0.2], [-2.6 + 2.4 * (f.move.t / 14), 0.2], [0.5, 0], [-0.5, 0]);
    case 'plant':
      return P([0.3, 0.2], [-0.9, 0.1], [-0.6, 0], [0.2, 0], [0.3, 0]);
    case 'grab':
      return P([-1.5, -0.25], [-1.5, -0.25], [0.3, 0], [-0.3, 0]);
    case 'throw': {
      const k = Math.min(1, f.move.t / 8);
      const kind = f.move.kind;
      if (kind === 'up') return P([-1.5 - 1.5 * k, 0], [-1.5 - 1.5 * k, 0]);
      if (kind === 'down') return P([-1.5 + 1.2 * k, 0], [-1.5 + 1.2 * k, 0], [-0.3, 0], [0.3, 0]);
      return P([-1.5 - 1 * k, 0.3], [-1.5 - 1 * k, 0.3], [0.4, 0], [-0.4, 0]); // forward / back
    }
    default:
      return P([0.3, 0.3], [-1.2, 0.2]);
  }
}

function ultPose(f) {
  const u = f.ult;
  switch (u?.kind) {
    case 'dragon':
      return P([0, 0.6], [-3.1, 0.1], [-0.8, 0], [0.2, 0], [-0.3, 0]);
    case 'tornado':
      return P([0, 1.5], [0, 1.5], [0, 0.3], [0, 0.3]);
    case 'meteor':
      if (u.stage === 'crash') return P([-3, 0.2], [-3, 0.2], [-0.5, 0], [-0.5, 0]);
      if (u.stage === 'impact') return P([0, 1.2], [0, 1.2], [-0.3, 0.3], [-0.3, 0.3]);
      return P([-3, 0.3], [-3, 0.3], [-0.6, 0], [0.3, 0]);
    case 'lightning':
      return P([-2.6, 0.5], [-2.6, 0.5], [0.2, 0], [-0.2, 0], [-0.3, 0]);
    case 'blade':
      return u.t < 8 ? P([0.4, 0.2], [0.9, 0.2], [0.3, 0.2], [-0.3, 0.2]) : P([0.8, 0.3], [-1.6, 0], [-1, 0], [0.8, 0]);
    case 'fireworks':
      return P([-3, 0.2], [-3, 0.2], [0.2, 0], [-0.2, 0]);
    default:
      return P([-2.5, 0.4], [-2.5, 0.4]);
  }
}

/** The pose a fighter should be in now. */
export function targetPose(f, t) {
  const sw = Math.sin(t * 14);
  switch (f.state) {
    case 'idle':
      return P(null, null, [0, 0.02], [0, 0.02], [Math.sin(t * 2) * 0.04, 0]);
    case 'run':
      return P([-sw * 0.8, 0.15], [sw * 0.8, 0.15], [sw * 0.9, 0], [-sw * 0.9, 0]);
    case 'air':
      return f.vy > 0 ? P([-0.3, 0.9], [-0.3, 0.9], [-0.7, 0], [0.3, 0]) : P([0, 1.4], [0, 1.4], [0.2, 0.1], [-0.2, 0.1]);
    case 'attack':
      return attackPose(f, t);
    case 'ult':
      return ultPose(f);
    case 'hitstun': {
      const fl = Math.sin(t * 25);
      return P([fl * 0.6, 1.6], [-fl * 0.6, 1.6], [fl * 0.7, 0.3], [-fl * 0.7, 0.3], [0.5, 0]);
    }
    case 'shield':
      return P([-1.3, -0.55], [-1.3, -0.55], [0.2, 0.15], [-0.2, 0.15]);
    case 'roll':
      return P([-1, 0.2], [-1, 0.2], [-1.3, 0], [-1.3, 0], [0.4, 0]);
    case 'dizzy':
    case 'stun':
      return P([Math.sin(t * 4) * 0.2, 0.35], [-Math.sin(t * 4) * 0.2, 0.35], [0, 0.05], [0, 0.05], [0.1, Math.sin(t * 5) * 0.4]);
    case 'helpless':
      return P([Math.sin(t * 3) * 0.3, 0.8], [-Math.sin(t * 3) * 0.3, 0.8], [0.3, 0.1], [-0.2, 0.1], [0.3, 0]);
    case 'ledge':
      return P([-2.9, 0.15], [-2.9, 0.15], [Math.sin(t * 2) * 0.15 + 0.1, 0], [-Math.sin(t * 2) * 0.15 + 0.1, 0], [-0.2, 0]);
    case 'climb':
      return P([-2.2, 0.2], [-1.6, 0.2], [-1.3, 0], [0.2, 0]);
    case 'hold':
      return P([-1.3, -0.3], [-1.3, -0.3], [0.3, 0.1], [-0.3, 0.1]);
    case 'held': {
      const fl = Math.sin(t * 18);
      return P([fl * 0.5, 1], [-fl * 0.5, 1], [fl * 0.6, 0.2], [-fl * 0.6, 0.2], [0.3, 0]);
    }
    default:
      return P(null, null);
  }
}

/**
 * Ease the rigged joints toward the target pose. Returns false when the figure has no
 * rig (the horse and the plain pawn), so the caller can fall back to whole-body motion.
 */
export function animateRig(joints, f, t, dt) {
  if (!joints?.armR) return false;
  const pose = targetPose(f, t);
  const k = 1 - Math.exp(-dt * 24);
  const ease = (name, target, side) => {
    const o = joints[name];
    if (!o) return;
    const rest = o.userData.rest;
    const tx = target ? target[0] : rest.x;
    const tz = target ? side * target[1] : rest.z;
    o.rotation.x += (tx - o.rotation.x) * k;
    o.rotation.z += (tz - o.rotation.z) * k;
  };
  ease('armL', pose.armL, -1);
  ease('armR', pose.armR, 1);
  ease('legL', pose.legL, -1);
  ease('legR', pose.legR, 1);
  ease('head', pose.head, 1);
  return true;
}
