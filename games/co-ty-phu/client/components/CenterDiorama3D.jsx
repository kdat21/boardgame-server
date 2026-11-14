// A tabletop diorama of Vietnam in the middle of the 3D board: a green island in a turquoise
// sea, the Red River and Mekong deltas, Phú Quốc offshore, and every landmark of the board
// (28 tiles: everything except the Cơ hội cards and Campuchia) standing where it belongs.
//
// It reacts to the game:
//   - hover or click a tile on the outer ring and its landmark gets a golden spotlight;
//   - owned tiles grow miniature flags, houses, villas and resorts in their owner's colour
//     around the landmark;
//   - a miniature Super Metro train glides along an elevated track linking every landmark.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { LABELS, RULES, TILE, VIETNAM_NORTH_TO_SOUTH_TILES } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import Landmark from './three/Landmarks';
import { BeachVilla, BigHouse, LandFlag, MediumHouse, SmallHouse, Skyscraper } from './three/Buildings';
import { CENTER_DIORAMA_PLACEMENTS, ISLAND, LAND_OUTLINE, RIVERS, pointInPolygon } from './three/dioramaData';

export { CENTER_DIORAMA_PLACEMENTS };

const SIZE = 10.4; // the diorama fills the board's centre square
const SEA_Y = 0.012;
const LAND_TOP = 0.17;
const LANDMARK_SCALE = 1.15;
const TRACK_Y = LAND_TOP + 0.04; // the metro runs along the ground
const BRIDGE_Y = 0.34; // ...and rises onto a low bridge where it has to cross water

/** The 28 tiles shown in the diorama: no Cơ hội cards, no Campuchia. */
const DIORAMA_TILES = VIETNAM_NORTH_TO_SOUTH_TILES.filter((t) => t.type !== 'secret' && t.id !== 8);

// --- small helpers -----------------------------------------------------------------
const seeded = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const smooth = (points, closed = true, n = 220) =>
  new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal')
    .getPoints(n)
    .map((v) => [v.x, v.z]);

/** Shape in the XY plane that becomes the XZ footprint once the mesh is rotated flat (y -> -z). */
const shapeOf = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));

const scaleAbout = (pts, k) => {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
};

const COAST = smooth(LAND_OUTLINE);
const COAST_SAND = scaleAbout(COAST, 1.04);
const ISLAND_OUTLINE = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2;
  const wobble = 1 + Math.sin(a * 3) * 0.08;
  const x = Math.cos(a) * ISLAND.rx * wobble;
  const z = Math.sin(a) * ISLAND.rz * wobble;
  return [ISLAND.x + x * Math.cos(ISLAND.rot) - z * Math.sin(ISLAND.rot), ISLAND.z + x * Math.sin(ISLAND.rot) + z * Math.cos(ISLAND.rot)];
});
const ISLAND_SMOOTH = smooth(ISLAND_OUTLINE);
const placementList = Object.entries(CENTER_DIORAMA_PLACEMENTS).map(([id, p]) => ({ id: Number(id), ...p }));
const onLand = (x, z) => pointInPolygon(x, z, COAST) || pointInPolygon(x, z, ISLAND_SMOOTH);
const groundAt = (x, z) => (onLand(x, z) ? LAND_TOP : SEA_Y + 0.01);

