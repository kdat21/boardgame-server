import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { CameraRig, Figure } from '@boardgames/ui/three';
import * as THREE from 'three';
import { ChevronDown, ChevronUp, Dices, ScrollText } from 'lucide-react';
import { ANIM, GROUPS, RULES, TILE, championshipFactor, gridPos, money, rentFor } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import { actions } from '../services/socket';
import { ThreatAlerts, turnHint, useBoardState } from './Board';
import Landmark from './three/Landmarks';
import PlayerBuildings from './three/Buildings';
import CenterDiorama3D from './CenterDiorama3D';
import { HEADER_RATIO, NAME_PLATE_RATIO, paintPropertyFace } from './three/tileArt';

// Buyable tiles show a pavement and the owner's buildings instead of a landmark. The landmark
// models stay in ./three/Landmarks for later; flip this to put them back on the board.
const SHOW_PROPERTY_LANDMARKS = false;

// Edge tiles are W wide along the board edge and D deep (radially); corners are D x D.
const W = 1.5;
const D = 1.9;
const GAP = 0.05;
const HALF_INNER = 3.5 * W;
const CORNER_C = HALF_INNER + D / 2;
const TILE_HEIGHT = 0.06;
const BOARD_SPAN = 2 * HALF_INNER + 2 * D;

const HOME_TARGET = new THREE.Vector3(0, 0, 0.5);
const HOME_POSITION = new THREE.Vector3(0, 22.2, 16);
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
const axis = (c) => (c === 1 ? [-CORNER_C, D] : c === 9 ? [CORNER_C, D] : [(c - 5) * W, W]);
function tileWorld(index) {
  const { row, col } = gridPos(index);
  return [axis(col)[0], axis(row)[0]];
}
const isCorner = (index) => index % 8 === 0;
/** Tile size in its own frame, where "up" on the texture points toward the board's centre. */
const tileLocal = (index) => (isCorner(index) ? [D, D] : [W, D]);
/** Turns each edge's tiles so their text reads along the road, like a printed board. */
function tileRot(index) {
  if (isCorner(index)) return 0;
  return [0, -Math.PI / 2, Math.PI, Math.PI / 2][Math.floor(index / 8)];
}
/** Rotate a tile-local offset into world space. */
function localToWorld(index, lx, lz) {
  const t = tileRot(index);
  return [lx * Math.cos(t) + lz * Math.sin(t), -lx * Math.sin(t) + lz * Math.cos(t)];
}

// --- tile faces ---------------------------------------------------------------
// Labels are painted onto a canvas texture with the system font, so Vietnamese
// text renders correctly and nothing is fetched from the network.
const PX = 200; // texture pixels per world unit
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

function paintFace(ctx, tile, owner, fee, FW, FH) {
  if (tile.type === TILE.CITY || tile.type === TILE.BEACH) return paintPropertyFace(ctx, tile, owner, fee, FW, FH);
  const property = tile.type === TILE.CITY || tile.type === TILE.BEACH;
  const half = FH * 0.4; // depth of the coloured plinth at the far edge
  ctx.clearRect(0, 0, FW, FH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (property) {
    // Far half: coloured plinth the landmark stands on. Near half: name and price.
    ctx.fillStyle = PARCHMENT;
    ctx.fillRect(0, 0, FW, FH);
    if (owner) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = owner.color;
      ctx.fillRect(0, 0, FW, FH);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = tile.type === TILE.CITY ? GROUPS[tile.group].color : '#0e7490';
    ctx.fillRect(0, 0, FW, half);
  } else {
    ctx.fillStyle = SPECIAL_FACE[tile.type];
    ctx.fillRect(0, 0, FW, FH);
  }

  const ink = property ? '#2b2418' : tile.type === TILE.SECRET ? '#f5c842' : '#ffffff';
  ctx.fillStyle = ink;
  // Largest size at which the name still fits on two lines.
  let size = 44;
  let lines;
  do {
    ctx.font = `bold ${size}px ${FONT}`;
    lines = wrapLines(ctx, tile.name, FW - 30);
    size -= 4;
  } while (lines.length > 2 && size >= 26);
  size += 4;
  const footY = FH - 32;
  const mid = (half + footY - 22) / 2 + 2;
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, FW / 2, mid + (i - (Math.min(lines.length, 2) - 1) / 2) * size * 1.05));

  if (property) {
    const text = money(owner ? fee : tile.price);
    ctx.font = `bold 34px ${FONT}`;
    if (owner) {
      const w = ctx.measureText(text).width + 34;
      ctx.fillStyle = owner.color;
      ctx.beginPath();
      ctx.roundRect(FW / 2 - w / 2, footY - 22, w, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = '#6b5d43';
    }
    ctx.fillText(text, FW / 2, footY + 1);
  } else if (tile.subtitle) {
    ctx.globalAlpha = 0.85;
    ctx.font = `25px ${FONT}`;
    ctx.fillText(tile.subtitle, FW / 2, footY);
    ctx.globalAlpha = 1;
  }

  if (owner) {
    ctx.strokeStyle = owner.color;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, FW - 14, FH - 14);
  }
}

