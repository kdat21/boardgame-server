// The fight in 3D: stage, fighters (the lobby figures, posed by their state), damage
// badges, projectiles, hit effects, and a camera that keeps every fighter in frame.
// Positions are read every frame from ../net.js (not React state) to stay smooth.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Figure } from '@boardgames/ui/three';
import { useSession } from '@boardgames/client-core';
import { MOVES, RAGE_MAX, SHIELD_MAX, STAGES, STYLES, hitboxOf } from '@games/vo-dai-engine';
import { useVoDai } from '../store.js';
import { live, sample } from '../net.js';
import { animateRig } from '../animate.js';
import Stage3D from './Stage3D.jsx';

const FIGURE_HEIGHT = 0.66; // a lobby figure's height, base included
const FOV = 38;

// One sample per rendered frame, shared by every component.
let cached = { frame: -1, view: null };
function frameView(frame) {
  if (cached.frame !== frame) cached = { frame, view: sample() };
  return cached.view;
}
let frameNo = 0;
function FrameCounter() {
  useFrame(() => {
    frameNo++;
  }, -1);
  return null;
}

const damageColor = (d) => {
  const k = Math.min(1, d / 150);
  return `rgb(255, ${Math.round(255 - 170 * k)}, ${Math.round(255 - 220 * k)})`;
};

function Badge({ badge, player, mode }) {
  return (
    <div ref={badge} className="vd-badge pointer-events-none select-none text-center" style={{ '--c': player.color }}>
      <div className="vd-dmg font-black tabular-nums">0%</div>
      <div className="vd-rage" title="Nộ">
        <span />
      </div>
      {mode === 'stock' && <div className="vd-stocks" />}
    </div>
  );
}

