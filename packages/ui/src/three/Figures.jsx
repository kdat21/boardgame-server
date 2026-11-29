// Toy-style figures for the characters in ../characters.js. Everything is built from a few
// primitives on a shared chibi body, so a figure is its outfit, hair and signature prop.
// Feet at y = 0, about 0.7 tall. Held props extend along the arm's local -y axis.
//
// Rig (optional): pass `rig` (a ref, e.g. useRef({})) to <Figure> and the chibi body fills
// rig.current with its joints — head, armL, armR, legL, legR (L = the figure's −x side) —
// each a group whose rest rotation is kept in userData.rest. A game can rotate them every
// frame to animate the figure. `hand` (a node) is drawn in the right hand (+x side), so a
// held prop follows the arm. Without a rig nothing changes.
import { createContext, useContext, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { resolveVariant } from '../characters.js';

// --- primitives --------------------------------------------------------------------
const Mat = ({ c, e, ei = 0.7, metal = 0, rough = 0.65 }) => (
  <meshStandardMaterial color={c} emissive={e ?? '#000000'} emissiveIntensity={e ? ei : 0} metalness={metal} roughness={rough} />
);
const Bx = ({ p = [0, 0, 0], s, c, r, ...m }) => (
  <mesh position={p} rotation={r} castShadow>
    <boxGeometry args={s} />
    <Mat c={c} {...m} />
  </mesh>
);
const Cy = ({ p = [0, 0, 0], r = 0.03, h = 0.1, c, rot, r2, ...m }) => (
  <mesh position={p} rotation={rot} castShadow>
    <cylinderGeometry args={[r2 ?? r, r, h, 12]} />
    <Mat c={c} {...m} />
  </mesh>
);
const Sp = ({ p = [0, 0, 0], r = 0.03, c, s = [1, 1, 1], ...m }) => (
  <mesh position={p} scale={s} castShadow>
    <sphereGeometry args={[r, 14, 10]} />
    <Mat c={c} {...m} />
  </mesh>
);
const Co = ({ p = [0, 0, 0], r = 0.03, h = 0.1, c, rot, seg = 6, ...m }) => (
  <mesh position={p} rotation={rot} castShadow>
    <coneGeometry args={[r, h, seg]} />
    <Mat c={c} {...m} />
  </mesh>
);
const Ring = ({ p = [0, 0, 0], r = 0.1, t = 0.012, c, rot = [Math.PI / 2, 0, 0], ...m }) => (
  <mesh position={p} rotation={rot}>
    <torusGeometry args={[r, t, 8, 24]} />
    <Mat c={c} {...m} />
  </mesh>
);
/** Disc facing forward (+z). */
const Disc = ({ p, r, c, ...m }) => <Cy p={p} r={r} h={0.012} c={c} rot={[Math.PI / 2, 0, 0]} {...m} />;

// --- hair and headgear (head-local coordinates, head centre at the origin) -----------------
const Cap = ({ c, reach = 0.46, r = 0.138 }) => (
  <mesh rotation={[-0.3, 0, 0]} castShadow>
    <sphereGeometry args={[r, 18, 12, 0, Math.PI * 2, 0, Math.PI * reach]} />
    <Mat c={c} rough={0.8} />
  </mesh>
);
const LongHair = ({ c, len = 1.3 }) => <Sp p={[0, -0.05, -0.05]} r={0.14} c={c} s={[1.02, len, 0.82]} />;
const Spikes = ({ c, list }) =>
  list.map(([x, y, z, rx, rz, h = 0.12], i) => <Co key={i} p={[x, y, z]} r={0.04} h={h} c={c} rot={[rx, 0, rz]} seg={5} />);
const Band = ({ c = '#1d3b8f', plate = '#c9d1d9' }) => (
  <>
    <Ring p={[0, 0.05, 0]} r={0.133} t={0.017} c={c} />
    {plate && <Bx p={[0, 0.05, 0.145]} s={[0.075, 0.048, 0.01]} c={plate} metal={0.7} rough={0.3} />}
  </>
);

// --- shared chibi body ---------------------------------------------------------------
const POSES = {
  down: [0, 0.12],
  out: [0, 1.15],
  wide: [0.35, 0.75],
  up: [0, 2.7],
  forward: [-1.5, 0.12],
  hip: [0.2, 0.85],
  back: [0.7, 0.45],
};

const RigContext = createContext(null);

/** Ref callback registering a joint in the figure's rig, remembering its rest rotation. */
function useJoint(name) {
  const rig = useContext(RigContext);
  if (!rig) return undefined;
  return (o) => {
    if (!o) return;
    o.userData.rest ??= o.rotation.clone(); // once: later re-renders must not record an animated pose
    rig.joints.current[name] = o;
  };
}

function Arm({ side, pose, sleeve, hand, torsoW, item, extra }) {
  const [rx, rz] = POSES[pose] ?? POSES.down;
  const rig = useContext(RigContext);
  const joint = useJoint(side < 0 ? 'armL' : 'armR');
  return (
    <group ref={joint} position={[side * (torsoW / 2 + 0.025), 0.385, 0]} rotation={[rx, 0, side * rz]}>
      <Cy p={[0, -0.075, 0]} r={0.032} h={0.15} c={sleeve} />
      <Sp p={[0, -0.16, 0]} r={0.037} c={hand} />
      {extra}
      {item && <group position={[0, -0.16, 0]}>{item}</group>}
      {side > 0 && rig?.hand && <group position={[0, -0.16, 0]}>{rig.hand}</group>}
    </group>
  );
}

function Leg({ side, spread, bottom, shoes }) {
  const joint = useJoint(side < 0 ? 'legL' : 'legR');
  // Pivot at the hip, so a game can swing the leg.
  return (
    <group ref={joint} position={[side * spread, 0.19, 0]}>
      <Cy p={[0, -0.075, 0]} r={0.042} h={0.15} c={bottom} />
      <Bx p={[0, -0.17, 0.015]} s={[0.085, 0.04, 0.125]} c={shoes} />
    </group>
  );
}

function Head({ children }) {
  const joint = useJoint('head');
  return (
    <group ref={joint} position={[0, 0.52, 0]}>
      {children}
    </group>
  );
}

function Chibi({
  skin = '#f2c9a4',
  top = '#888888',
  bottom = '#333333',
  shoes = '#222222',
  sleeve,
  hand,
  left = 'down',
  right = 'down',
  leftItem,
  rightItem,
  armExtra,
  legSpread = 0.06,
  torsoW = 0.22,
  torsoD = 0.14,
  eyes = '#1b1b1f',
  topMat = {},
  head,
  body,
  children,
}) {
  return (
    <group>
      {[-1, 1].map((s) => (
        <Leg key={s} side={s} spread={legSpread} bottom={bottom} shoes={shoes} />
      ))}
      <Bx p={[0, 0.215, 0]} s={[torsoW, 0.07, torsoD]} c={bottom} />
      <Bx p={[0, 0.32, 0]} s={[torsoW, 0.15, torsoD]} c={top} {...topMat} />
      <Arm side={-1} pose={left} sleeve={sleeve ?? top} hand={hand ?? skin} torsoW={torsoW} item={leftItem} extra={armExtra} />
      <Arm side={1} pose={right} sleeve={sleeve ?? top} hand={hand ?? skin} torsoW={torsoW} item={rightItem} extra={armExtra} />
      <Cy p={[0, 0.41, 0]} r={0.035} h={0.04} c={skin} />
      <Head>
        <Sp r={0.13} c={skin} />
        {[-1, 1].map((s) => (
          <Sp key={s} p={[s * 0.05, 0.005, 0.118]} r={0.017} c={eyes} />
        ))}
        {head}
      </Head>
      {body}
      {children}
    </group>
  );
}

// --- the cast ------------------------------------------------------------------------
const Trophy = () => (
  <group>
    <Cy p={[0, -0.03, 0]} r={0.035} h={0.025} c="#b8860b" metal={0.8} rough={0.3} />
    <Cy p={[0, -0.07, 0]} r={0.012} h={0.06} c="#e0a526" metal={0.8} rough={0.3} />
    <Cy p={[0, -0.14, 0]} r={0.05} r2={0.018} h={0.08} c="#f5c842" metal={0.85} rough={0.25} />
    <Sp p={[0, -0.19, 0]} r={0.03} c="#f5c842" s={[1.2, 0.5, 1.2]} metal={0.85} rough={0.25} />
  </group>
);

function Messi() {
  return (
    <Chibi
      skin="#e9bd96"
      top="#8fd0f2"
      bottom="#1a1a1f"
      shoes="#f8fafc"
      right="up"
      rightItem={<Trophy />}
      left="out"
      head={
        <>
          <Cap c="#3b2a1e" />
          <Bx p={[0, -0.075, 0.075]} s={[0.17, 0.055, 0.07]} c="#3b2a1e" />
        </>
      }
      body={[-0.052, 0.052].map((x) => (
        <Bx key={x} p={[x, 0.32, 0]} s={[0.04, 0.15, 0.143]} c="#f8fafc" />
      ))}
    />
  );
}

function Ronaldo() {
  return (
    <Chibi
      skin="#dba67c"
      top="#c1121f"
      bottom="#1b6b3a"
      shoes="#111111"
      legSpread={0.105}
      left="wide"
      right="wide"
      torsoW={0.24}
      head={
        <>
          <Cap c="#1c1410" />
          <Bx p={[0, 0.1, 0.07]} s={[0.15, 0.04, 0.09]} c="#1c1410" r={[-0.4, 0, 0]} />
        </>
      }
      body={<Bx p={[0, 0.29, 0.072]} s={[0.07, 0.04, 0.005]} c="#1b6b3a" />}
    />
  );
}

function Naruto() {
  return (
    <Chibi
      skin="#f1c9a5"
      top="#f08c1a"
      bottom="#f08c1a"
      shoes="#1d3b8f"
      right="forward"
      rightItem={
        <group position={[0, -0.09, 0]}>
          <Sp r={0.06} c="#9fe3ff" e="#38bdf8" ei={1.2} />
          <Ring r={0.07} t={0.008} c="#e8fbff" e="#9fe3ff" rot={[0.4, 0.2, 0]} />
        </group>
      }
      left="hip"
      head={
        <>
          <Cap c="#f6d33b" reach={0.4} />
          <Band />
          <Spikes
            c="#f6d33b"
            list={[
              [-0.1, 0.1, 0, 0, 0.9, 0.13],
              [0.1, 0.1, 0, 0, -0.9, 0.13],
              [-0.05, 0.13, 0.02, 0.25, 0.4, 0.13],
              [0.05, 0.13, 0.02, 0.25, -0.4, 0.13],
              [0, 0.135, -0.04, -0.3, 0, 0.14],
              [-0.11, 0.0, -0.07, -0.5, 0.9, 0.11],
              [0.11, 0.0, -0.07, -0.5, -0.9, 0.11],
            ]}
          />
          {[-1, 1].flatMap((s) =>
            [-0.012, 0.012, 0.036].map((y) => (
              <Bx key={`${s}${y}`} p={[s * 0.1, y - 0.015, 0.088]} s={[0.04, 0.006, 0.004]} c="#3b2a1e" r={[0, s * -0.7, 0]} />
            )),
          )}
        </>
      }
      body={<Bx p={[0, 0.385, 0]} s={[0.226, 0.04, 0.146]} c="#1d3b8f" />}
    />
  );
}

function Sasuke() {
  return (
    <Chibi
      skin="#f3d3bd"
      top="#4a5a85"
      bottom="#e9ecf5"
      shoes="#1d3b8f"
      right="down"
      left="hip"
      head={
        <>
          <Cap c="#16162b" reach={0.5} />
          <Band plate="#c9d1d9" />
          <Spikes
            c="#16162b"
            list={[
              [0, 0.08, -0.1, -1.0, 0, 0.16],
              [-0.07, 0.06, -0.1, -0.9, 0.5, 0.15],
              [0.07, 0.06, -0.1, -0.9, -0.5, 0.15],
              [-0.12, 0.0, -0.07, -0.4, 0.9, 0.12],
              [0.12, 0.0, -0.07, -0.4, -0.9, 0.12],
            ]}
          />
          <Bx p={[-0.07, 0.04, 0.125]} s={[0.04, 0.07, 0.01]} c="#16162b" r={[0, 0, 0.3]} />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.39, 0]} s={[0.226, 0.05, 0.146]} c="#2f3a5c" />
          <Bx p={[0, 0.235, 0]} s={[0.228, 0.03, 0.146]} c="#6b4fa3" />
          <Bx p={[-0.02, 0.33, -0.09]} s={[0.022, 0.34, 0.022]} c="#2b2b33" r={[0, 0, 0.7]} />
        </>
      }
    />
  );
}