function useFaceTexture(tile, owner, fee, sx, sz) {
  const FW = Math.round(sx * PX);
  const FH = Math.round(sz * PX);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = FW;
    canvas.height = FH;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [FW, FH]);
  useEffect(() => {
    paintFace(texture.image.getContext('2d'), tile, owner, fee, FW, FH);
    texture.needsUpdate = true;
  }, [texture, tile, owner?.color, fee, FW, FH]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

// --- scene pieces -------------------------------------------------------------
/** Pulsing rim under a tile: gold when it can be picked, red when it would hand someone the win. */
function Rim({ color, size }) {
  const material = useRef();
  useFrame(({ clock }) => {
    material.current.emissiveIntensity = 1.1 + Math.sin(clock.elapsedTime * 6) * 0.8;
  });
  return (
    <mesh position={[0, -TILE_HEIGHT / 2 + 0.02, 0]}>
      <boxGeometry args={[size[0] + 0.04, 0.05, size[1] + 0.04]} />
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
  const [sx, sz] = tileLocal(tile.index); // tile's own frame; the group below is turned to match its edge
  const face = useFaceTexture(tile, owner, fee, sx - GAP, sz - GAP);
  const setHoveredTile = useGameStore((s) => s.setHoveredTile);
  const lift = selectable ? 0.12 : 0;
  const property = tile.type === TILE.CITY || tile.type === TILE.BEACH;
  // Free space in the header: above the name plate, inside a small margin.
  const header = (sz - GAP) * HEADER_RATIO;
  const headerTop = -(sz - GAP) / 2 + 0.1;
  const areaDepth = header * (1 - NAME_PLATE_RATIO) - 0.12;
  const areaWidth = sx - GAP - 0.25;

  return (
    <group
      position={[x, TILE_HEIGHT / 2 + lift, z]}
      rotation={[0, tileRot(tile.index), 0]}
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
        useGameStore.getState().setSelectedTile(tile.index);
        if (selectable) onSelect(tile.index);
      }}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[sx - GAP, TILE_HEIGHT, sz - GAP]} />
        <meshStandardMaterial color="#cdbf9f" />
      </mesh>
      <mesh position={[0, TILE_HEIGHT / 2 + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[sx - GAP, sz - GAP]} />
        <meshStandardMaterial map={face} roughness={0.9} />
      </mesh>

      <group position={[0, TILE_HEIGHT / 2, 0]}>
        {property ? (
          <>
            {SHOW_PROPERTY_LANDMARKS && (
              <Landmark id={tile.landmarkId} position={[0, 0, -sz * 0.3]} scale={1.3} />
            )}
            {/* The owner's houses stand in the header, above the name plate. */}
            {owner && (
              <group position={[0, 0, headerTop + areaDepth / 2]}>
                <PlayerBuildings
                  level={tile.buildingLevel}
                  beach={tile.type === TILE.BEACH}
                  color={owner.color}
                  width={areaWidth}
                  depth={areaDepth}
                />
              </group>
            )}
          </>
        ) : (
          <Landmark id={tile.landmarkId} position={[0, 0, -sz * 0.3]} scale={1.45} />
        )}
        {championshipFactor(tile) > 1 && <HostMarker />}
      </group>

      {selectable && <Rim color="#f5c842" size={[sx, sz]} />}
      {threat && !selectable && <Rim color="#f43f5e" size={[sx, sz]} />}
    </group>
  );
}