function Fighter({ player, mode }) {
  const group = useRef();
  const body = useRef();
  const shield = useRef();
  const swing = useRef();
  const stars = useRef();
  const aura = useRef();
  const badge = useRef();
  const badgeAnchor = useRef();
  const fx = useRef({}); // ultimate, stun and rage effects, by name
  const rig = useRef({}); // the figure's joints (filled by <Figure rig>)
  const last = useRef({ damage: -1, stocks: -1, rage: -1 });

  useFrame(({ clock }, dt) => {
    const view = frameView(frameNo);
    const f = view?.fighters.get(player.id);
    const g = group.current;
    if (!g) return;
    const gone = !f || f.state === 'ko' || f.state === 'out';
    g.visible = !gone;
    if (badge.current) badge.current.style.display = gone ? 'none' : '';
    if (gone) return;

    const s = STYLES[f.style];
    const S = s.h / FIGURE_HEIGHT;
    const t = clock.elapsedTime;
    g.position.set(f.x, f.y, 0);
    // Blink while untouchable after a respawn.
    body.current.visible = !(f.invuln > 30 && Math.floor(t * 12) % 2 === 0);

    // Face the way the fighter faces, turned a little toward the camera (spinning ultimates spin).
    const spinning = f.state === 'ult' && (f.ult?.kind === 'dragon' || f.ult?.kind === 'tornado');
    if (spinning) body.current.rotation.y += (f.ult.kind === 'tornado' ? 0.9 : 0.6);
    else {
      const want = f.facing * (Math.PI / 2 - 0.45);
      const cur = body.current.rotation.y;
      const wrapped = Math.atan2(Math.sin(cur), Math.cos(cur));
      body.current.rotation.y = wrapped + (want - wrapped) * 0.35;
    }

    let px = 0;
    let py = 0;
    let rz = 0;
    let sx = 1;
    let sy = 1;
    switch (f.state) {
      case 'run':
        py = Math.abs(Math.sin(t * 14)) * 0.12;
        rz = -f.facing * 0.12;
        break;
      case 'air':
        sy = 1 + Math.max(-0.12, Math.min(0.12, f.vy * 0.01));
        sx = 2 - sy;
        break;
      case 'attack': {
        const m = MOVES[f.move.id];
        const k = f.move.t < m.s ? f.move.t / m.s : f.move.t < m.s + m.a ? 1 : Math.max(0, 1 - (f.move.t - m.s - m.a) / Math.max(1, m.r));
        if (['up', 'uair', 'rise'].includes(f.move.id)) {
          rz = f.facing * 0.25 * k;
          sy = 1 + 0.12 * k;
        } else if (['down', 'dair', 'slam'].includes(f.move.id)) {
          sy = 1 - 0.18 * k;
          sx = 1 + 0.12 * k;
        } else {
          rz = -f.facing * 0.4 * k;
          px = f.facing * 0.3 * k;
        }
        break;
      }
      case 'hitstun':
        rz = -Math.sign(f.vx || 1) * f.stateT * 0.3;
        break;
      case 'roll':
        rz = -f.rollDir * (f.stateT / 18) * Math.PI * 2;
        py = 0.3;
        break;
      case 'helpless':
        rz = Math.sin(t * 6) * 0.25;
        break;
      case 'dizzy':
        rz = Math.sin(t * 5) * 0.15;
        break;
      case 'stun':
        px = (Math.random() - 0.5) * 0.14;
        py = (Math.random() - 0.5) * 0.06;
        break;
      case 'ult': {
        const u = f.ult;
        if (u?.kind === 'dragon') sy = 1.1;
        else if (u?.kind === 'tornado') rz = Math.sin(t * 20) * 0.2;
        else if (u?.kind === 'meteor') {
          if (u.stage === 'crash') {
            sy = 1.25;
            sx = 0.85;
          } else if (u.stage === 'impact') {
            sy = 0.8;
            sx = 1.2;
          } else sy = 1.12;
        } else if (u?.kind === 'lightning') {
          rz = f.facing * 0.18;
          py = Math.sin(t * 6) * 0.08;
        }
        break;
      }
      default:
        sy = 1 + Math.sin(t * 3) * 0.015; // breathing
    }
    body.current.position.set(px, py, 0);
    // Limbs carry the action when the figure is rigged; the whole-body lean is then only a hint.
    const rigged = animateRig(rig.current, f, t, Math.min(dt, 0.05));
    body.current.rotation.z = rigged && f.state === 'attack' ? rz * 0.4 : rz;
    body.current.scale.set(S * sx, S * sy, S * sx);

    // Shield bubble shrinks as it wears down.
    const shielding = f.state === 'shield';
    shield.current.visible = shielding;
    if (shielding) shield.current.scale.setScalar(s.h * 0.55 * (0.45 + 0.55 * Math.max(0, f.shield) / SHIELD_MAX));

    // Show where an attack is landing.
    const box = f.state === 'attack' ? hitboxOf(f) : null;
    const m = f.move && MOVES[f.move.id];
    const active = box && m && f.move.t >= m.s && f.move.t < m.s + m.a;
    swing.current.visible = Boolean(active);
    if (active) {
      swing.current.position.set((box.x1 + box.x2) / 2 - f.x, (box.y1 + box.y2) / 2 - f.y, 0.3);
      swing.current.scale.set((box.x2 - box.x1) / 2, (box.y2 - box.y1) / 2, 0.3);
    }

    aura.current.visible = f.powerT > 0;
    if (f.powerT > 0) {
      aura.current.rotation.y = t * 3;
      aura.current.scale.setScalar(1 + Math.sin(t * 10) * 0.08);
    }

    stars.current.visible = f.state === 'dizzy';
    if (f.state === 'dizzy') stars.current.rotation.y = t * 4;

    // Ultimate effects.
    const e = fx.current;
    const u = f.state === 'ult' ? f.ult : null;
    const big = u?.super ? 1.35 : 1;
    e.dragon.visible = u?.kind === 'dragon';
    if (e.dragon.visible) {
      e.dragon.rotation.y = t * 14;
      e.dragon.scale.set(big, big, big);
    }
    e.tornado.visible = u?.kind === 'tornado';
    if (e.tornado.visible) {
      e.tornado.rotation.y = -t * 16;
      e.tornado.scale.set(big, big * (0.9 + Math.sin(t * 9) * 0.06), big);
    }
    e.armor.visible = Boolean(f.armor);
    if (e.armor.visible) e.armor.material.opacity = 0.25 + Math.sin(t * 18) * 0.1;
    e.trail.visible = u?.kind === 'meteor' && u.stage === 'crash';
    e.casting.visible = u?.kind === 'lightning';
    // Kiếm khách: a blue guard while the counter stance is up; an afterimage along the dash.
    const stance = f.state === 'attack' && f.move?.id === 'counter' && f.move.t >= 2 && f.move.t < 22;
    e.guard.visible = stance;
    if (stance) e.guard.material.opacity = 0.35 + Math.sin(t * 40) * 0.15;
    const dashing = u?.kind === 'blade' && u.t >= 8 && u.t < 20;
    e.dash.visible = dashing;
    if (dashing) {
      const ang = Math.atan2(f.vy, f.vx);
      e.dash.rotation.set(0, 0, ang);
      e.dash.position.set(-Math.cos(ang) * 1.6, s.h / 2 - Math.sin(ang) * 1.6, 0);
      e.dash.scale.set(big, 1, 1);
    }
    e.rocket.visible = u?.kind === 'fireworks' && u.t < 26;
    if (e.rocket.visible) e.rocket.scale.set(1, 0.8 + Math.random() * 0.4, 1);
    if (e.casting.visible) e.casting.rotation.y = t * 8;
    e.stun.visible = f.state === 'stun';
    if (e.stun.visible) e.stun.children.forEach((c, i) => c.position.set(Math.sin(t * 30 + i * 2) * 0.5, 0.3 + ((t * 3 + i * 0.37) % 1) * s.h, Math.cos(t * 23 + i) * 0.3));
    // A full Nộ meter: a pulsing ring at the feet.
    e.rageRing.visible = f.rage >= RAGE_MAX;
    if (e.rageRing.visible) e.rageRing.scale.setScalar(1 + Math.sin(t * 8) * 0.12);

    // Damage badge: when fighters overlap, later ones stack their badge higher.
    let stack = 0;
    for (const [id, o] of view.fighters) {
      if (id === player.id) break;
      if (o.state !== 'ko' && o.state !== 'out' && Math.abs(o.x - f.x) < 1.3 && Math.abs(o.y - f.y) < 1.2) stack++;
    }
    badgeAnchor.current.position.y = s.h + 0.75 + stack * 0.55;
    const el = badge.current;
    const rage = Math.floor(f.rage ?? 0);
    if (el && (Math.round(f.damage) !== last.current.damage || f.stocks !== last.current.stocks || rage !== last.current.rage)) {
      last.current = { damage: Math.round(f.damage), stocks: f.stocks, rage };
      const [dmg, bar, stocks] = el.children;
      dmg.textContent = `${Math.round(f.damage)}%`;
      dmg.style.color = damageColor(f.damage);
      bar.firstChild.style.width = `${(rage / RAGE_MAX) * 100}%`;
      bar.classList.toggle('vd-rage-full', rage >= RAGE_MAX);
      if (stocks) stocks.textContent = '●'.repeat(Math.max(0, f.stocks ?? 0));
    }
  }, -1); // move the fighter before its damage badge (drei <Html>) is placed this frame

  const h = STYLES[player.style]?.h ?? 1.6;
  return (
    <group ref={group}>
      <group ref={body}>
        <Figure variant={player.variant} playerId={player.id} color={player.color} rig={rig} hand={player.style === 'swordsman' ? <SwordInHand /> : null} />
        <StyleProp style={player.style} />
      </group>
      <mesh ref={shield} position={[0, h / 2, 0]} visible={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color={player.color} transparent opacity={0.32} emissive={player.color} emissiveIntensity={0.5} depthWrite={false} />
      </mesh>
      <mesh ref={swing} visible={false}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshBasicMaterial color="#fff6d0" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh ref={aura} position={[0, h / 2, 0]} visible={false}>
        <torusGeometry args={[0.75, 0.06, 8, 32]} />
        <meshBasicMaterial color="#ffb02e" toneMapped={false} />
      </mesh>
      <UltimateFx fx={fx} h={h} color={player.color} />
      <group ref={stars} position={[0, h + 0.25, 0]} visible={false}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 3) * 0.45, 0, Math.sin((i * 2 * Math.PI) / 3) * 0.45]}>
            <octahedronGeometry args={[0.12]} />
            <meshBasicMaterial color="#ffe14a" />
          </mesh>
        ))}
      </group>
      <group ref={badgeAnchor} position={[0, h + 0.75, 0]}>
        <Html center zIndexRange={[10, 0]}>
          <Badge badge={badge} player={player} mode={mode} />
        </Html>
      </group>
    </group>
  );
}

