import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraRig } from '@boardgames/ui/three';
import * as THREE from 'three';
import { GROUPS, LABELS, RULES, TILE, championshipFactor, gridPos, money, rentFor } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import { actions } from '../services/socket';
import { EventLog, ThreatAlerts, TurnBanner, useBoardState } from './Board';
import Dice from './Dice';
import Landmark from './three/Landmarks';

const CELL = 1.4; // world units per tile
const TILE_SIZE = CELL - 0.08;
const TILE_HEIGHT = 0.14;
const BOARD_SPAN = CELL * 9;

const HOME_TARGET = new THREE.Vector3(0, 0, 0.4);
const HOME_POSITION = new THREE.Vector3(0, 18.4, 13.2);
const PAN_LIMIT = BOARD_SPAN / 2;

const PARCHMENT = '#f3ead6';
const SPECIAL_FACE = {
  [TILE.START]: '#14532d',
  [TILE.ISLAND]: '#1e3a5f',
  [TILE.CHAMPIONSHIP]: '#854d0e',
  [TILE.TOUR]: '#4c1d95',
  [TILE.SECRET]: '#3b2f1a',
  [TILE.TAX]: '#44403c',
};

/** Centre of a tile in world space. Row 9 of the 2D grid is the edge nearest the default camera. */
function tileWorld(index) {
  const { row, col } = gridPos(index);
  return [(col - 5) * CELL, (row - 5) * CELL];
}

// --- tile faces ---------------------------------------------------------------
// Labels are painted onto a canvas texture with the system font, so Vietnamese
// text renders correctly and nothing is fetched from the network.
const FACE = 256;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function wrapLines(ctx, text, maxWidth) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const candidate = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !lines[lines.length - 1]) lines[lines.length - 1] = candidate;
    else lines.push(word);
  }
  return lines;
}

function paintFace(ctx, tile, owner, fee) {
  const property = tile.type === TILE.CITY || tile.type === TILE.BEACH;
  const half = FACE * 0.4; // depth of the coloured plinth at the far edge
  ctx.clearRect(0, 0, FACE, FACE);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (property) {
    // Far half: coloured plinth the landmark stands on. Near half: name and price.
    ctx.fillStyle = PARCHMENT;
    ctx.fillRect(0, 0, FACE, FACE);
    if (owner) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = owner.color;
      ctx.fillRect(0, 0, FACE, FACE);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = tile.type === TILE.CITY ? GROUPS[tile.group].color : '#0e7490';
    ctx.fillRect(0, 0, FACE, half);
  } else {
    ctx.fillStyle = SPECIAL_FACE[tile.type];
    ctx.fillRect(0, 0, FACE, FACE);
  }

  const ink = property ? '#2b2418' : tile.type === TILE.SECRET ? '#f5c842' : '#ffffff';
  ctx.fillStyle = ink;
  // Largest size at which the name still fits on two lines.
  let size = 44;
  let lines;
  do {
    ctx.font = `bold ${size}px ${FONT}`;
    lines = wrapLines(ctx, tile.name, FACE - 30);
    size -= 4;
  } while (lines.length > 2 && size >= 26);
  size += 4;
  const footY = FACE - 32;
  const mid = (half + footY - 22) / 2 + 2;
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, FACE / 2, mid + (i - (Math.min(lines.length, 2) - 1) / 2) * size * 1.05));

  if (property) {
    const text = money(owner ? fee : tile.price);
    ctx.font = `bold 34px ${FONT}`;
    if (owner) {
      const w = ctx.measureText(text).width + 34;
      ctx.fillStyle = owner.color;
      ctx.beginPath();
      ctx.roundRect(FACE / 2 - w / 2, footY - 22, w, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = '#6b5d43';
    }
    ctx.fillText(text, FACE / 2, footY + 1);
  } else if (tile.subtitle) {
    ctx.globalAlpha = 0.85;
    ctx.font = `25px ${FONT}`;
    ctx.fillText(tile.subtitle, FACE / 2, footY);
    ctx.globalAlpha = 1;
  }

  if (owner) {
    ctx.strokeStyle = owner.color;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, FACE - 14, FACE - 14);
  }
}

function useFaceTexture(tile, owner, fee) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FACE;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
  useEffect(() => {
    paintFace(texture.image.getContext('2d'), tile, owner, fee);
    texture.needsUpdate = true;
  }, [texture, tile, owner?.color, fee]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

// --- scene pieces -------------------------------------------------------------
function House({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.07, 0]} castShadow>
        <boxGeometry args={[0.17, 0.14, 0.17]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.16, 0.12, 4]} />
        <meshStandardMaterial color="#16a34a" flatShading />
      </mesh>
    </group>
  );
}

