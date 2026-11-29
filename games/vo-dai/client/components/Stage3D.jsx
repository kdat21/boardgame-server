// The arenas: the fighting surfaces (exactly the engine's stage data) and a backdrop
// for each. Fighting happens in the z = 0 plane; scenery stays well behind it
// (z < -10), so a fighter falling off the stage drops into open space, never onto scenery.
import { useMemo } from 'react';
import * as THREE from 'three';
import { STAGES } from '@games/vo-dai-engine';

const DEPTH = 4;

function Block({ x1, x2, top, bottom, color, topColor, depth = DEPTH }) {
  const w = x2 - x1;
  const h = top - bottom;
  return (
    <group position={[(x1 + x2) / 2, 0, 0]}>
      <mesh position={[0, bottom + h / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[w, h, depth]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
      <mesh position={[0, top + 0.04, 0]} receiveShadow>
        <boxGeometry args={[w + 0.08, 0.1, depth + 0.08]} />
        <meshStandardMaterial color={topColor} roughness={0.7} />
      </mesh>
    </group>
  );
}

function Platform({ x1, x2, y, color, trim }) {
  return (
    <group position={[(x1 + x2) / 2, y, 0]}>
      <mesh position={[0, -0.12, 0]} receiveShadow castShadow>
        <boxGeometry args={[x2 - x1, 0.24, 2.6]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.27, 0]}>
        <boxGeometry args={[x2 - x1 - 0.2, 0.08, 2.4]} />
        <meshStandardMaterial color={trim} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Deterministic pseudo-random numbers so scenery is the same for everyone. */
function rand(seed) {
  let t = seed;
  return () => {
    t = (t * 9301 + 49297) % 233280;
    return t / 233280;
  };
}

function HaLong() {
  const rocks = useMemo(() => {
    const r = rand(11);
    return Array.from({ length: 26 }, () => ({
      x: (r() - 0.5) * 120,
      z: -22 - r() * 55,
      h: 8 + r() * 18,
      w: 3 + r() * 5,
      tilt: (r() - 0.5) * 0.15,
    }));
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -6, -48]} receiveShadow>
        <planeGeometry args={[260, 76]} />
        <meshStandardMaterial color="#2f7d8c" roughness={0.25} metalness={0.15} />
      </mesh>
      {rocks.map((k, i) => (
        <group key={i} position={[k.x, -6, k.z]} rotation={[0, 0, k.tilt]}>
          <mesh position={[0, k.h / 2, 0]}>
            <cylinderGeometry args={[k.w * 0.55, k.w, k.h, 7]} />
            <meshStandardMaterial color="#6f8577" roughness={0.95} flatShading />
          </mesh>
          <mesh position={[0, k.h, 0]}>
            <sphereGeometry args={[k.w * 0.6, 7, 5]} />
            <meshStandardMaterial color="#4d7a4a" roughness={1} flatShading />
          </mesh>
        </group>
      ))}
      {/* A junk boat with red sails drifting in the bay. */}
      <group position={[-14, -5.6, -20]}>
        <mesh>
          <boxGeometry args={[5, 0.8, 1.4]} />
          <meshStandardMaterial color="#5a3a22" />
        </mesh>
        {[-1.2, 0.6].map((x) => (
          <mesh key={x} position={[x, 2, 0]}>
            <boxGeometry args={[1.6, 3, 0.08]} />
            <meshStandardMaterial color="#b4472e" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function HoiAn() {
  const houses = useMemo(() => {
    const r = rand(7);
    return Array.from({ length: 18 }, (_, i) => ({ x: -50 + i * 5.9 + r() * 1.5, h: 3 + r() * 2.5, z: -24 - r() * 5, roof: r() > 0.5 ? '#7a3b22' : '#8a4a2a' }));
  }, []);
  const lanterns = useMemo(() => {
    const r = rand(3);
    const colors = ['#ff5a3c', '#ffb43c', '#ff3c6e', '#ffd75a', '#3cc8ff'];
    return Array.from({ length: 30 }, (_, i) => ({ x: -36 + i * 2.4, y: 9 + Math.sin(i * 0.7) * 0.8, z: -14 - r() * 4, c: colors[i % colors.length] }));
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -6, -42]}>
        <planeGeometry args={[220, 60]} />
        <meshStandardMaterial color="#26304a" roughness={0.2} metalness={0.3} />
      </mesh>
      {houses.map((h, i) => (
        <group key={i} position={[h.x, -6, h.z]}>
          <mesh position={[0, h.h / 2 + 3, 0]}>
            <boxGeometry args={[4.8, h.h + 6, 3]} />
            <meshStandardMaterial color="#e8b84a" roughness={0.9} />
          </mesh>
          <mesh position={[0, h.h + 6.6, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[3.9, 2, 4]} />
            <meshStandardMaterial color={h.roof} roughness={0.9} />
          </mesh>
          <mesh position={[0, h.h / 2 + 1.5, 1.55]}>
            <planeGeometry args={[1.2, 1.6]} />
            <meshBasicMaterial color="#ffcf70" />
          </mesh>
        </group>
      ))}
      {lanterns.map((l, i) => (
        <mesh key={i} position={[l.x, l.y, l.z]}>
          <sphereGeometry args={[0.45, 12, 10]} />
          <meshStandardMaterial color={l.c} emissive={l.c} emissiveIntensity={1.4} />
        </mesh>
      ))}
      <pointLight position={[0, 8, -6]} color="#ffb060" intensity={40} distance={30} />
    </group>
  );
}

function Terraces() {
  const steps = useMemo(() => {
    const out = [];
    for (let row = 0; row < 8; row++) {
      out.push({ y: -6 + row * 1.6, z: -16 - row * 4, w: 140 - row * 8, c: row % 2 ? '#9cc65a' : '#b7d36a' });
    }
    return out;
  }, []);
  return (
    <group>
      {steps.map((s, i) => (
        <mesh key={i} position={[0, s.y, s.z]}>
          <boxGeometry args={[s.w, 1.6, 4]} />
          <meshStandardMaterial color={s.c} roughness={1} />
        </mesh>
      ))}
      {[-40, -18, 6, 30, 52].map((x, i) => (
        <mesh key={i} position={[x, 6, -62]}>
          <coneGeometry args={[16 + i * 2, 26 + (i % 2) * 8, 6]} />
          <meshStandardMaterial color="#6d8f6a" roughness={1} flatShading />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -6.5, -40]}>
        <planeGeometry args={[220, 56]} />
        <meshStandardMaterial color="#7fa85a" roughness={1} />
      </mesh>
    </group>
  );
}

const LOOK = {
  'ha-long': { ground: '#8a8f7a', top: '#5f9e5a', platform: '#a5793f', trim: '#7a5530', Backdrop: HaLong },
  'hoi-an': { ground: '#7d5b45', top: '#c98a3a', platform: '#8b4a2b', trim: '#f2c14e', Backdrop: HoiAn },
  'ruong-bac-thang': { ground: '#8b6a45', top: '#79b34a', platform: '#a5793f', trim: '#5f8f3a', Backdrop: Terraces },
};

export default function Stage3D({ stage }) {
  const st = STAGES[stage];
  const look = LOOK[stage] ?? LOOK['ha-long'];
  const sky = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, st.sky[0]);
    g.addColorStop(1, st.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [st]);
  const { Backdrop } = look;
  return (
    <group>
      <mesh position={[0, 10, -90]}>
        <planeGeometry args={[400, 160]} />
        <meshBasicMaterial map={sky} depthWrite={false} fog={false} />
      </mesh>
      <Backdrop />
      <Block {...st.ground} color={look.ground} topColor={look.top} />
      {st.platforms.map((p, i) => (
        <Platform key={i} {...p} color={look.platform} trim={look.trim} />
      ))}
    </group>
  );
}

export { DEPTH };