/** The effects a fighter can wear: one per ultimate, a stun crackle, a full-meter ring. */
function UltimateFx({ fx, h, color }) {
  const set = (name) => (o) => {
    if (o) fx.current[name] = o;
  };
  const helix = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 4;
        return [Math.cos(a) * 0.85, 0.15 + (i / 16) * h * 1.4, Math.sin(a) * 0.85];
      }),
    [h],
  );
  return (
    <>
      {/* Dragon: a golden helix spiralling up the fighter. */}
      <group ref={set('dragon')} visible={false}>
        {helix.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.09 + (i / 16) * 0.08, 10, 8]} />
            <meshBasicMaterial color={i % 2 ? '#ffd24a' : color} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Tornado: two open, spinning funnels. */}
      <group ref={set('tornado')} visible={false}>
        <mesh position={[0, h * 0.75, 0]}>
          <cylinderGeometry args={[1.5, 0.35, h * 1.7, 24, 1, true]} />
          <meshBasicMaterial color="#e8fbff" transparent opacity={0.28} side={2} depthWrite={false} />
        </mesh>
        <mesh position={[0, h * 0.8, 0]} rotation={[0, 1, 0]}>
          <cylinderGeometry args={[1.15, 0.2, h * 1.5, 12, 1, true]} />
          <meshBasicMaterial color={color} transparent opacity={0.22} side={2} depthWrite={false} wireframe />
        </mesh>
      </group>
      {/* Meteor: a glowing shell (super armour) and a fiery trail while crashing. */}
      <mesh ref={set('armor')} position={[0, h / 2, 0]} visible={false}>
        <sphereGeometry args={[h * 0.62, 20, 14]} />
        <meshBasicMaterial color="#ff8a2a" transparent opacity={0.3} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={set('trail')} position={[0, h * 1.6, 0]} visible={false}>
        <coneGeometry args={[0.75, 2.6, 16, 1, true]} />
        <meshBasicMaterial color="#ff5a1f" transparent opacity={0.55} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Lightning: sparks circling the caster. */}
      <group ref={set('casting')} position={[0, h * 0.9, 0]} visible={false}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 5) * 0.7, Math.sin(i * 1.7) * 0.3, Math.sin((i * 2 * Math.PI) / 5) * 0.7]}>
            <octahedronGeometry args={[0.1]} />
            <meshBasicMaterial color="#b98cff" toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Stunned: crackling sparks. */}
      <group ref={set('stun')} visible={false}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i}>
            <octahedronGeometry args={[0.08]} />
            <meshBasicMaterial color="#7fe9ff" toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Kiếm khách's counter guard and dash afterimage; Pháo thủ's rocket trail. */}
      <mesh ref={set('guard')} position={[0, h / 2, 0.2]} visible={false}>
        <torusGeometry args={[h * 0.6, 0.05, 8, 40]} />
        <meshBasicMaterial color="#7fd4ff" transparent opacity={0.4} toneMapped={false} />
      </mesh>
      <mesh ref={set('dash')} visible={false}>
        <boxGeometry args={[3.2, h * 0.9, 0.3]} />
        <meshBasicMaterial color="#dff4ff" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={set('rocket')} position={[0, -0.6, 0]} visible={false}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.35, 1.6, 12, 1, true]} />
          <meshBasicMaterial color="#ffd34a" transparent opacity={0.7} depthWrite={false} toneMapped={false} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[(i - 1.5) * 0.2, -0.6 - (i % 2) * 0.4, 0]}>
            <octahedronGeometry args={[0.08]} />
            <meshBasicMaterial color={['#ff4d6d', '#ffd34a', '#7dff9a', '#6ec8ff'][i]} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <mesh ref={set('rageRing')} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.55, 0.72, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} toneMapped={false} side={2} />
      </mesh>
    </>
  );
}