function Sakura() {
  return (
    <Chibi
      skin="#f4cdb0"
      top="#d6283b"
      bottom="#2c7a4b"
      shoes="#3a2a2a"
      eyes="#2f9e5a"
      right="up"
      left="out"
      head={
        <>
          <Cap c="#f4a6b8" reach={0.5} />
          {[-1, 1].map((s) => (
            <Sp key={s} p={[s * 0.115, -0.05, 0.0]} r={0.05} c="#f4a6b8" s={[0.9, 1.5, 1]} />
          ))}
          <Ring p={[0, 0.06, 0]} r={0.135} t={0.015} c="#c1272d" />
        </>
      }
      body={
        <>
          <Disc p={[0, 0.32, 0.072]} r={0.04} c="#ffffff" />
          <Cy p={[0, 0.2, 0]} r={0.11} r2={0.13} h={0.04} c="#f0a8b8" />
        </>
      }
    />
  );
}

function Doraemon() {
  return (
    <Chibi
      skin="#1b8fe0"
      top="#1b8fe0"
      bottom="#1b8fe0"
      shoes="#f8fafc"
      hand="#ffffff"
      torsoW={0.25}
      torsoD={0.17}
      eyes="#1b8fe0"
      right="out"
      head={
        <>
          <Sp p={[0, -0.02, 0.06]} r={0.12} c="#ffffff" s={[1, 0.88, 0.62]} />
          {[-1, 1].map((s) => (
            <group key={s}>
              <Sp p={[s * 0.035, 0.075, 0.12]} r={0.036} c="#ffffff" s={[1, 1.25, 0.4]} />
              <Sp p={[s * 0.03, 0.07, 0.133]} r={0.012} c="#111111" />
              {[-0.02, 0.0, 0.02].map((y) => (
                <Bx key={y} p={[s * 0.1, y - 0.03, 0.1]} s={[0.07, 0.005, 0.004]} c="#222222" r={[0, 0, s * y * 4]} />
              ))}
            </group>
          ))}
          <Sp p={[0, 0.032, 0.142]} r={0.022} c="#e11d2a" />
          <Bx p={[0, -0.03, 0.137]} s={[0.005, 0.045, 0.004]} c="#222222" />
          <Bx p={[0, -0.055, 0.132]} s={[0.07, 0.006, 0.004]} c="#7a1d1d" />
        </>
      }
      body={
        <>
          <Sp p={[0, 0.29, 0.05]} r={0.1} c="#ffffff" s={[0.95, 0.85, 0.45]} />
          <Bx p={[0, 0.27, 0.118]} s={[0.1, 0.005, 0.004]} c="#444444" />
          <Ring p={[0, 0.41, 0]} r={0.085} t={0.02} c="#e11d2a" />
          <Sp p={[0, 0.385, 0.095]} r={0.028} c="#facc15" metal={0.5} rough={0.3} />
          <Sp p={[0, 0.22, -0.11]} r={0.032} c="#e11d2a" />
        </>
      }
    />
  );
}

