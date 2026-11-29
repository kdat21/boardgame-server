// The board as a 3D tabletop. Same grid as the 2D board (one cell = one world
// unit, x = column − 7, z = row − 7), seen from this player's side.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraRig, Figure } from '@boardgames/ui/three';
import * as THREE from 'three';
import { CENTER, GATE, HOME_START, SEATS, STABLE_CENTER, STABLE_SLOTS, TRACK, boardCells, cellOf, isOnTrack } from '@games/co-ca-ngua-engine';
import { useNgua } from '../store.js';
import { actions } from '../socket.js';
import { DEFAULT_PIECE, useBoardView } from '../view.js';

const CELLS = boardCells();
const HOME = [0, 17.5, 12.5];
const TARGET = [0, 0, 0.8];
const TOP = 0.26; // height of the board surface
const world = ([r, c]) => [c - 7, r - 7];

// --- shared geometry ------------------------------------------------------------
const GEO = {
  cell: new THREE.CylinderGeometry(0.43, 0.43, 0.06, 32),
  cellTop: new THREE.CylinderGeometry(0.33, 0.33, 0.065, 32),
  home: new THREE.BoxGeometry(0.84, 0.07, 0.84),
  ring: new THREE.TorusGeometry(0.42, 0.045, 10, 40),
  slot: new THREE.RingGeometry(0.42, 0.5, 32),
  arrow: (() => {
    const s = new THREE.Shape();
    s.moveTo(0.2, 0);
    s.lineTo(-0.14, 0.16);
    s.lineTo(-0.14, -0.16);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  })(),
};

const numberTextures = new Map();
function numberTexture(n) {
  if (numberTextures.has(n)) return numberTextures.get(n);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  numberTextures.set(n, tex);
  return tex;
}

// --- board ------------------------------------------------------------------------
function Stable({ seat, v }) {
  const color = v.color(seat);
  const player = v.bySeat[seat];
  const [x, z] = world(v.view(STABLE_CENTER[seat]));
  const active = player && v.s.currentId === player.id && v.s.phase === 'playing';
  const glow = useRef();
  useFrame(({ clock }) => {
    if (glow.current) glow.current.emissiveIntensity = active ? 0.25 + 0.25 * Math.sin(clock.elapsedTime * 4) : 0;
  });
  return (
    <group position={[x, TOP, z]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[5.6, 0.04, 5.6]} />
        <meshStandardMaterial ref={glow} color={color} emissive={color} transparent opacity={player ? 0.55 : 0.25} roughness={0.8} />
      </mesh>
      {STABLE_SLOTS[seat].map((slot, i) => {
        const [sx, sz] = world(v.view(slot));
        return (
          <mesh key={i} position={[sx - x, 0.05, sz - z]} rotation={[-Math.PI / 2, 0, 0]}>
            <primitive object={GEO.slot} attach="geometry" />
            <meshStandardMaterial color="#fffaf0" transparent opacity={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}

function Cells({ v }) {
  return CELLS.map((cell) => {
    const [x, z] = world(v.view([cell.r, cell.c]));
    const color = v.color(cell.seat);
    const key = `${cell.kind}-${cell.r}-${cell.c}`;
    if (cell.kind === 'home') {
      return (
        <group key={key} position={[x, TOP + 0.035, z]}>
          <mesh geometry={GEO.home} receiveShadow castShadow>
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.6, 0.6]} />
            <meshBasicMaterial map={numberTexture(cell.index)} transparent />
          </mesh>
        </group>
      );
    }
    const strong = cell.kind !== 'track';
    let arrowAngle = 0;
    if (cell.kind === 'start') {
      const [nx, nz] = world(v.view(TRACK[(cell.index + 1) % TRACK.length]));
      arrowAngle = Math.atan2(-(nz - z), nx - x);
    }
    return (
      <group key={key} position={[x, TOP + 0.03, z]}>
        <mesh geometry={GEO.cell} receiveShadow>
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
        {!strong && (
          <mesh geometry={GEO.cellTop} receiveShadow>
            <meshStandardMaterial color="#fffaf0" roughness={0.7} />
          </mesh>
        )}
        {cell.kind === 'gate' && (
          <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.16, 24]} />
            <meshBasicMaterial color="#fffaf0" />
          </mesh>
        )}
        {cell.kind === 'start' && (
          <mesh geometry={GEO.arrow} position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, arrowAngle]}>
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        )}
      </group>
    );
  });
}