/** Lightning bolts from the Pháp sư ultimate: a glowing warning column, then the strike. */
const BOLT_SLOTS = 8;
function Hazards() {
  const refs = useRef([]);
  const zig = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ y: -3.5 + i * 1.75, x: i % 2 ? 0.25 : -0.25, r: i % 2 ? 0.25 : -0.25 })), []);
  useFrame(({ clock }) => {
    const view = frameView(frameNo);
    const list = (view?.hazards ?? []).filter((x) => x.kind === 'bolt');
    refs.current.forEach((g, i) => {
      const hz = list[i];
      if (!g) return;
      g.visible = Boolean(hz);
      if (!hz) return;
      g.position.set(hz.x, hz.y + 2.5, 0);
      const [warn, strike] = g.children;
      const striking = hz.t > hz.warn;
      warn.visible = !striking;
      strike.visible = striking;
      warn.scale.set(hz.w, 1, 1);
      warn.material.opacity = 0.12 + (hz.t / hz.warn) * 0.25 + Math.sin(clock.elapsedTime * 30) * 0.05;
      if (striking) strike.scale.set(hz.super ? 1.4 : 1, 1, 1);
    });
  });
  return Array.from({ length: BOLT_SLOTS }, (_, i) => (
    <group key={i} ref={(g) => (refs.current[i] = g)} visible={false}>
      <mesh>
        <boxGeometry args={[1, 13, 0.4]} />
        <meshBasicMaterial color="#9b6bff" transparent opacity={0.2} depthWrite={false} toneMapped={false} />
      </mesh>
      <group>
        {zig.map((z, k) => (
          <mesh key={k} position={[z.x, z.y, 0.2]} rotation={[0, 0, z.r]}>
            <boxGeometry args={[0.16, 1.9, 0.16]} />
            <meshBasicMaterial color="#eaf6ff" toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.9, 13, 0.1]} />
          <meshBasicMaterial color="#b892ff" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  ));
}