function Nobita() {
  return (
    <Chibi
      skin="#f2c9a4"
      top="#f4d23c"
      bottom="#1f3a7a"
      shoes="#f8fafc"
      left="hip"
      head={
        <>
          <Cap c="#111111" reach={0.5} />
          {[-1, 1].map((s) => (
            <Ring key={s} p={[s * 0.052, 0.005, 0.128]} r={0.04} t={0.008} c="#222222" rot={[0, 0, 0]} />
          ))}
          <Bx p={[0, 0.008, 0.132]} s={[0.03, 0.006, 0.006]} c="#222222" />
        </>
      }
    />
  );
}

function Xuka() {
  return (
    <Chibi
      skin="#f4cdb0"
      top="#f08fb0"
      bottom="#f4cdb0"
      shoes="#c1272d"
      right="out"
      left="down"
      sleeve="#f08fb0"
      head={
        <>
          <Cap c="#141414" reach={0.5} />
          {[-1, 1].map((s) => (
            <Sp key={s} p={[s * 0.118, -0.05, 0.01]} r={0.05} c="#141414" s={[0.85, 1.5, 1]} />
          ))}
          <Bx p={[0, 0.085, 0.12]} s={[0.15, 0.04, 0.03]} c="#141414" r={[-0.3, 0, 0]} />
        </>
      }
      body={<Cy p={[0, 0.2, 0]} r={0.1} r2={0.15} h={0.1} c="#f08fb0" />}
    />
  );
}