function Center({ v }) {
  const [cx, cz] = world(CENTER);
  const tris = useMemo(() => {
    const h = 0.5;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
    return [0, 1, 2, 3].map((side) => {
      const a = corners[side];
      const b = corners[(side + 1) % 4];
      const s = new THREE.Shape();
      s.moveTo(a[0], -a[1]);
      s.lineTo(b[0], -b[1]);
      s.lineTo(0, 0);
      s.closePath();
      return { side, geo: new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }) };
    });
  }, []);
  return tris.map(({ side, geo }) => {
    const seat = [0, 1, 2, 3].find((s) => {
      const [r, c] = v.view(cellOf(s, HOME_START + 5));
      return side === 0 ? r < 7 : side === 1 ? c > 7 : side === 2 ? r > 7 : c < 7;
    });
    return (
      <mesh key={side} geometry={geo} position={[cx, TOP, cz]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <meshStandardMaterial color={v.color(seat)} roughness={0.5} />
      </mesh>
    );
  });
}

function Table() {
  return (
    <group>
      <mesh position={[0, TOP / 2 - 0.02, 0]} receiveShadow castShadow>
        <boxGeometry args={[15.8, TOP, 15.8]} />
        <meshStandardMaterial color="#7a4a24" roughness={0.75} />
      </mesh>
      <mesh position={[0, TOP + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[15.3, 15.3]} />
        <meshStandardMaterial color="#f3ead6" roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[30, 64]} />
        <meshStandardMaterial color="#3a1216" roughness={1} />
      </mesh>
    </group>
  );
}

// --- pieces -------------------------------------------------------------------------
// Board pieces are the shared lobby figures, scaled up to fill a square.
const PIECE_SCALE = 1.6;

function Horse({ color, variant, playerId, x, z, heading, movable, selected, walking, onClick, onHover }) {
  const group = useRef();
  const ring = useRef();
  const anim = useRef({ from: new THREE.Vector3(x, 0, z), to: new THREE.Vector3(x, 0, z), t: 1 });

  useEffect(() => {
    const a = anim.current;
    const now = group.current ? group.current.position.clone().setY(0) : new THREE.Vector3(x, 0, z);
    a.from.copy(now);
    a.to.set(x, 0, z);
    a.t = 0;
  }, [x, z]);

  useFrame((_, dt) => {
    const a = anim.current;
    const g = group.current;
    if (!g) return;
    const dist = a.from.distanceTo(a.to);
    a.t = Math.min(1, a.t + dt / (dist > 2.5 ? 0.45 : 0.15));
    const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - (-2 * a.t + 2) ** 2 / 2;
    g.position.lerpVectors(a.from, a.to, e);
    g.position.y = TOP + 0.06 + Math.sin(Math.PI * a.t) * Math.min(1.4, 0.35 + dist * 0.25);
    const want = heading;
    g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 10);
    if (ring.current) {
      ring.current.visible = movable;
      const s = selected ? 1.15 : 1 + 0.12 * Math.sin(performance.now() / 160);
      ring.current.scale.setScalar(s);
    }
  });

  const scale = walking ? 1.12 : 1;
  return (
    <group
      ref={group}
      position={[x, TOP + 0.06, z]}
      onClick={(e) => {
        if (!movable) return;
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        if (!movable) return;
        e.stopPropagation();
        onHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        if (!movable) return;
        onHover(false);
        document.body.style.cursor = '';
      }}
    >
      <group scale={scale * PIECE_SCALE}>
        <Figure variant={variant} playerId={playerId} color={color} fallback={DEFAULT_PIECE} />
      </group>
      <mesh ref={ring} geometry={GEO.ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} visible={false}>
        <meshBasicMaterial color={selected ? '#fff3c4' : '#f5c842'} />
      </mesh>
    </group>
  );
}