/** Kiếm khách's sword, held in the right hand (arm frame: the arm hangs along −y), so it follows every swing. */
function SwordInHand() {
  return (
    <group>
      <mesh position={[0, -0.03, 0]}>
        <boxGeometry args={[0.028, 0.08, 0.028]} />
        <meshStandardMaterial color="#5a3a22" />
      </mesh>
      <mesh position={[0, -0.075, 0]}>
        <boxGeometry args={[0.11, 0.02, 0.022]} />
        <meshStandardMaterial color="#c9a54a" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[0.032, 0.42, 0.008]} />
        <meshStandardMaterial color="#e8eef5" metalness={0.9} roughness={0.15} />
      </mesh>
    </group>
  );
}

/** Pháo thủ's firework tube on the back. Figure units. */
function StyleProp({ style }) {
  if (style === 'trapper') {
    return (
      <group position={[0.02, 0.42, -0.12]} rotation={[0.35, 0, -0.2]}>
        <mesh>
          <cylinderGeometry args={[0.05, 0.05, 0.32, 12]} />
          <meshStandardMaterial color="#c81e3a" />
        </mesh>
        {[-0.1, 0.1].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.053, 0.053, 0.025, 12]} />
            <meshStandardMaterial color="#f5c842" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0, 0.2, 0]}>
          <coneGeometry args={[0.05, 0.08, 12]} />
          <meshStandardMaterial color="#f5c842" />
        </mesh>
      </group>
    );
  }
  return null;
}

/** Pháo thủ's firecrackers: red bundles with a fizzing fuse once armed. Opponents see them dimmed. */
const MINE_SLOTS = 12;
function Mines() {
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const view = frameView(frameNo);
    const me = useSession.getState().myId;
    const list = (view?.hazards ?? []).filter((x) => x.kind === 'mine');
    refs.current.forEach((g, i) => {
      const h = list[i];
      if (!g) return;
      g.visible = Boolean(h);
      if (!h) return;
      const mine = h.owner === me;
      g.position.set(h.x, h.y, 0);
      g.scale.setScalar(mine ? 1 : 0.8);
      const [bundle, spark] = g.children;
      bundle.children.forEach((c) => {
        c.material.opacity = mine ? 1 : 0.35;
        c.material.transparent = !mine;
      });
      const armed = h.t >= h.warn;
      spark.visible = armed && Math.floor(clock.elapsedTime * 14 + i) % 2 === 0;
      spark.material.opacity = mine ? 1 : 0.4;
    });
  });
  return Array.from({ length: MINE_SLOTS }, (_, i) => (
    <group key={i} ref={(g) => (refs.current[i] = g)} visible={false}>
      <group>
        {[-0.13, 0, 0.13].map((x) => (
          <mesh key={x} position={[x, 0.18, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 0.36, 10]} />
            <meshStandardMaterial color="#d61f2c" />
          </mesh>
        ))}
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.42, 0.05, 0.16]} />
          <meshStandardMaterial color="#f5c842" />
        </mesh>
      </group>
      <mesh position={[0.05, 0.45, 0]}>
        <octahedronGeometry args={[0.09]} />
        <meshBasicMaterial color="#ffe16b" transparent toneMapped={false} />
      </mesh>
    </group>
  ));
}