function Trump() {
  return (
    <Chibi
      skin="#f0c8a8"
      top="#1a2a4f"
      bottom="#1a2a4f"
      shoes="#111111"
      right="out"
      head={
        <>
          <Cap c="#f2cf66" />
          <Bx p={[0.02, 0.1, 0.075]} s={[0.17, 0.045, 0.1]} c="#f2cf66" r={[-0.35, 0, 0.1]} />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.32, 0.001]} s={[0.07, 0.15, 0.143]} c="#f4f4f4" />
          <Bx p={[0, 0.3, 0.074]} s={[0.032, 0.14, 0.006]} c="#d11f2a" />
        </>
      }
    />
  );
}

function Vuong() {
  return (
    <Chibi
      skin="#e9bf98"
      top="#23272e"
      bottom="#23272e"
      shoes="#111111"
      right="hip"
      head={
        <>
          <Cap c="#111111" reach={0.47} />
          <Bx p={[-0.02, 0.1, 0.07]} s={[0.12, 0.03, 0.08]} c="#111111" r={[-0.35, 0, -0.15]} />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.32, 0.001]} s={[0.07, 0.15, 0.143]} c="#f4f4f4" />
          <Bx p={[0, 0.3, 0.074]} s={[0.03, 0.13, 0.006]} c="#2a5fa8" />
        </>
      }
    />
  );
}