const PAWN_SPREAD = {
  1: [[0, 0]],
  2: [[-0.24, 0], [0.24, 0]],
  3: [[-0.36, 0], [0, 0], [0.36, 0]],
  4: [[-0.45, 0], [-0.15, 0.06], [0.15, 0.06], [0.45, 0]],
};

/**
 * A player's pawn. Every time its tile changes it jumps there in an arc: it stretches on the
 * way up, squashes on landing and settles. Back-to-back steps chain from wherever it is.
 */
const STEP_S = ANIM.stepMs / 1000;
function Pawn({ color, variant, playerId, target, active }) {
  const ref = useRef();
  const ring = useRef();
  const jump = useRef({ from: [target[0], target[1]], to: [target[0], target[1]], start: -10, dur: STEP_S, height: 0 });
  const dest = useRef(`${target[0]},${target[1]}`);

  useFrame(({ clock }) => {
    const g = ref.current;
    const j = jump.current;
    const now = clock.elapsedTime;
    const key = `${target[0]},${target[1]}`;
    if (key !== dest.current) {
      dest.current = key;
      const far = Math.hypot(target[0] - g.position.x, target[1] - g.position.z);
      j.from = [g.position.x, g.position.z];
      j.to = [target[0], target[1]];
      j.start = now;
      // A step is one tile; teleports take longer and leap higher.
      j.dur = Math.min(0.7, Math.max(0.16, (far / W) * STEP_S * 0.9));
      j.height = Math.min(1.6, 0.4 + far * 0.12);
    }
    const u = Math.min(1, (now - j.start) / j.dur);
    const ease = u * u * (3 - 2 * u);
    g.position.x = j.from[0] + (j.to[0] - j.from[0]) * ease;
    g.position.z = j.from[1] + (j.to[1] - j.from[1]) * ease;
    g.position.y = TILE_HEIGHT + 4 * j.height * u * (1 - u);

    let stretch = Math.sin(u * Math.PI) * 0.22; // taller in the air
    if (u >= 1) {
      const t = now - j.start - j.dur;
      stretch = -0.28 * Math.exp(-t * 11) * Math.cos(t * 26); // squash, then wobble to rest
    }
    g.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(now * 5) * 0.12);
  });
  return (
    <group ref={ref} position={[target[0], TILE_HEIGHT, target[1]]}>
      {variant === 'classic' ? (
        <>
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
        </>
      ) : (
        <Figure variant={variant} playerId={playerId} color={color} />
      )}
      {active && (
        <mesh ref={ring} position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.2, 0.26, 24]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Pawns({ players, tiles, displayPositions, currentTurnPlayerId }) {
  const active = players.filter((p) => !p.bankrupt);
  return active.map((p) => {
    const pos = displayPositions[p.id] ?? p.position;
    const sharing = active.filter((o) => (displayPositions[o.id] ?? o.position) === pos);
    const [ox, oz] = PAWN_SPREAD[sharing.length]?.[sharing.indexOf(p)] ?? [0, 0];
    const [x, z] = tileWorld(pos);
    // On buyable tiles pawns stand in the footer (the near third); elsewhere in the middle.
    const buyable = tiles[pos] && (tiles[pos].type === TILE.CITY || tiles[pos].type === TILE.BEACH);
    const footer = buyable ? tileLocal(pos)[1] * 0.27 : -0.02;
    const [dx, dz] = localToWorld(pos, ox, footer + oz);
    return <Pawn key={p.id} color={p.color} variant={p.variant} playerId={p.id} target={[x + dx, z + dz]} active={p.id === currentTurnPlayerId} />;
  });
}

/** The table the board stands on. The middle of it is the Vietnam diorama. */
function Table() {
  return (
    <>
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SPAN + 0.5, 0.32, BOARD_SPAN + 0.5]} />
        <meshStandardMaterial color="#3d1218" />
      </mesh>
      <CenterDiorama3D />
    </>
  );
}