/** Firework shells in flight, arcing from the rocket to where they will burst. */
const SHELL_SLOTS = 12;
function Shells() {
  const refs = useRef([]);
  useFrame(() => {
    const view = frameView(frameNo);
    const list = (view?.hazards ?? []).filter((x) => x.kind === 'shell' && x.t < x.warn);
    refs.current.forEach((m, i) => {
      const h = list[i];
      if (!m) return;
      m.visible = Boolean(h);
      if (!h) return;
      const k = h.t / h.warn;
      m.position.set(h.x0 + (h.x - h.x0) * k, h.y0 + (h.y - h.y0) * k + Math.sin(k * Math.PI) * 1.2, 0.3);
      m.material.color.set(BURST_COLORS[h.color ?? 0]);
    });
  });
  return Array.from({ length: SHELL_SLOTS }, (_, i) => (
    <mesh key={i} ref={(m) => (refs.current[i] = m)} visible={false}>
      <sphereGeometry args={[0.16, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </mesh>
  ));
}

/** A glint on each fighter the blade has marked, growing until the cut lands. */
const CUT_SLOTS = 12;
function Cuts() {
  const refs = useRef([]);
  useFrame(() => {
    const view = frameView(frameNo);
    const list = (view?.hazards ?? []).filter((x) => x.kind === 'cut' && x.t < x.warn);
    refs.current.forEach((m, i) => {
      const h = list[i];
      if (!m) return;
      m.visible = Boolean(h);
      if (!h) return;
      const target = view.fighters.get(h.target);
      const k = h.t / h.warn;
      m.position.set(target?.x ?? h.x, (target?.y ?? h.y - 1) + 1, 0.7);
      m.scale.set(0.2 + k * 1.6, 0.05, 1);
      m.rotation.set(0, 0, -0.7);
    });
  });
  return Array.from({ length: CUT_SLOTS }, (_, i) => (
    <mesh key={i} ref={(m) => (refs.current[i] = m)} visible={false}>
      <boxGeometry args={[1, 1, 0.05]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </mesh>
  ));
}

const MAX_ORBS_DRAWN = 8;
function Projectiles({ colorOf }) {
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const view = frameView(frameNo);
    const list = view?.projectiles ?? [];
    refs.current.forEach((m, i) => {
      const p = list[i];
      if (!m) return;
      m.visible = Boolean(p);
      if (!p) return;
      m.position.set(p.x, p.y, 0);
      m.scale.setScalar(1 + Math.sin(clock.elapsedTime * 20 + i) * 0.12);
      m.material.color.set(colorOf(p.owner));
      m.material.emissive.set(colorOf(p.owner));
    });
  });
  return Array.from({ length: MAX_ORBS_DRAWN }, (_, i) => (
    <mesh key={i} ref={(m) => (refs.current[i] = m)} visible={false}>
      <sphereGeometry args={[0.35, 16, 12]} />
      <meshStandardMaterial emissiveIntensity={1.6} toneMapped={false} />
    </mesh>
  ));
}

/** Pick-ups lying on the stage: a bánh chưng (green, tied square) or a gourd of rượu sâm. */
function Item({ index }) {
  const group = useRef();
  const heal = useRef();
  const power = useRef();
  useFrame(({ clock }) => {
    const view = frameView(frameNo);
    const it = view?.items[index];
    const g = group.current;
    if (!g) return;
    g.visible = Boolean(it);
    if (!it) return;
    const t = clock.elapsedTime;
    g.position.set(it.x, it.y + 0.45 + Math.sin(t * 3 + index) * 0.1, 0);
    g.rotation.y = t * 1.5;
    heal.current.visible = it.kind === 'heal';
    power.current.visible = it.kind === 'power';
    // Blink in the last two seconds before it disappears.
    g.visible = it.life > 120 || Math.floor(t * 8) % 2 === 0;
  });
  return (
    <group ref={group} visible={false}>
      <group ref={heal}>
        <mesh castShadow>
          <boxGeometry args={[0.6, 0.3, 0.6]} />
          <meshStandardMaterial color="#3f8f3a" roughness={0.8} />
        </mesh>
        {[0, Math.PI / 2].map((r) => (
          <mesh key={r} rotation={[0, r, 0]}>
            <boxGeometry args={[0.64, 0.32, 0.06]} />
            <meshStandardMaterial color="#e9d7a0" />
          </mesh>
        ))}
      </group>
      <group ref={power}>
        <mesh position={[0, -0.05, 0]} castShadow>
          <sphereGeometry args={[0.26, 16, 12]} />
          <meshStandardMaterial color="#d98a1f" emissive="#d98a1f" emissiveIntensity={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <sphereGeometry args={[0.16, 14, 10]} />
          <meshStandardMaterial color="#d98a1f" emissive="#d98a1f" emissiveIntensity={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.43, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.12, 8]} />
          <meshStandardMaterial color="#7a4a24" />
        </mesh>
      </group>
    </group>
  );
}

const FX_SLOTS = 14;
const FX_LIFE = { hit: 0.35, block: 0.25, ko: 0.9, shieldbreak: 0.6, item: 0.5 };
const FX_COLOR = { hit: '#fff1a8', block: '#9fd8ff', ko: '#ff6b3d', shieldbreak: '#ffe14a', item: '#7dff9a' };
function Effects({ shake }) {
  const refs = useRef([]);
  const seen = useRef(new Set());
  useFrame(() => {
    const now = performance.now();
    const list = live.fx.filter((e) => (now - e.at) / 1000 < (FX_LIFE[e.type] ?? 0.4));
    for (const e of list) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (e.type === 'ko') shake.current = Math.max(shake.current, 0.9);
      else if (e.type === 'hit' && e.power > 12) shake.current = Math.max(shake.current, Math.min(0.5, e.power / 40));
    }
    if (seen.current.size > 200) seen.current = new Set([...seen.current].slice(-50));
    refs.current.forEach((m, i) => {
      const e = list[list.length - 1 - i];
      if (!m) return;
      m.visible = Boolean(e);
      if (!e) return;
      const k = (now - e.at) / 1000 / (FX_LIFE[e.type] ?? 0.4);
      const size = e.type === 'ko' ? 1 + k * 6 : e.type === 'hit' ? 0.3 + k * (1 + (e.power ?? 5) / 12) : 0.4 + k * 1.2;
      m.position.set(e.x, e.y, 0.5);
      m.scale.setScalar(size);
      m.material.opacity = 1 - k;
      m.material.color.set(FX_COLOR[e.type] ?? '#ffffff');
    });
  });
  return Array.from({ length: FX_SLOTS }, (_, i) => (
    <mesh key={i} ref={(m) => (refs.current[i] = m)} visible={false}>
      <icosahedronGeometry args={[0.5, 1]} />
      <meshBasicMaterial transparent wireframe depthWrite={false} toneMapped={false} />
    </mesh>
  ));
}