function HotelBlock({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.24, 0.5, 0.44]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
      <mesh position={[0, 0.53, 0]} castShadow>
        <boxGeometry args={[0.28, 0.06, 0.48]} />
        <meshStandardMaterial color="#7f1d1d" />
      </mesh>
      {[-0.13, 0, 0.13].map((z) => (
        <mesh key={z} position={[-0.121, 0.3, z]}>
          <boxGeometry args={[0.005, 0.3, 0.07]} />
          <meshStandardMaterial color="#fde68a" emissive="#fbbf24" emissiveIntensity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/** Pulsing rim under a tile: gold when it can be picked, red when it would hand someone the win. */
function Rim({ color }) {
  const material = useRef();
  useFrame(({ clock }) => {
    material.current.emissiveIntensity = 1.1 + Math.sin(clock.elapsedTime * 6) * 0.8;
  });
  return (
    <mesh position={[0, -TILE_HEIGHT / 2 + 0.02, 0]}>
      <boxGeometry args={[CELL + 0.04, 0.05, CELL + 0.04]} />
      <meshStandardMaterial ref={material} color={color} emissive={color} toneMapped={false} />
    </mesh>
  );
}

function HostMarker() {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.y = clock.elapsedTime * 2;
    ref.current.position.y = 1.0 + Math.sin(clock.elapsedTime * 3) * 0.06;
  });
  return (
    <mesh ref={ref} position={[0.42, 1, -0.35]} castShadow>
      <octahedronGeometry args={[0.14]} />
      <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={0.9} flatShading />
    </mesh>
  );
}

function Tile3D({ tile, tiles, owner, selectable, threat, onSelect }) {
  const [x, z] = tileWorld(tile.index);
  const fee = owner ? rentFor(tile, tiles) : 0;
  const face = useFaceTexture(tile, owner, fee);
  const setHoveredTile = useGameStore((s) => s.setHoveredTile);
  const lift = selectable ? 0.12 : 0;

  return (
    <group
      position={[x, TILE_HEIGHT / 2 + lift, z]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHoveredTile(tile.index);
        if (selectable) document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHoveredTile(null);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        // A click that ends a camera drag is not a tile pick.
        if (e.delta > 5) return;
        setHoveredTile(tile.index);
        if (selectable) onSelect(tile.index);
      }}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[TILE_SIZE, TILE_HEIGHT, TILE_SIZE]} />
        <meshStandardMaterial color={owner ? owner.color : '#cdbf9f'} />
      </mesh>
      <mesh position={[0, TILE_HEIGHT / 2 + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
        <meshStandardMaterial map={face} roughness={0.9} />
      </mesh>

      <group position={[0, TILE_HEIGHT / 2, 0]}>
        <Landmark id={tile.landmarkId} position={[tile.type === TILE.CITY ? -0.2 : 0, 0, -0.38]} scale={0.88} />
        {tile.type === TILE.CITY &&
          (tile.buildingLevel >= RULES.maxLevel ? (
            <HotelBlock position={[0.46, 0, -0.38]} />
          ) : (
            Array.from({ length: tile.buildingLevel }, (_, i) => <House key={i} position={[0.46, 0, -0.56 + i * 0.19]} />)
          ))}
        {championshipFactor(tile) > 1 && <HostMarker />}
      </group>

      {selectable && <Rim color="#f5c842" />}
      {threat && !selectable && <Rim color="#f43f5e" />}
    </group>
  );
}

const PAWN_SPREAD = {
  1: [[0, 0]],
  2: [[-0.24, 0], [0.24, 0]],
  3: [[-0.36, 0], [0, 0], [0.36, 0]],
  4: [[-0.45, 0], [-0.15, 0.06], [0.15, 0.06], [0.45, 0]],
};

/** A player's pawn. Glides toward its tile each frame and hops once per tile travelled. */
function Pawn({ color, target, active }) {
  const ref = useRef();
  const ring = useRef();
  const goal = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    goal.set(target[0], g.position.y, target[1]);
    const before = Math.hypot(goal.x - g.position.x, goal.z - g.position.z);
    g.position.lerp(goal, 1 - Math.exp(-14 * dt));
    const hop = Math.sin(Math.min(before / CELL, 1) * Math.PI) * 0.32;
    g.position.y = TILE_HEIGHT + hop;
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 5) * 0.12);
  });
  return (
    <group ref={ref} position={[target[0], TILE_HEIGHT, target[1]]}>
      <mesh position={[0, 0.03, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.17, 0.06, 16]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.21, 0]} castShadow>
        <coneGeometry args={[0.12, 0.34, 16]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.1, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      {active && (
        <mesh ref={ring} position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.2, 0.26, 24]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Pawns({ players, displayPositions, currentTurnPlayerId }) {
  const active = players.filter((p) => !p.bankrupt);
  return active.map((p) => {
    const pos = displayPositions[p.id] ?? p.position;
    const sharing = active.filter((o) => (displayPositions[o.id] ?? o.position) === pos);
    const [ox, oz] = PAWN_SPREAD[sharing.length]?.[sharing.indexOf(p)] ?? [0, 0];
    const [x, z] = tileWorld(pos);
    // Pawns stand on the near half of the tile, in front of the landmark.
    return <Pawn key={p.id} color={p.color} target={[x + ox, z - 0.02 + oz]} active={p.id === currentTurnPlayerId} />;
  });
}

function Table() {
  const centre = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const glow = ctx.createRadialGradient(512, 512, 60, 512, 512, 720);
    glow.addColorStop(0, '#7f1d1d');
    glow.addColorStop(1, '#2a0b10');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(245, 200, 66, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, 968, 968);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5c842';
    ctx.font = '150px serif';
    ctx.fillText('★', 512, 400);
    ctx.font = `bold 92px "Iowan Old Style", Palatino, Georgia, serif`;
    ctx.fillText(LABELS.gameName.toUpperCase(), 512, 560, 900);
    ctx.fillStyle = 'rgba(251, 238, 230, 0.8)';
    ctx.font = `40px ${FONT}`;
    ctx.fillText(LABELS.tagline, 512, 640, 900);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
  useEffect(() => () => centre.dispose(), [centre]);

  return (
    <>
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SPAN + 0.5, 0.32, BOARD_SPAN + 0.5]} />
        <meshStandardMaterial color="#3d1218" />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[CELL * 7 - 0.1, CELL * 7 - 0.1]} />
        <meshStandardMaterial map={centre} roughness={0.85} />
      </mesh>
      {/* The Cơ hội deck */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-2.9, 0.04 + i * 0.05, 2.6]} rotation={[0, 0.35 + i * 0.05, 0]} castShadow>
          <boxGeometry args={[0.9, 0.045, 1.3]} />
          <meshStandardMaterial color={i === 3 ? '#b98a2e' : '#3b2f1a'} />
        </mesh>
      ))}
    </>
  );
}