// --- dice ------------------------------------------------------------------------
// Two real cubes: they drop from above the board, bounce twice and tumble to rest
// with the rolled values facing up.
const DICE_SIZE = 0.5;
const DICE_MS = Math.round(ANIM.diceMs * 0.85);
const DICE_REST = [
  [3.0, 1.1],
  [3.8, 1.1],
];
const DICE_START = [
  [2.4, -4.2],
  [4.4, -4.2],
];
// BoxGeometry face order: +x, -x, +y, -y, +z, -z. Opposite faces add up to 7.
const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const FACE_NORMALS = {
  3: new THREE.Vector3(1, 0, 0),
  4: new THREE.Vector3(-1, 0, 0),
  1: new THREE.Vector3(0, 1, 0),
  6: new THREE.Vector3(0, -1, 0),
  2: new THREE.Vector3(0, 0, 1),
  5: new THREE.Vector3(0, 0, -1),
};
const PIP_CELLS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const UP = new THREE.Vector3(0, 1, 0);

function useDiceMaterials() {
  const materials = useMemo(
    () =>
      FACE_VALUES.map((value) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#f6efdc';
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#d8cba8';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, 122, 122);
        ctx.fillStyle = value === 1 ? '#b91c1c' : '#1c1917';
        PIP_CELLS[value].forEach((c) => {
          ctx.beginPath();
          ctx.arc(28 + (c % 3) * 36, 28 + Math.floor(c / 3) * 36, value === 1 ? 15 : 10, 0, Math.PI * 2);
          ctx.fill();
        });
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshStandardMaterial({ map, roughness: 0.4 });
      }),
    [],
  );
  useEffect(() => () => materials.forEach((m) => (m.map.dispose(), m.dispose())), [materials]);
  return materials;
}

const easeOut = (t) => 1 - (1 - t) ** 3;
function dropHeight(t) {
  if (t < 0.5) return 6.5 * (1 - (t / 0.5) ** 2);
  const bounce = (u, h) => h * 4 * u * (1 - u);
  if (t < 0.75) return bounce((t - 0.5) / 0.25, 1.1);
  if (t < 0.9) return bounce((t - 0.75) / 0.15, 0.3);
  return 0;
}

function Die3D({ index, value, nonce, materials }) {
  const ref = useRef();
  const start = useRef(null);
  const seen = useRef(nonce);
  const spin = useMemo(
    () => ({
      axis: new THREE.Vector3(0.6 + index * 0.3, 1, 0.8 - index * 0.5).normalize(),
      turns: 5 + index * 1.5,
    }),
    [index],
  );

  // Orientation that shows `value` on top, with a per-roll yaw so rests don't all line up.
  const rest = useMemo(() => {
    const q = new THREE.Quaternion().setFromUnitVectors(FACE_NORMALS[value] ?? FACE_NORMALS[1], UP);
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(nonce * 12.9898 + index * 78.233) * 0.6);
    return yaw.multiply(q);
  }, [value, nonce, index]);

  useFrame(({ clock }) => {
    const die = ref.current;
    if (!die) return;
    if (seen.current !== nonce) {
      seen.current = nonce;
      start.current = clock.elapsedTime;
    }
    const t = start.current == null ? 1 : Math.min(1, (clock.elapsedTime - start.current) / (DICE_MS / 1000));
    const [rx, rz] = DICE_REST[index];
    const [sx, sz] = DICE_START[index];
    const move = easeOut(Math.min(1, t / 0.55));
    die.position.set(
      sx + (rx - sx) * move,
      DICE_SIZE / 2 + 0.01 + dropHeight(t),
      sz + (rz - sz) * move,
    );
    const angle = (1 - t) ** 1.4 * spin.turns * Math.PI;
    die.quaternion.setFromAxisAngle(spin.axis, angle).multiply(rest);
  });

  return (
    <mesh ref={ref} material={materials} castShadow>
      <boxGeometry args={[DICE_SIZE, DICE_SIZE, DICE_SIZE]} />
    </mesh>
  );
}