// --- ocean -------------------------------------------------------------------------
function Ocean() {
  const wave = useRef();
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const rand = seeded(7);
    for (let i = 0; i < 26; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 18 + rand() * 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 6, x + w, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    return tex;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ clock }) => {
    texture.offset.set(clock.elapsedTime * 0.012, clock.elapsedTime * 0.007);
    if (wave.current) wave.current.opacity = 0.2 + Math.sin(clock.elapsedTime * 0.8) * 0.05;
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SEA_Y, 0]} receiveShadow>
        <planeGeometry args={[SIZE, SIZE]} />
        <MeshReflectorMaterial
          color="#13aebf"
          blur={[260, 90]}
          resolution={512}
          mixBlur={1}
          mixStrength={0.7}
          mirror={0.5}
          roughness={0.3}
          metalness={0.15}
          depthScale={0.4}
          minDepthThreshold={0.5}
          maxDepthThreshold={1.5}
        />
      </mesh>
      {/* drifting wave strokes on top of the reflection */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SEA_Y + 0.004, 0]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshBasicMaterial ref={wave} map={texture} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      {/* brass frame */}
      {[
        [0, -SIZE / 2, SIZE + 0.12, 0.12],
        [0, SIZE / 2, SIZE + 0.12, 0.12],
        [-SIZE / 2, 0, 0.12, SIZE],
        [SIZE / 2, 0, 0.12, SIZE],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 0.04, z]}>
          <boxGeometry args={[w, 0.09, d]} />
          <meshStandardMaterial color="#b98a2e" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

// --- land --------------------------------------------------------------------------
const extrude = (pts, depth) =>
  new THREE.ExtrudeGeometry(shapeOf(pts), { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 2, curveSegments: 1 });