function IronMan() {
  const red = '#b71c1c';
  const gold = '#e0a526';
  return (
    <Chibi
      skin={red}
      top={red}
      bottom={red}
      shoes={gold}
      hand={gold}
      right="down"
      left="forward"
      leftItem={<Disc p={[0, -0.04, 0]} r={0.035} c="#e8fbff" e="#38bdf8" ei={1.6} />}
      topMat={{ metal: 0.5, rough: 0.35 }}
      eyes={red}
      head={
        <>
          <Sp p={[0, -0.02, 0.07]} r={0.12} c={gold} s={[0.9, 0.95, 0.55]} metal={0.7} rough={0.3} />
          {[-1, 1].map((s) => (
            <Bx key={s} p={[s * 0.045, 0.02, 0.134]} s={[0.04, 0.014, 0.01]} c="#e8fbff" e="#bdf1ff" ei={1.5} />
          ))}
        </>
      }
      body={
        <>
          <Disc p={[0, 0.325, 0.073]} r={0.03} c="#e8fbff" e="#38bdf8" ei={1.6} />
          <Bx p={[0, 0.375, 0]} s={[0.226, 0.03, 0.146]} c={gold} metal={0.7} rough={0.3} />
          <Bx p={[0, 0.215, 0.0]} s={[0.226, 0.03, 0.146]} c={gold} metal={0.7} rough={0.3} />
        </>
      }
    />
  );
}

function Captain() {
  const blue = '#1f3f8f';
  return (
    <Chibi
      skin="#e9bd96"
      top={blue}
      bottom={blue}
      shoes="#a01020"
      hand="#a01020"
      right="down"
      left="hip"
      head={
        <>
          <Cap c={blue} reach={0.5} />
          <Bx p={[0, 0.075, 0.125]} s={[0.03, 0.035, 0.01]} c="#f8fafc" />
          {[-1, 1].map((s) => (
            <Bx key={s} p={[s * 0.128, 0.03, 0.02]} s={[0.012, 0.06, 0.025]} c="#f8fafc" />
          ))}
        </>
      }
      body={
        <>
          <Disc p={[0, 0.335, 0.073]} r={0.04} c="#f8fafc" />
          {[0.255, 0.275].map((y, i) => (
            <Bx key={y} p={[0, y, 0]} s={[0.226, 0.014, 0.146]} c={i ? '#f8fafc' : '#c1121f'} />
          ))}
          <group position={[-0.17, 0.27, 0.1]}>
            <Disc p={[0, 0, 0]} r={0.12} c="#c1121f" />
            <Disc p={[0, 0, 0.008]} r={0.092} c="#f8fafc" />
            <Disc p={[0, 0, 0.016]} r={0.065} c="#c1121f" />
            <Disc p={[0, 0, 0.024]} r={0.04} c={blue} />
            <Disc p={[0, 0, 0.032]} r={0.02} c="#f8fafc" />
          </group>
        </>
      }
    />
  );
}

function Thor() {
  return (
    <Chibi
      skin="#e2b48f"
      top="#7b8794"
      bottom="#3b3b46"
      shoes="#5b3a29"
      sleeve="#e2b48f"
      torsoW={0.24}
      right="up"
      left="hip"
      rightItem={
        <group>
          <Cy p={[0, -0.07, 0]} r={0.013} h={0.14} c="#5b3a29" />
          <Bx p={[0, -0.165, 0]} s={[0.14, 0.075, 0.075]} c="#9aa3ad" metal={0.8} rough={0.3} />
        </group>
      }
      armExtra={<Cy p={[0, -0.12, 0]} r={0.037} h={0.06} c="#5b3a29" />}
      topMat={{ metal: 0.5, rough: 0.4 }}
      head={
        <>
          <Cap c="#e0b84a" reach={0.5} />
          <LongHair c="#e0b84a" len={1.5} />
          <Bx p={[0, -0.08, 0.07]} s={[0.15, 0.05, 0.06]} c="#d2a93f" />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.27, -0.09]} s={[0.26, 0.36, 0.018]} c="#b8172a" r={[0.1, 0, 0]} />
          {[-0.05, 0.05].map((x) => (
            <Disc key={x} p={[x, 0.33, 0.073]} r={0.025} c="#d8dee4" metal={0.8} rough={0.3} />
          ))}
        </>
      }
    />
  );
}