function Dice3D({ dice, rollNonce }) {
  const materials = useDiceMaterials();
  return (
    <>
      <Die3D index={0} value={dice[0]} nonce={rollNonce} materials={materials} />
      <Die3D index={1} value={dice[1]} nonce={rollNonce} materials={materials} />
    </>
  );
}

// --- turn banner, lying on the table ---------------------------------------------------
const BANNER_W = 3.1;
const BANNER_H = 0.8;
const BANNER_PX = 340;

function wrapText(ctx, text, maxWidth) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !lines[lines.length - 1]) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

function useCanvasTexture(width, height, paint, deps) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [width, height]);
  useEffect(() => {
    const ctx = texture.image.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    paint(ctx, width, height);
    texture.needsUpdate = true;
  }, [texture, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** Who's turn it is and what to do — printed on the table so it moves with the board. */
function TableBanner({ board }) {
  const { current, isMine, phase, pending, secondsLeft } = board;
  const info = current ? turnHint({ current, isMine, phase, pending }) : { hint: '', action: null };
  const title = current ? (isMine ? 'Lượt của bạn' : `Lượt của ${current.name}`) : '';
  const timer = phase === 'select_tile' ? `${secondsLeft}s` : '';
  const actionLabel = info.action?.label ?? '';
  const BW = Math.round(BANNER_W * BANNER_PX);
  const BH = Math.round(BANNER_H * BANNER_PX);

  const bannerTex = useCanvasTexture(
    BW,
    BH,
    (ctx, w, h) => {
      if (!current) return;
      ctx.fillStyle = '#2a0b10';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 26);
      ctx.fill();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = current.color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = current.color;
      ctx.beginPath();
      ctx.roundRect(0, 0, 22, h, [26, 0, 0, 26]);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 80px "Iowan Old Style", Palatino, Georgia, serif`;
      ctx.fillText(title, 58, h * 0.28, w - 300);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.font = `44px ${FONT}`;
      const lines = wrapText(ctx, info.hint, w - (actionLabel ? 360 : 110)).slice(0, 2);
      lines.forEach((line, i) => ctx.fillText(line, 58, h * 0.58 + i * 52));
      if (timer) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f5c842';
        ctx.font = `bold 56px ${FONT}`;
        ctx.fillText(timer, w - 40, h * 0.3);
      }
    },
    [current?.color, title, info.hint, timer, actionLabel],
  );

  const BTN_W = 0.95;
  const BTN_H = 0.29;
  const buttonTex = useCanvasTexture(
    Math.round(BTN_W * 252),
    Math.round(BTN_H * 252),
    (ctx, w, h) => {
      if (!actionLabel) return;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 5;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.roundRect(4, 4, w - 8, h - 8, h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 32px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(actionLabel, w / 2, h / 2 + 2);
    },
    [actionLabel],
  );

  if (!current) return null;
  return (
    // Flat on the table, top of the text facing the far edge so it reads from the default camera.
    <group position={[3.65, 0.05, -1.7]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <planeGeometry args={[BANNER_W, BANNER_H]} />
        <meshBasicMaterial map={bannerTex} transparent toneMapped={false} />
      </mesh>
      {actionLabel && (
        <mesh
          position={[BANNER_W / 2 - BTN_W / 2 - 0.18, -0.17, 0.01]}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta <= 5) info.action.run();
          }}
        >
          <planeGeometry args={[BTN_W, BTN_H]} />
          <meshBasicMaterial map={buttonTex} transparent toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Scene({ board }) {
  const { tiles, players, displayPositions, currentTurnPlayerId, threatTiles, canSelect, onSelect, dice, rollNonce } = board;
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
      <Pawns players={players} tiles={tiles} displayPositions={displayPositions} currentTurnPlayerId={currentTurnPlayerId} />
      <Dice3D dice={dice} rollNonce={rollNonce} />
      {/* The roll button stands in the sea beside the dice, wherever the camera is. */}
      <Html position={[4.0, 0.1, 3.3]} center zIndexRange={[20, 0]}>
        <RollControls dice={dice} rollNonce={rollNonce} doublesCount={board.doublesCount} canRoll={board.isMine && board.phase === 'rolling'} />
      </Html>
      <TableBanner board={board} />
      <CameraRig home={HOME_POSITION.toArray()} target={HOME_TARGET.toArray()} panLimit={PAN_LIMIT} />
    </>
  );
}

/** Roll button, plus the total once the dice have come to rest. */
function RollControls({ dice, rollNonce, doublesCount, canRoll }) {
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    if (!rollNonce) return undefined;
    setRolling(true);
    const id = setTimeout(() => setRolling(false), DICE_MS + 80);
    return () => clearTimeout(id);
  }, [rollNonce]);

  const total = dice[0] + dice[1];
  return (
    <div className="pointer-events-auto flex flex-col items-center gap-2">
      {rollNonce > 0 && !rolling && (
        <div key={rollNonce} className="total-pop flex items-baseline gap-2 rounded-full bg-sea-950/85 px-5 py-1.5 shadow-lg">
          <span className="text-xs uppercase tracking-wider text-sea-300">Tổng</span>
          <span className="font-display text-3xl font-bold tabular-nums text-brass">{total}</span>
          {dice[0] === dice[1] && <span className="text-sm font-bold text-emerald-300">Đôi ×{Math.max(1, doublesCount)}</span>}
        </div>
      )}
      <button
        onClick={actions.rollDice}
        disabled={!canRoll || rolling}
        className="flex items-center gap-2 whitespace-nowrap rounded-full bg-brass px-4 py-2 text-sm font-bold text-ink shadow-lg transition
          hover:bg-[#f0c874] active:scale-95 disabled:bg-sea-700 disabled:text-sea-300 disabled:shadow-none"
      >
        <Dices size={18} /> Đổ xúc xắc
      </button>
    </div>
  );
}

const LOG_TONES = { good: 'text-emerald-300', bad: 'text-rose-300', info: 'text-sea-300' };

function LogDrawer({ log }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (open && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log, open]);

  return (
    <div className="pointer-events-auto absolute bottom-0 left-1/2 w-[min(38rem,calc(100vw-35rem))] -translate-x-1/2">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mx-auto flex items-center gap-2 rounded-t-xl border border-b-0 border-sea-700 bg-sea-900/95 px-4 py-1.5 text-sm font-semibold text-sea-300 hover:text-white"
      >
        <ScrollText size={15} /> Nhật ký {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
      </button>
      <div
        className="overflow-hidden rounded-t-xl border border-b-0 border-sea-700 bg-sea-900/95 shadow-2xl backdrop-blur transition-[max-height] duration-300"
        style={{ maxHeight: open ? '11rem' : 0, borderWidth: open ? undefined : 0 }}
      >
        <div ref={ref} className="h-44 overflow-y-auto px-4 py-2 text-sm leading-relaxed">
          {log.length === 0 && <div className="text-sea-300/60">Chưa có diễn biến nào…</div>}
          {log.slice(-30).map((entry) => (
            <div key={entry.id} className={LOG_TONES[entry.tone] ?? LOG_TONES.info}>
              {entry.text}
            </div>
          ))}
        </div>
      </div>
    </div>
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
        onPointerMissed={() => useGameStore.setState({ hoveredTile: null, selectedTile: null })}
        onContextMenu={(e) => e.preventDefault()}
        style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
      >
        <Scene board={board} />
      </Canvas>

      {/* HTML layered over the canvas. The banner and roll controls sit on the board's middle. */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute left-1/2 top-3 w-[min(52rem,calc(100vw-35rem))] -translate-x-1/2"
          style={{ containerType: 'inline-size' }}
        >
          <ThreatAlerts threats={threats} tiles={tiles} myId={myId} />
        </div>

        {/* Where coins fly to and from. */}
        <div data-board-center className="absolute left-1/2 top-[55%] h-0 w-0" />

        <LogDrawer log={log} />
      </div>
    </div>
  );
}