function RiverRibbon({ river }) {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(river.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const n = 90;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const w = (river.w[0] + (river.w[1] - river.w[0]) * t) / 2;
      // flows into the sea: the last stretch slopes down to the water
      const fall = THREE.MathUtils.smoothstep(t, 0.8, 1);
      const y = Math.max(SEA_Y + 0.02, LAND_TOP + 0.006 - fall * LAND_TOP);
      pos.push(p.x - tan.z * w, y, p.z + tan.x * w, p.x + tan.z * w, y, p.z - tan.x * w);
      if (i < n) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [river]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#3cc7da" emissive="#0b7a8c" emissiveIntensity={0.35} roughness={0.15} metalness={0.2} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Mountains, forest and the river network, kept clear of the landmarks. */
function Scenery() {
  const riverSamples = useMemo(
    () => RIVERS.flatMap((r) => smooth(r.points, false, 60)),
    [],
  );
  const farFromStuff = (x, z, landmarkGap, riverGap) =>
    placementList.every((p) => Math.hypot(p.x - x, p.z - z) > landmarkGap) &&
    riverSamples.every(([rx, rz]) => Math.hypot(rx - x, rz - z) > riverGap);

  const mountains = useMemo(
    () =>
      [
        [-3.7, -4.6, 0.5, 0.9], [-4.1, -2.9, 0.45, 0.8], [-3.1, -4.9, 0.4, 0.7],
        [-1.0, -0.8, 0.4, 0.7], [-0.8, 0.2, 0.38, 0.65], [-0.9, 1.1, 0.4, 0.7], [-1.3, 3.0, 0.3, 0.5], [-2.7, 2.9, 0.3, 0.45],
        [-3.5, -0.9, 0.35, 0.55],
      ].filter(([x, z]) => pointInPolygon(x, z, COAST) && farFromStuff(x, z, 0.85, 0.3)),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const trees = useMemo(() => {
    const rand = seeded(31);
    const out = [];
    for (let i = 0; i < 900 && out.length < 110; i++) {
      const x = -4.4 + rand() * 7.4;
      const z = -5 + rand() * 10.2;
      const inLand = pointInPolygon(x, z, COAST);
      const onIsle = pointInPolygon(x, z, ISLAND_SMOOTH);
      if (!inLand && !onIsle) continue;
      if (inLand && COAST.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 0.28)) continue;
      if (!farFromStuff(x, z, onIsle ? 0.5 : 0.75, 0.22)) continue;
      out.push({ x, z, s: 0.8 + rand() * 0.7, c: ['#2f7d4f', '#3f8f5a', '#2a6f46', '#4a9a5c'][Math.floor(rand() * 4)] });
    }
    return out;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const treeMesh = useRef();
  useEffect(() => {
    const m = treeMesh.current;
    if (!m) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, LAND_TOP + 0.1 * t.s, t.z);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, color.set(t.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [trees]);

  return (
    <group>
      {mountains.map(([x, z, r, h], i) => (
        <group key={i} position={[x, LAND_TOP, z]}>
          <mesh position={[0, h / 2, 0]} castShadow>
            <coneGeometry args={[r, h, 6]} />
            <meshStandardMaterial color={i % 2 ? '#6f8f67' : '#7b8794'} flatShading />
          </mesh>
          <mesh position={[r * 0.45, h * 0.3, r * 0.2]} castShadow>
            <coneGeometry args={[r * 0.6, h * 0.6, 6]} />
            <meshStandardMaterial color="#5f7f5a" flatShading />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={treeMesh} args={[undefined, undefined, trees.length]} castShadow>
        <coneGeometry args={[0.07, 0.22, 6]} />
        <meshStandardMaterial flatShading />
      </instancedMesh>
      {RIVERS.map((r, i) => (
        <RiverRibbon key={i} river={r} />
      ))}
    </group>
  );
}

function Terrain() {
  const geos = useMemo(
    () => ({
      sand: extrude(COAST_SAND, 0.1),
      grass: extrude(COAST, 0.12),
      isleSand: extrude(scaleAbout(ISLAND_SMOOTH, 1.12), 0.1),
      isleGrass: extrude(ISLAND_SMOOTH, 0.12),
    }),
    [],
  );
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  const flat = [-Math.PI / 2, 0, 0];
  return (
    <group>
      <mesh geometry={geos.sand} rotation={flat} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#efdca8" flatShading />
      </mesh>
      <mesh geometry={geos.grass} rotation={flat} position={[0, 0.02, 0]} receiveShadow castShadow>
        <meshStandardMaterial color="#62b24f" flatShading />
      </mesh>
      <mesh geometry={geos.isleSand} rotation={flat} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#f3e2b4" flatShading />
      </mesh>
      <mesh geometry={geos.isleGrass} rotation={flat} position={[0, 0.02, 0]} receiveShadow castShadow>
        <meshStandardMaterial color="#6cbd57" flatShading />
      </mesh>
      <Scenery />
    </group>
  );
}

// --- landmarks, spotlight, miniatures ------------------------------------------------
/** Grows from nothing with a little overshoot when it first appears. */
function PopIn({ children, position, rotation }) {
  const ref = useRef();
  const start = useRef(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g || g.userData.done) return;
    if (start.current == null) start.current = clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - start.current) / 0.75);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    g.scale.setScalar(Math.max(0.001, 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2));
    if (t >= 1) g.userData.done = true;
  });
  return (
    <group ref={ref} position={position} rotation={rotation} scale={0.001}>
      {children}
    </group>
  );
}

// Where miniatures stand around a landmark: facing outwards, on the near (south) side first.
const SLOT_ANGLES = [0, 0.95, -0.95, 1.9, -1.9];
const SLOT_RADIUS = 0.66;

/** Which miniature goes in which slot for a tile that is owned. */
function miniaturesFor(tile) {
  if (tile.type === TILE.BEACH) return [{ key: 'villa', scale: 0.46, Model: BeachVilla }];
  const level = tile.buildingLevel || 0;
  if (level >= RULES.maxLevel)
    return [
      { key: 'tower', scale: 0.3, Model: Skyscraper },
      { key: 'big', scale: 0.4, Model: BigHouse },
      { key: 'villa2', scale: 0.4, Model: MediumHouse },
      { key: 'villa3', scale: 0.4, Model: BigHouse },
    ];
  if (level === 3) return [{ key: 's', scale: 0.42, Model: SmallHouse }, { key: 'm', scale: 0.42, Model: MediumHouse }, { key: 'b', scale: 0.4, Model: BigHouse }];
  if (level === 2) return [{ key: 's', scale: 0.42, Model: SmallHouse }, { key: 'm', scale: 0.42, Model: MediumHouse }];
  if (level === 1) return [{ key: 's', scale: 0.44, Model: SmallHouse }];
  return [{ key: 'flag', scale: 0.55, Model: LandFlag }];
}

function Miniatures({ tile, color }) {
  const items = miniaturesFor(tile);
  return items.map(({ key, scale, Model }, i) => {
    const a = SLOT_ANGLES[i];
    return (
      // The key includes the owner, so a new owner's buildings pop in again.
      <PopIn key={`${key}:${color}`} position={[Math.sin(a) * SLOT_RADIUS, 0, Math.cos(a) * SLOT_RADIUS]} rotation={[0, a, 0]}>
        <group scale={scale}>
          <Model color={color} />
        </group>
      </PopIn>
    );
  });
}

/** A golden beam and pulsing ring around the landmark of the tile being pointed at. */
function Spotlight({ x, z, strong }) {
  const ring = useRef();
  const beam = useRef();
  const light = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pulse = 0.5 + Math.sin(t * 4) * 0.5;
    if (ring.current) {
      ring.current.scale.setScalar(1 + pulse * 0.16);
      ring.current.material.emissiveIntensity = 1.2 + pulse * 1.4;
    }
    if (beam.current) beam.current.material.opacity = (strong ? 0.2 : 0.13) + pulse * 0.06;
    if (light.current) light.current.intensity = (strong ? 2.2 : 1.4) + pulse * 1.2;
  });
  return (
    <group position={[x, LAND_TOP, z]}>
      <mesh ref={ring} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.028, 8, 40]} />
        <meshStandardMaterial color="#fde047" emissive="#f5c842" emissiveIntensity={1.5} toneMapped={false} />
      </mesh>
      <mesh ref={beam} position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.36, 0.62, 1.6, 28, 1, true]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={light} position={[0, 0.7, 0]} color="#fde68a" distance={3} decay={2} intensity={1.8} />
    </group>
  );
}