function Target({ x, z, capture, onClick }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.material.opacity = 0.45 + 0.3 * Math.sin(clock.elapsedTime * 6);
  });
  return (
    <mesh
      ref={ref}
      position={[x, TOP + 0.12, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <circleGeometry args={[0.46, 32]} />
      <meshBasicMaterial color={capture ? '#e11d48' : '#f5c842'} transparent opacity={0.6} />
    </mesh>
  );
}

function Kick({ x, z }) {
  const ref = useRef();
  const t0 = useRef(null);
  useFrame(({ clock }) => {
    t0.current ??= clock.elapsedTime;
    const t = (clock.elapsedTime - t0.current) / 0.9;
    if (!ref.current) return;
    ref.current.scale.setScalar(0.6 + t * 2.2);
    ref.current.material.opacity = Math.max(0, 1 - t);
  });
  return (
    <mesh ref={ref} geometry={GEO.ring} position={[x, TOP + 0.15, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <meshBasicMaterial color="#e11d48" transparent />
    </mesh>
  );
}

// --- dice ---------------------------------------------------------------------------
const PIP_LAYOUT = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// BoxGeometry material order: +x, −x, +y, −y, +z, −z.
const FACE_VALUES = [3, 4, 1, 6, 2, 5];
// Rotation bringing each value to the top.
const UP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] };

const dieMaterials = FACE_VALUES.map((n) => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fffdf6';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = n === 1 ? '#c81e3a' : '#2b2418';
  for (const i of PIP_LAYOUT[n]) {
    ctx.beginPath();
    ctx.arc(28 + (i % 3) * 36, 28 + Math.floor(i / 3) * 36, n === 1 ? 17 : 12, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
});
const DIE = 0.6;
const dieGeometry = new THREE.BoxGeometry(DIE, DIE, DIE);
const REST_Y = TOP + 0.07 + DIE / 2; // lying on the board, just above the raised squares

// A throw: the die drops from above, bounces a few times with less height each
// time, and slides into its landing spot while its tumbling slows to a stop on
// the rolled face. The path is computed, not simulated, so it always ends
// exactly where it should, face up.
const GRAVITY = 34;
const DROP = 3.1;
const BOUNCES = [0.45, 0.12, 0.03]; // heights of the bounces after the first landing
const fallTime = (h) => Math.sqrt((2 * h) / GRAVITY);
const SEGMENTS = [{ kind: 'fall', h: DROP, dur: fallTime(DROP) }, ...BOUNCES.map((h) => ({ kind: 'bounce', h, dur: 2 * fallTime(h) }))];
const THROW_SECONDS = SEGMENTS.reduce((t, seg) => t + seg.dur, 0);

/** Height above the resting position at time `t` into the throw. */
function throwHeight(t) {
  for (const seg of SEGMENTS) {
    if (t < seg.dur) {
      if (seg.kind === 'fall') return seg.h - 0.5 * GRAVITY * t * t;
      const v0 = Math.sqrt(2 * GRAVITY * seg.h);
      return v0 * t - 0.5 * GRAVITY * t * t;
    }
    t -= seg.dur;
  }
  return 0;
}

const _axis = new THREE.Vector3();
const _spin = new THREE.Quaternion();
const _final = new THREE.Quaternion();
const _yaw = new THREE.Quaternion();
const _up = new THREE.Quaternion();
const _euler = new THREE.Euler();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function Die3D({ value, nonce, land, from, used }) {
  const mesh = useRef();
  const materials = useMemo(() => dieMaterials.map((m) => m.clone()), []);
  const st = useRef({ t: Infinity, yaw: Math.random() * Math.PI * 2, axis: new THREE.Vector3(1, 0, 0), turns: 0 });

  useEffect(() => {
    if (!nonce) return;
    const s = st.current;
    s.t = 0;
    s.yaw = Math.random() * Math.PI * 2;
    s.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    s.turns = (3 + Math.random() * 3) * Math.PI * 2;
  }, [nonce]);

  useEffect(() => {
    materials.forEach((m) => {
      m.transparent = used;
      m.opacity = used ? 0.45 : 1;
    });
  }, [used, materials]);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const s = st.current;
    if (s.t < THROW_SECONDS) s.t = Math.min(THROW_SECONDS, s.t + dt);
    const t = Math.min(s.t, THROW_SECONDS);
    const k = t / THROW_SECONDS; // 0 → 1 over the throw
    // Slide from the throwing point to the landing spot, slowing down as it goes.
    const glide = 1 - (1 - k) ** 2;
    m.position.set(from[0] + (land[0] - from[0]) * glide, REST_Y + throwHeight(t), from[1] + (land[1] - from[1]) * glide);
    // Tumble around a random axis, unwinding to exactly the rolled face up.
    const [rx, ry, rz] = UP[value] ?? UP[1];
    _up.setFromEuler(_euler.set(rx, ry, rz));
    _yaw.setFromAxisAngle(Y_AXIS, s.yaw);
    _final.multiplyQuaternions(_yaw, _up);
    _axis.copy(s.axis);
    _spin.setFromAxisAngle(_axis, s.turns * (1 - k) ** 2.2);
    m.quaternion.multiplyQuaternions(_spin, _final);
  });

  return <mesh ref={mesh} geometry={dieGeometry} material={materials} castShadow receiveShadow position={[land[0], REST_Y, land[1]]} />;
}