function Scene({ board }) {
  const { tiles, players, displayPositions, currentTurnPlayerId, threatTiles, canSelect, onSelect } = board;
  return (
    <>
      <hemisphereLight args={['#fff7ed', '#3d1218', 1.1]} />
      <directionalLight
        position={[7, 16, 9]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
      />
      <Table />
      {tiles.map((tile) => (
        <Tile3D
          key={tile.index}
          tile={tile}
          tiles={tiles}
          owner={players.find((p) => p.id === tile.ownerId)}
          selectable={canSelect(tile)}
          threat={threatTiles.has(tile.index)}
          onSelect={onSelect}
        />
      ))}
      <Pawns players={players} displayPositions={displayPositions} currentTurnPlayerId={currentTurnPlayerId} />
      <CameraRig home={HOME_POSITION.toArray()} target={HOME_TARGET.toArray()} panLimit={PAN_LIMIT} />
    </>
  );
}

export default function Board3D() {
  const board = useBoardState();
  const { tiles, myId, phase, dice, rollNonce, doublesCount, log, pending, current, isMine, secondsLeft, threats } = board;

  useEffect(
    () => () => {
      document.body.style.cursor = '';
      useGameStore.getState().setHoveredTile(null);
    },
    [],
  );

  return (
    <div className="relative h-full min-w-0 flex-1 overflow-hidden rounded-xl">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: HOME_POSITION.toArray(), fov: 42, near: 0.1, far: 120 }}
        gl={{ antialias: true, alpha: true }}
        onPointerMissed={() => useGameStore.getState().setHoveredTile(null)}
        onContextMenu={(e) => e.preventDefault()}
        style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
      >
        <Scene board={board} />
      </Canvas>

      {/* HUD stays plain HTML, layered over the canvas. `cqw` sizes resolve against this wrapper. */}
      <div
        className="pointer-events-none absolute inset-0 mx-auto flex max-w-[52rem] flex-col justify-between p-2"
        style={{ containerType: 'inline-size' }}
      >
        <div className="flex flex-col gap-[0.5cqw]">
          <div className="pointer-events-auto">
            <TurnBanner current={current} isMine={isMine} phase={phase} pending={pending} secondsLeft={secondsLeft} />
          </div>
          <ThreatAlerts threats={threats} tiles={tiles} myId={myId} />
        </div>

        <div className="pointer-events-auto flex items-center gap-[2cqw] rounded-[1cqw] border border-sea-700 bg-sea-900/90 px-[1.6cqw] py-[1cqw] shadow-xl backdrop-blur">
          <Dice
            row
            dice={dice}
            rollNonce={rollNonce}
            doublesCount={doublesCount}
            canRoll={isMine && phase === 'rolling'}
            onRoll={actions.rollDice}
          />
          <div className="min-w-0 flex-1">
            <EventLog log={log} className="h-[8.5cqw]" />
          </div>
        </div>
      </div>
    </div>
  );
}