function Batman() {
  const black = '#1b1c21';
  return (
    <Chibi
      skin="#e2b48f"
      top="#2a2d34"
      bottom="#2a2d34"
      shoes={black}
      hand={black}
      sleeve="#2a2d34"
      eyes="#e2b48f"
      left="hip"
      right="hip"
      head={
        <>
          <mesh castShadow>
            <sphereGeometry args={[0.137, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
            <Mat c={black} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Co p={[s * 0.07, 0.155, 0]} r={0.035} h={0.1} c={black} seg={4} />
              <Bx p={[s * 0.05, 0.02, 0.131]} s={[0.05, 0.014, 0.01]} c="#ffffff" e="#ffffff" ei={0.8} r={[0, 0, s * -0.25]} />
            </group>
          ))}
        </>
      }
      body={
        <>
          <Sp p={[0, 0.33, 0.072]} r={0.04} c="#f2c230" s={[1.3, 0.6, 0.12]} />
          <Bx p={[0, 0.245, 0]} s={[0.226, 0.03, 0.146]} c="#d7a21a" />
          <Bx p={[0, 0.27, -0.09]} s={[0.29, 0.38, 0.018]} c={black} r={[0.12, 0, 0]} />
        </>
      }
    />
  );
}

function Superman() {
  return (
    <Chibi
      skin="#e9bd96"
      top="#1e4fc4"
      bottom="#1e4fc4"
      shoes="#c1121f"
      hand="#e9bd96"
      right="up"
      left="hip"
      head={
        <>
          <Cap c="#15151a" reach={0.48} />
          <Sp p={[0.03, 0.12, 0.09]} r={0.028} c="#15151a" />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.215, 0]} s={[0.226, 0.075, 0.146]} c="#c1121f" />
          <Bx p={[0, 0.245, 0]} s={[0.228, 0.022, 0.148]} c="#f2c230" />
          <Bx p={[0, 0.33, 0.073]} s={[0.075, 0.075, 0.006]} c="#f2c230" r={[0, 0, Math.PI / 4]} />
          <Bx p={[0, 0.33, 0.077]} s={[0.045, 0.045, 0.006]} c="#c1121f" r={[0, 0, Math.PI / 4]} />
          <Bx p={[0, 0.27, -0.09]} s={[0.26, 0.4, 0.018]} c="#c1121f" r={[0.15, 0, 0]} />
        </>
      }
    />
  );
}

function WonderWoman() {
  const gold = '#f2c230';
  return (
    <Chibi
      skin="#e3b08a"
      top="#c8102e"
      bottom="#e3b08a"
      shoes="#b01030"
      sleeve="#e3b08a"
      right="out"
      left="hip"
      armExtra={<Cy p={[0, -0.12, 0]} r={0.037} h={0.04} c="#d8dee4" metal={0.9} rough={0.2} />}
      head={
        <>
          <Cap c="#1a1018" reach={0.5} />
          <LongHair c="#1a1018" len={1.7} />
          <Bx p={[0, 0.065, 0.133]} s={[0.1, 0.022, 0.012]} c={gold} metal={0.8} rough={0.3} />
          <Bx p={[0, 0.09, 0.13]} s={[0.025, 0.04, 0.01]} c={gold} metal={0.8} rough={0.3} r={[0, 0, Math.PI / 4]} />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.355, 0.072]} s={[0.12, 0.035, 0.006]} c={gold} metal={0.8} rough={0.3} />
          <Cy p={[0, 0.2, 0]} r={0.105} r2={0.15} h={0.1} c="#1c3f94" />
          {[-0.07, 0, 0.07].map((x) => (
            <Disc key={x} p={[x, 0.2, 0.135]} r={0.014} c="#ffffff" />
          ))}
          <Ring p={[-0.13, 0.22, 0.03]} r={0.045} t={0.01} c={gold} rot={[0.4, 0.6, 0]} metal={0.8} rough={0.3} />
        </>
      }
    />
  );
}