/**
 * The dice are thrown onto the roller's own stable, into its outer corner where
 * no horse stands, and stay there until the next roll.
 */
function Dice({ v }) {
  const dice = useNgua((st) => st.dice);
  const t = v.s.turn;
  const count = v.s.rules.dice;
  const values = t?.dice?.length ? t.dice.map((d) => d.value) : dice.values.length ? dice.values : Array(count).fill(1);
  const roller = v.s.players.find((p) => p.id === dice.playerId) ?? v.me ?? v.s.players[0];
  const [sx, sz] = world(v.view(STABLE_CENTER[roller?.seat ?? 0]));
  const len = Math.hypot(sx, sz) || 1;
  const out = [sx / len, sz / len]; // from the board centre toward this stable's outer corner
  const side = [-out[1], out[0]];
  const showUsed = t?.dice?.length && v.s.turn.stage !== 'roll';
  return values.slice(0, count).map((value, i) => {
    const spread = (i - (count - 1) / 2) * 0.9;
    const land = [sx + out[0] * 2.5 + side[0] * spread, sz + out[1] * 2.5 + side[1] * spread];
    const from = [land[0] - out[0] * 1.8 + side[0] * spread * 0.4, land[1] - out[1] * 1.8 + side[1] * spread * 0.4];
    return <Die3D key={i} value={value} nonce={dice.nonce} land={land} from={from} used={Boolean(showUsed && t.dice[i]?.used)} />;
  });
}

// --- scene ----------------------------------------------------------------------------
/**
 * Camera home for this screen shape: on narrow (portrait) screens the camera
 * backs off so the whole board still fits across.
 */
function useHomeView() {
  const size = useThree((st) => st.size);
  const camera = useThree((st) => st.camera);
  const aspect = size.width / Math.max(1, size.height);
  const scale = Math.round(Math.max(1, 1.05 / aspect) * 20) / 20;
  const home = useMemo(() => HOME.map((c, i) => TARGET[i] + (c - TARGET[i]) * scale), [scale]);
  useEffect(() => {
    camera.position.set(...home);
    camera.lookAt(...TARGET);
  }, [camera, home]);
  return { home, scale };
}