function Landmarks() {
  const tiles = useGameStore((s) => s.tiles);
  const players = useGameStore((s) => s.players);
  const hovered = useGameStore((s) => s.hoveredTile);
  const selected = useGameStore((s) => s.selectedTile);
  const setHoveredTile = useGameStore((s) => s.setHoveredTile);
  const setSelectedTile = useGameStore((s) => s.setSelectedTile);

  const focus = hovered ?? selected;
  const focusAt = focus != null ? CENTER_DIORAMA_PLACEMENTS[focus] : null;

  return (
    <>
      {DIORAMA_TILES.map((def) => {
        const place = CENTER_DIORAMA_PLACEMENTS[def.id];
        if (!place) return null;
        const tile = tiles[def.id];
        const owner = tile?.ownerId ? players.find((p) => p.id === tile.ownerId) : null;
        return (
          <group
            key={def.id}
            position={[place.x, groundAt(place.x, place.z), place.z]}
            rotation={[0, place.ry ?? 0, 0]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredTile(def.id);
            }}
            onPointerOut={() => setHoveredTile(null)}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta <= 5) setSelectedTile(def.id);
            }}
          >
            <Landmark id={def.landmarkId} scale={(place.s ?? 1) * LANDMARK_SCALE} />
            {owner && tile && <Miniatures tile={tile} color={owner.color} />}
          </group>
        );
      })}
      {focusAt && <Spotlight key={focus} x={focusAt.x} z={focusAt.z} strong={hovered != null} />}
    </>
  );
}

// --- elevated metro --------------------------------------------------------------------
/**
 * One path through every landmark that does not cross itself: start in the far north, go to the
 * nearest unvisited landmark each time, then untangle with 2-opt until nothing improves.
 */