function Jensen() {
  return (
    <Chibi
      skin="#e7bf9b"
      top="#16161a"
      bottom="#1a1a1f"
      shoes="#2a2a2e"
      topMat={{ metal: 0.45, rough: 0.3 }}
      right="forward"
      left="down"
      torsoW={0.23}
      rightItem={
        <group position={[0, -0.08, 0]}>
          <Bx s={[0.1, 0.13, 0.018]} c="#76b900" />
          {[-0.025, 0.025].map((x) => (
            <Cy key={x} p={[x, -0.01, 0.012]} r={0.022} h={0.01} c="#111111" rot={[Math.PI / 2, 0, 0]} />
          ))}
        </group>
      }
      head={
        <>
          <Cap c="#2a2a30" reach={0.48} />
          <Bx p={[0.03, 0.105, 0.065]} s={[0.15, 0.035, 0.09]} c="#3a3a42" r={[-0.35, 0, 0.12]} />
          <Bx p={[0, 0.0, 0]} s={[0.001, 0.001, 0.001]} c="#000000" />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.32, 0.001]} s={[0.05, 0.15, 0.143]} c="#f4f4f4" />
          {[-1, 1].map((s) => (
            <Bx key={s} p={[s * 0.035, 0.34, 0.073]} s={[0.035, 0.11, 0.008]} c="#0c0c0f" metal={0.5} rough={0.25} r={[0, 0, s * 0.12]} />
          ))}
          <Bx p={[0, 0.3, 0.073]} s={[0.006, 0.12, 0.004]} c="#6b6b72" />
        </>
      }
    />
  );
}

function Kratos() {
  const ash = '#d9d6cf';
  return (
    <Chibi
      skin={ash}
      top={ash}
      bottom="#6a4a35"
      shoes="#4a3224"
      sleeve={ash}
      torsoW={0.26}
      right="out"
      left="hip"
      eyes="#2a2a2a"
      rightItem={
        <group>
          <Cy p={[0, -0.1, 0]} r={0.012} h={0.2} c="#b8c4cc" metal={0.7} rough={0.3} />
          <Bx p={[0.055, -0.19, 0]} s={[0.11, 0.1, 0.014]} c="#cfe6f2" metal={0.6} rough={0.25} />
          <Bx p={[-0.04, -0.19, 0]} s={[0.05, 0.05, 0.014]} c="#8fb4cc" metal={0.6} rough={0.3} />
        </group>
      }
      armExtra={<Cy p={[0, -0.12, 0]} r={0.039} h={0.07} c="#5b3a29" />}
      head={
        <>
          <Bx p={[-0.035, 0.005, 0.128]} s={[0.035, 0.19, 0.012]} c="#b3121f" r={[0, 0, 0.08]} />
          <Bx p={[0, -0.08, 0.075]} s={[0.15, 0.075, 0.075]} c="#cfcfc9" />
          <Bx p={[0.035, 0.045, 0.135]} s={[0.05, 0.012, 0.008]} c="#2a2a2a" r={[0, 0, -0.25]} />
          <Bx p={[-0.035, 0.045, 0.135]} s={[0.05, 0.012, 0.008]} c="#2a2a2a" r={[0, 0, 0.25]} />
        </>
      }
      body={
        <>
          <Bx p={[0, 0.32, 0]} s={[0.05, 0.3, 0.146]} c="#5b3a29" r={[0, 0, 0.5]} />
          <Bx p={[0, 0.235, 0]} s={[0.265, 0.03, 0.146]} c="#3a2a20" />
          <Bx p={[0, 0.17, 0.075]} s={[0.12, 0.1, 0.01]} c="#8a5a3a" />
        </>
      }
    />
  );
}

function Spiderman() {
  const red = '#c1121f';
  const blue = '#1d3a8a';
  return (
    <Chibi
      skin={red}
      top={red}
      bottom={blue}
      shoes={red}
      hand={red}
      legSpread={0.08}
      left="forward"
      right="back"
      eyes={red}
      leftItem={<Cy p={[0, -0.1, 0]} r={0.006} h={0.2} c="#f8fafc" />}
      head={
        <>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Sp p={[s * 0.052, 0.025, 0.112]} r={0.04} c="#111111" s={[1.15, 0.8, 0.4]} />
              <Sp p={[s * 0.052, 0.025, 0.12]} r={0.034} c="#f8fafc" s={[1.15, 0.8, 0.4]} />
            </group>
          ))}
          <Bx p={[0, 0.1, 0.1]} s={[0.003, 0.05, 0.003]} c="#7a0c14" />
          <Bx p={[0, 0.0, 0.134]} s={[0.003, 0.1, 0.003]} c="#7a0c14" />
        </>
      }
      body={
        <>
          {[-1, 1].map((s) => (
            <Bx key={s} p={[s * 0.085, 0.32, 0]} s={[0.05, 0.15, 0.143]} c={blue} />
          ))}
          <Sp p={[0, 0.335, 0.074]} r={0.018} c="#111111" s={[1, 1.4, 0.3]} />
          {[-1, 1].flatMap((s) => [-0.5, 0.5].map((a) => (
            <Bx key={`${s}${a}`} p={[s * 0.03, 0.335 + a * 0.012, 0.075]} s={[0.04, 0.004, 0.003]} c="#111111" r={[0, 0, s * a * 0.8]} />
          )))}
        </>
      }
    />
  );
}