/** Expanding rings: a shockwave along the ground, and a burst when an ultimate starts. */
const RING_SLOTS = 12;
const RING_LIFE = { shockwave: 0.7, ultburst: 0.55, boltflash: 0.25, counter: 0.35, cut: 0.3, burst: 0.6, firecracker: 0.45, ledge: 0.35 };
const BURST_COLORS = ['#ff4d6d', '#ffd34a', '#7dff9a', '#6ec8ff', '#d68bff'];
function Rings({ shake }) {
  const refs = useRef([]);
  const seen = useRef(new Set());
  useFrame(() => {
    const now = performance.now();
    const list = live.fx.filter((e) => RING_LIFE[e.type] && (now - e.at) / 1000 < RING_LIFE[e.type]);
    for (const e of list) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (e.type === 'shockwave') shake.current = Math.max(shake.current, 0.8);
      if (e.type === 'ultburst') shake.current = Math.max(shake.current, e.super ? 0.6 : 0.25);
      if (e.type === 'burst' || e.type === 'firecracker') shake.current = Math.max(shake.current, 0.25);
    }
    if (seen.current.size > 100) seen.current = new Set([...seen.current].slice(-30));
    refs.current.forEach((m, i) => {
      const e = list[list.length - 1 - i];
      if (!m) return;
      m.visible = Boolean(e);
      if (!e) return;
      const k = (now - e.at) / 1000 / RING_LIFE[e.type];
      m.material.opacity = 1 - k;
      if (e.type === 'shockwave') {
        m.rotation.set(-Math.PI / 2, 0, 0);
        m.position.set(e.x, e.y + 0.1, 0);
        m.scale.setScalar(0.5 + k * 3.2 * (e.size ?? 1));
        m.material.color.set('#ffb347');
      } else if (e.type === 'ultburst') {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.6);
        m.scale.setScalar(0.4 + k * (e.super ? 4 : 2.6));
        m.material.color.set(e.color ?? '#ffffff');
      } else if (e.type === 'counter') {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.6);
        m.scale.setScalar(0.3 + k * 1.8);
        m.material.color.set('#7fd4ff');
      } else if (e.type === 'cut') {
        // A thin, wide slash.
        m.rotation.set(0, 0, 0.7);
        m.position.set(e.x, e.y, 0.6);
        m.scale.set(0.3 + k * (e.super ? 3 : 2.2), 0.08, 1);
        m.material.color.set('#ffffff');
      } else if (e.type === 'burst') {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.6);
        m.scale.setScalar(0.3 + k * (e.super ? 2.6 : 2.1));
        m.material.color.set(BURST_COLORS[e.color ?? 0]);
      } else if (e.type === 'ledge') {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.4);
        m.scale.setScalar(0.15 + k * 0.6);
        m.material.color.set('#fff6c2');
      } else if (e.type === 'firecracker') {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.6);
        m.scale.setScalar(0.3 + k * 1.9);
        m.material.color.set('#ff7a2e');
      } else {
        m.rotation.set(0, 0, 0);
        m.position.set(e.x, e.y, 0.6);
        m.scale.setScalar(0.6 + k * 1.5);
        m.material.color.set('#e4d4ff');
      }
    });
  });
  return Array.from({ length: RING_SLOTS }, (_, i) => (
    <mesh key={i} ref={(m) => (refs.current[i] = m)} visible={false}>
      <torusGeometry args={[1, 0.08, 8, 48]} />
      <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
    </mesh>
  ));
}