function routeOrder() {
  const left = placementList.slice();
  let cur = left.splice(left.findIndex((p) => p.id === 1), 1)[0];
  const route = [cur];
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (Math.hypot(left[i].x - cur.x, left[i].z - cur.z) < Math.hypot(left[best].x - cur.x, left[best].z - cur.z)) best = i;
    }
    cur = left.splice(best, 1)[0];
    route.push(cur);
  }
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const next = route[j + 1];
        const delta = d(route[i - 1], route[j]) + (next ? d(route[i], next) : 0) - d(route[i - 1], route[i]) - (next ? d(route[j], next) : 0);
        if (delta < -1e-6) {
          route.splice(i, j - i + 1, ...route.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return route;
}

function MetroTrack() {
  const data = useMemo(() => {
    const route = routeOrder();
    // The track passes beside each landmark, on whichever side is clear of land's edge and of
    // neighbouring landmarks, so it never runs through a building.
    const beside = (p) => {
      let best = null;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = p.x + Math.sin(a) * 0.68;
        const z = p.z - Math.cos(a) * 0.68; // k = 0 is the north side
        if (!onLand(x, z) || COAST.concat(ISLAND_SMOOTH).some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 0.22)) continue;
        const clear = Math.min(...placementList.filter((q) => q.id !== p.id).map((q) => Math.hypot(q.x - x, q.z - z)));
        const score = Math.min(clear, 1.4) - Math.min(k, 16 - k) * 0.02;
        if (!best || score > best.score) best = { x, z, score };
      }
      return best ?? { x: p.x, z: p.z - 0.68 };
    };
    const pts = [];
    route.forEach((p, i) => {
      const q = beside(p);
      const prev = pts[pts.length - 1];
      // water between two stops (the hop out to Phú Quốc): ride a low bridge across it
      if (prev) {
        const mx = (prev.x + q.x) / 2;
        const mz = (prev.z + q.z) / 2;
        if (!onLand(mx, mz)) pts.push(new THREE.Vector3(mx, BRIDGE_Y, mz));
      }
      pts.push(new THREE.Vector3(q.x, TRACK_Y, q.z));
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    curve.arcLengthDivisions = 800;
    const length = curve.getLength();

    // two rails, offset to either side of the centre line
    const samples = curve.getSpacedPoints(420);
    const rail = (side) => {
      const pts = samples.map((p, i) => {
        const tan = curve.getTangentAt(i / (samples.length - 1));
        return new THREE.Vector3(p.x - tan.z * 0.07 * side, p.y, p.z + tan.x * 0.07 * side);
      });
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, 0.018, 5, false);
    };

    // sleepers
    const sleepers = [];
    for (let d = 0.1; d < length; d += 0.2) {
      const u = d / length;
      sleepers.push({ p: curve.getPointAt(u), tan: curve.getTangentAt(u) });
    }
    // pillars, except right next to a landmark
    const pillars = [];
    for (let d = 0.7; d < length; d += 0.6) {
      const p = curve.getPointAt(d / length);
      pillars.push({ x: p.x, z: p.z, y: p.y });
    }
    return { curve, length, rails: [rail(1), rail(-1)], sleepers, pillars };
  }, []);

  useEffect(() => () => data.rails.forEach((g) => g.dispose()), [data]);

  const sleeperMesh = useRef();
  useEffect(() => {
    const m = sleeperMesh.current;
    if (!m) return;
    const dummy = new THREE.Object3D();
    data.sleepers.forEach(({ p, tan }, i) => {
      dummy.position.copy(p).y -= 0.02;
      dummy.lookAt(p.x + tan.x, p.y - 0.02 + tan.y, p.z + tan.z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [data]);

  return (
    <group>
      {data.rails.map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      <instancedMesh ref={sleeperMesh} args={[undefined, undefined, data.sleepers.length]} castShadow>
        <boxGeometry args={[0.2, 0.025, 0.05]} />
        <meshStandardMaterial color="#64748b" />
      </instancedMesh>
      {data.pillars.map((p, i) => {
        const base = groundAt(p.x, p.z);
        const h = p.y - 0.05 - base;
        if (h < 0.08) return null; // on the ground there is nothing to hold up
        return (
          <mesh key={i} position={[p.x, base + h / 2, p.z]} castShadow>
            <cylinderGeometry args={[0.03, 0.045, h, 8]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
        );
      })}
      <SuperMetroTrain curve={data.curve} length={data.length} />
    </group>
  );
}

const CAR_COUNT = 4;
const CAR_LEN = 0.4;
const CAR_GAP = 0.44;
const TRAIN_SPEED = 1.5;

/** The Super Metro train: white cars with a blue and red stripe and a pointed nose. It runs out and back. */
function SuperMetroTrain({ curve, length }) {
  const cars = useRef([]);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const tan = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const span = length - CAR_GAP * CAR_COUNT;
    const cycle = (clock.elapsedTime * TRAIN_SPEED) % (span * 2);
    const forward = cycle < span;
    const head = forward ? cycle : span * 2 - cycle;
    cars.current.forEach((car, i) => {
      if (!car) return;
      // the head leads in the direction of travel, the rest trail behind it
      const d = THREE.MathUtils.clamp(forward ? head + CAR_GAP * (CAR_COUNT - 1 - i) : head + CAR_GAP * i, 0, length);
      const u = d / length;
      curve.getPointAt(u, pos);
      curve.getTangentAt(u, tan);
      if (!forward) tan.negate();
      car.position.set(pos.x, pos.y + 0.075, pos.z);
      car.lookAt(pos.x + tan.x, pos.y + 0.075 + tan.y, pos.z + tan.z);
    });
  });

  return (
    <group name="super_metro_train">
      {Array.from({ length: CAR_COUNT }, (_, i) => (
        <group key={i} ref={(el) => (cars.current[i] = el)}>
          <mesh castShadow>
            <boxGeometry args={[0.15, 0.13, CAR_LEN]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.0, 0]}>
            <boxGeometry args={[0.152, 0.03, CAR_LEN * 0.98]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
          <mesh position={[0, 0.035, 0]}>
            <boxGeometry args={[0.152, 0.025, CAR_LEN * 0.98]} />
            <meshStandardMaterial color="#1d4ed8" />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.076, 0.03, 0]}>
              <boxGeometry args={[0.004, 0.04, CAR_LEN * 0.8]} />
              <meshStandardMaterial color="#bfe7f5" emissive="#7dd3fc" emissiveIntensity={0.5} />
            </mesh>
          ))}
          {/* the front and rear cars have a pointed nose */}
          {(i === 0 || i === CAR_COUNT - 1) && (
            <mesh position={[0, 0, (i === 0 ? 1 : -1) * (CAR_LEN / 2 + 0.05)]} rotation={[(i === 0 ? 1 : -1) * Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.075, 0.12, 12]} />
              <meshStandardMaterial color="#f8fafc" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

// --- title plaque ----------------------------------------------------------------------
function Title() {
  // The name and tagline are editable in LABELS; with no name there is nothing to print.
  if (!LABELS.gameName) return null;
  return <TitlePlaque />;
}

function TitlePlaque() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 340;
    const ctx = canvas.getContext('2d');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c842';
    ctx.font = '110px serif';
    ctx.fillText('★', 512, 120);
    ctx.font = 'bold 100px Georgia, serif';
    ctx.fillText(LABELS.gameName.toUpperCase(), 512, 225, 960);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '46px system-ui, sans-serif';
    ctx.fillText(LABELS.tagline, 512, 295, 960);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[3.45, SEA_Y + 0.02, 4.2]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[3.2, 1.06]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

export default function CenterDiorama3D() {
  return (
    <group>
      <Ocean />
      <Terrain />
      <Landmarks />
      <MetroTrack />
      <Title />
    </group>
  );
}