// --- board-game pieces (painted in the player's colour) ---------------------------------
let horseGeo = null;
/** A stylised horse head on a turned pedestal; shared geometry, built on first use. */
function horseGeometry() {
  if (horseGeo) return horseGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-2.2, -3.2);
  shape.bezierCurveTo(-2.4, -1.2, -1.6, 0.2, -0.6, 1.1);
  shape.bezierCurveTo(-1.6, 0.9, -2.7, 0.6, -3.3, 1.2);
  shape.bezierCurveTo(-3.9, 1.8, -3.2, 2.7, -2.2, 3.3);
  shape.bezierCurveTo(-1.2, 4, -0.4, 4.9, 0.6, 5.1);
  shape.lineTo(0.8, 6);
  shape.lineTo(1.7, 4.9);
  shape.bezierCurveTo(3.2, 4.4, 3.9, 2.6, 3.6, 0.4);
  shape.bezierCurveTo(3.4, -1.2, 2.6, -2, 2.6, -3.2);
  shape.closePath();
  const head = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 3, curveSegments: 10 });
  head.translate(0, 3.2, -0.8);
  head.scale(0.05, 0.05, 0.05);
  head.rotateY(Math.PI / 2); // the nose (−x in the drawing) faces front (+z), like every figure
  const pedestal = new THREE.LatheGeometry(
    [[0, 0], [0.15, 0], [0.155, 0.03], [0.12, 0.06], [0.09, 0.1], [0.085, 0.13], [0, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  );
  horseGeo = { head, pedestal };
  return horseGeo;
}

function Horse({ color = '#c8a165' }) {
  const g = horseGeometry();
  return (
    <group>
      <mesh geometry={g.pedestal} castShadow>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh geometry={g.head} position={[0, 0.12, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
      </mesh>
    </group>
  );
}

/** The plain pawn: a cone with a ball on top. */
function Classic({ color = '#c8a165' }) {
  return (
    <group>
      <mesh position={[0, 0.17, 0]} castShadow>
        <coneGeometry args={[0.12, 0.34, 16]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.38, 0]} castShadow>
        <sphereGeometry args={[0.1, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
    </group>
  );
}

const FIGURES = {
  messi: Messi,
  ronaldo: Ronaldo,
  naruto: Naruto,
  sasuke: Sasuke,
  sakura: Sakura,
  doraemon: Doraemon,
  nobita: Nobita,
  xuka: Xuka,
  trump: Trump,
  vuong: Vuong,
  ironman: IronMan,
  captain: Captain,
  thor: Thor,
  batman: Batman,
  superman: Superman,
  wonderwoman: WonderWoman,
  jensen: Jensen,
  kratos: Kratos,
  spiderman: Spiderman,
  horse: Horse,
  classic: Classic,
};

/**
 * A figure standing on a disc in the player's colour. Pieces (the horse, the classic pawn)
 * are painted in that colour too. `fallback` is what players without a pick get
 * (see resolveVariant); without one they get a stable character from their id.
 */
export function Figure({ variant, playerId, color, base = true, fallback = null, rig = null, hand = null }) {
  const id = variant === 'classic' ? 'classic' : resolveVariant(variant, playerId, fallback);
  const Model = FIGURES[id];
  if (!Model) return null;
  const figure = (
    <group>
      {base && (
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.19, 0.06, 20]} />
          <meshStandardMaterial color={color} />
        </mesh>
      )}
      <group position={[0, base ? 0.06 : 0, 0]}>
        <Model color={color} />
      </group>
    </group>
  );
  if (!rig) return figure;
  return <RigContext.Provider value={{ joints: rig, hand }}>{figure}</RigContext.Provider>;
}

function Turntable({ children }) {
  const ref = useRef();
  useFrame((_, dt) => {
    ref.current.rotation.y += dt * 0.8;
  });
  return <group ref={ref}>{children}</group>;
}

/** Small self-contained 3D view of one figure, for the lobby. */
export function CharacterPreview({ variant, color, className = 'h-full w-full' }) {
  return (
    <div className={className}>
      <Canvas
        camera={{ position: [0, 0.62, 1.95], fov: 32 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, 0.43, 0)}
      >
        <hemisphereLight args={['#fff7ed', '#3d1218', 1.3]} />
        <directionalLight position={[2, 4, 3]} intensity={2} />
        <group>
          <Turntable>
            <Figure variant={variant} color={color} />
          </Turntable>
        </group>
      </Canvas>
    </div>
  );
}