/** Keep every fighter in view: centre on them and back off as they spread out. */
function CameraDirector({ stage, shake }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const st = STAGES[stage];
  const goal = useRef({ x: 0, y: 2, d: 26 });
  useFrame((_, dt) => {
    const view = frameView(frameNo);
    const pts = view ? [...view.fighters.values()].filter((f) => f.state !== 'ko' && f.state !== 'out') : [];
    // Room for the near face of the ground block, which looks wider than its top.
    let x1 = st.ground.x1 - 2.5;
    let x2 = st.ground.x2 + 2.5;
    let y1 = st.ground.top - 1;
    let y2 = st.ground.top + 5;
    for (const f of pts) {
      x1 = Math.min(x1, f.x - 2.5);
      x2 = Math.max(x2, f.x + 2.5);
      y1 = Math.min(y1, f.y - 1.5);
      y2 = Math.max(y2, f.y + 3.5);
    }
    // Don't chase a fighter all the way to the blast line.
    x1 = Math.max(x1, st.blast.left + 4);
    x2 = Math.min(x2, st.blast.right - 4);
    y1 = Math.max(y1, st.blast.bottom + 3);
    y2 = Math.min(y2, st.blast.top - 2);
    const aspect = size.width / Math.max(1, size.height);
    const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
    const d = Math.min(48, Math.max(18, ((x2 - x1) / 2 / (tan * aspect)) * 1.05, ((y2 - y1) / 2 / tan) * 1.1));
    const g = goal.current;
    // An ultimate punches the camera in on the fighter for a moment.
    const focus = live.focus && performance.now() < live.focus.until ? view?.fighters.get(live.focus.id) : null;
    const k = 1 - Math.exp(-dt * (focus ? 7 : 3));
    const tx = focus ? focus.x : (x1 + x2) / 2;
    const ty = focus ? focus.y + 0.8 : (y1 + y2) / 2;
    g.x += (tx - g.x) * k;
    g.y += (ty - g.y) * k;
    g.d += ((focus ? 11 : d) - g.d) * k;
    const sh = shake.current;
    shake.current = Math.max(0, sh - dt * 2.2);
    const jx = sh ? (Math.random() - 0.5) * sh : 0;
    const jy = sh ? (Math.random() - 0.5) * sh : 0;
    camera.position.set(g.x + jx, g.y + 2.2 + jy, g.d);
    camera.lookAt(g.x + jx * 0.5, g.y + jy * 0.5, 0);
    camera.updateMatrixWorld();
  }, -1); // before the damage badges are placed, so they never lag behind a moving camera
  return null;
}

function Scene() {
  const s = useVoDai((st) => st.s);
  const shake = useRef(0);
  const colorOf = useMemo(() => {
    const map = new Map(s?.players.map((p) => [p.id, p.color]));
    return (id) => map.get(id) ?? '#ffffff';
  }, [s?.players]);
  if (!s?.stage) return null;
  const st = STAGES[s.stage];
  return (
    <>
      <FrameCounter />
      <fog attach="fog" args={[st.sky[1], 45, 140]} />
      <hemisphereLight args={['#fff7e6', '#3a2a20', 0.9]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[8, 18, 12]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={14}
        shadow-camera-bottom={-8}
      />
      <Stage3D stage={s.stage} />
      {s.players.map((p) => (
        <Fighter key={p.id} player={p} mode={s.settings.mode} />
      ))}
      <Projectiles colorOf={colorOf} />
      {[0, 1].map((i) => (
        <Item key={i} index={i} />
      ))}
      <Hazards />
      <Mines />
      <Shells />
      <Cuts />
      <Effects shake={shake} />
      <Rings shake={shake} />
      <CameraDirector stage={s.stage} shake={shake} />
    </>
  );
}

export default function Arena3D() {
  useEffect(() => () => (cached = { frame: -1, view: null }), []);
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 4, 26], fov: FOV, near: 0.5, far: 400 }}>
      <Scene />
    </Canvas>
  );
}