function Scene() {
  const view = useHomeView();
  const v = useBoardView();
  const shown = useNgua((st) => st.shown);
  const walking = useNgua((st) => st.walking);
  const selected = useNgua((st) => st.selected);
  const select = useNgua((st) => st.select);
  const kicks = useNgua((st) => st.kicks);
  const [hover, setHover] = useState(null);
  if (!v) return null;

  const movesOf = (horse) => v.legal.filter((m) => m.horse === horse);
  const focus = selected ?? hover;
  const targets = focus === null ? [] : movesOf(focus);
  const clickHorse = (horse) => {
    const moves = movesOf(horse);
    if (moves.length === 1) actions.move(moves[0]);
    else if (moves.length > 1) select(selected === horse ? null : horse);
  };

  // Place horses; horses sharing a cell are nudged apart.
  const count = new Map();
  const pieces = [];
  for (const p of v.s.players) {
    if (p.seat === null || !shown?.[p.id]) continue;
    shown[p.id].forEach((progress, horse) => {
      const cell = v.view(cellOf(p.seat, progress, horse));
      const key = cell.join();
      const n = count.get(key) ?? 0;
      count.set(key, n + 1);
      // Face the next square along the way, or the centre once off the track.
      const next = isOnTrack(progress) && progress < GATE ? v.view(cellOf(p.seat, progress + 1)) : v.view(CENTER);
      const [x, z] = world(cell);
      const [nx, nz] = world(next);
      const heading = Math.atan2(nx - x, nz - z); // figures face +z
      pieces.push({ p, horse, cell, n, x, z, heading });
    });
  }

  return (
    <>
      <fog attach="fog" args={['#2a0b10', 28 * view.scale, 60 * view.scale]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#fff6e0', '#3a1216', 0.5]} />
      <directionalLight
        position={[6, 14, 8]}
        intensity={1.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <Table />
      {Array.from({ length: SEATS }, (_, seat) => (
        <Stable key={seat} seat={seat} v={v} />
      ))}
      <Cells v={v} />
      <Center v={v} />
      <Dice v={v} />
      {targets.map((m) => {
        const [x, z] = world(v.view(cellOf(v.me.seat, m.to)));
        return <Target key={`${m.horse}-${m.dir}-${m.value}`} x={x} z={z} capture={m.capture.length > 0} onClick={() => actions.move(m)} />;
      })}
      {kicks.map((k) => {
        const [x, z] = world(v.view(k.cell));
        return <Kick key={k.id} x={x} z={z} />;
      })}
      {pieces.map(({ p, horse, cell, n, x, z, heading }) => {
        const total = count.get(cell.join());
        const off = total > 1 ? (n - (total - 1) / 2) * 0.32 : 0;
        const mine = p.id === v.myId;
        const movable = mine && movesOf(horse).length > 0;
        return (
          <Horse
            key={`${p.id}-${horse}`}
            color={p.color}
            variant={p.variant}
            playerId={p.id}
            x={x + off}
            z={z + off * 0.4}
            heading={heading}
            movable={movable}
            selected={mine && selected === horse}
            walking={walking?.playerId === p.id && walking?.horse === horse}
            onClick={() => clickHorse(horse)}
            onHover={(on) => setHover(on ? horse : null)}
          />
        );
      })}
      <CameraRig home={view.home} target={TARGET} panLimit={8} minDistance={7} maxDistance={30 * view.scale} />
    </>
  );
}

export default function Board3D() {
  useEffect(() => () => (document.body.style.cursor = ''), []);
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: HOME, fov: 42 }} onPointerMissed={() => useNgua.getState().select(null)}>
      <color attach="background" args={['#2a0b10']} />
      <Scene />
    </Canvas>
  );
}
