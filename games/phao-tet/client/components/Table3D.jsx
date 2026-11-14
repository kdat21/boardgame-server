// The Pháo Tết table in 3D: a lacquered round table, the draw pile, the discard
// pile and the altar in the middle, every player seated around it with their
// face-down hand, and cards flying between them. Your own hand stays in the
// HTML panel below the canvas.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Bot, EyeOff, Hand as HandIcon, Skull, Vault, WifiOff } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { CameraRig } from '@boardgames/ui/three';
import { CARDS } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import { CARD_H, CARD_T, CARD_W, backTexture, cardTexture } from './cardTextures.js';
import { dropTarget } from './Hand.jsx';

const RX = 7.4; // table radii
const RZ = 5;
const DECK = new THREE.Vector3(-1.6, 0, -0.3);
const DISCARD = new THREE.Vector3(0.5, 0, -0.3);
const ALTAR = new THREE.Vector3(2.8, 0, -0.6);
const MY_HAND = new THREE.Vector3(0, 1.4, RZ + 1.2);
const HOME = [0, 11.5, 11.8];
const TARGET = [0, 0, 0.9];
const EDGE = '#e8dcc0';
const LABEL_Z = [20, 0]; // keep labels under the HTML dialogs

const hash = (id) => [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);

/** A card lying flat; face up shows `kind` on top. Rotate 180° around z to show the back. */
export function CardMesh({ kind, ...props }) {
  const front = cardTexture(kind);
  const back = backTexture();
  return (
    <mesh castShadow receiveShadow {...props}>
      <boxGeometry args={[CARD_W, CARD_T, CARD_H]} />
      <meshStandardMaterial attach="material-0" color={EDGE} />
      <meshStandardMaterial attach="material-1" color={EDGE} />
      <meshStandardMaterial attach="material-2" map={front} roughness={0.75} />
      <meshStandardMaterial attach="material-3" map={back} roughness={0.75} />
      <meshStandardMaterial attach="material-4" color={EDGE} />
      <meshStandardMaterial attach="material-5" color={EDGE} />
    </mesh>
  );
}

/** Each player's place around the oval, starting with you at the front. */
function useSeats(players, myId) {
  return useMemo(() => {
    const n = players.length || 1;
    const me = Math.max(0, players.findIndex((p) => p.id === myId));
    const seats = new Map();
    players.forEach((p, i) => {
      const theta = Math.PI / 2 + (((i - me + n) % n) * 2 * Math.PI) / n;
      seats.set(p.id, {
        x: (RX - 1.4) * Math.cos(theta),
        z: (RZ - 1.1) * Math.sin(theta),
        rotY: Math.PI / 2 - theta,
      });
    });
    return seats;
  }, [players.map((p) => p.id).join(), myId]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Pulse({ color, radius = 0.5, position }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.08);
    ref.current.material.opacity = 0.65 + Math.sin(clock.elapsedTime * 4) * 0.3;
  });
  return (
    <mesh ref={ref} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius, radius + 0.1, 40]} />
      <meshBasicMaterial color={color} transparent toneMapped={false} />
    </mesh>
  );
}

function Pawn({ color, dead }) {
  const c = dead ? '#57534e' : color;
  return (
    <group rotation={dead ? [0, 0, Math.PI / 2] : [0, 0, 0]} position={dead ? [0, 0.17, 0] : [0, 0, 0]}>
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.25, 0.1, 20]} />
        <meshStandardMaterial color={c} />
      </mesh>
      <mesh position={[0, 0.32, 0]} castShadow>
        <coneGeometry args={[0.17, 0.48, 20]} />
        <meshStandardMaterial color={c} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <sphereGeometry args={[0.14, 20, 14]} />
        <meshStandardMaterial color={c} roughness={0.35} />
      </mesh>
    </group>
  );
}

function SeatLabel({ p, view, myId, current }) {
  const thief = p.takenBy && view.players.find((o) => o.id === p.takenBy)?.name;
  return (
    <div className="pointer-events-none select-none whitespace-nowrap rounded-lg bg-sea-950/85 px-2 py-1 text-center text-xs shadow-lg">
      <div className="flex items-center justify-center gap-1 font-bold" style={{ color: p.color }}>
        {p.name}
        {p.id === myId && <span className="rounded bg-white/15 px-1 text-[9px] text-white">BẠN</span>}
        {p.isBot && <Bot size={11} className="text-sea-300" />}
        {!p.connected && <WifiOff size={11} className="text-rose-300" />}
      </div>
      <div className="flex items-center justify-center gap-1.5 text-[11px] text-sea-300">
        {!p.alive ? (
          <span className="flex items-center gap-0.5 text-rose-300">
            <Skull size={10} /> Đã nổ
          </span>
        ) : (
          <span>{p.handCount} lá</span>
        )}
        {current && view.turnsLeft > 1 && <span className="text-brass">· {view.turnsLeft} lượt</span>}
        {p.safeCount > 0 && (
          <span className="flex items-center gap-0.5">
            <Vault size={10} /> {p.safeCount}
          </span>
        )}
        {p.blind && <EyeOff size={10} />}
        {thief && (
          <span className="flex items-center gap-0.5 text-violet-300">
            <HandIcon size={10} /> {thief}
          </span>
        )}
      </div>
    </div>
  );
}

function Seat({ p, seat, view, myId }) {
  const current = view.currentId === p.id && view.phase === 'playing';
  const isMe = p.id === myId;
  const fan = isMe ? 0 : Math.min(p.handCount, 10);
  const front = [...p.table, ...p.marked];
  return (
    <group position={[seat.x, 0, seat.z]} rotation={[0, seat.rotY, 0]}>
      <group position={[0, 0, 0.85]}>
        <Pawn color={p.color} dead={!p.alive} />
        {current && <Pulse color={p.color} radius={0.36} position={[0, 0.012, 0]} />}
        <Html position={[0, 1.05, 0]} center zIndexRange={LABEL_Z}>
          <SeatLabel p={p} view={view} myId={myId} current={current} />
        </Html>
      </group>
      {Array.from({ length: fan }, (_, j) => {
        const off = j - (fan - 1) / 2;
        return (
          <CardMesh
            key={j}
            kind={null}
            position={[off * 0.3, 0.012 + j * 0.006, -0.05 + Math.abs(off) * 0.03]}
            rotation={[0, -off * 0.07, 0]}
          />
        );
      })}
      {front.map((c, j) => (
        <CardMesh
          key={c.id}
          kind={c.kind}
          position={[(j - (front.length - 1) / 2) * 0.7, 0.01, -1.15]}
          rotation={[0, Math.PI, 0]}
          scale={0.7}
        />
      ))}
    </group>
  );
}

function Deck({ count, canDraw, faceUp }) {
  const height = Math.max(0.02, Math.min(count, 70) * 0.011);
  const back = backTexture();
  return (
    <group position={DECK}>
      <mesh
        position={[0, height / 2, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          if (canDraw && e.delta < 6) actions.draw();
        }}
        onPointerOver={() => {
          if (canDraw) document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <boxGeometry args={[CARD_W, height, CARD_H]} />
        <meshStandardMaterial attach="material-0" color={EDGE} />
        <meshStandardMaterial attach="material-1" color={EDGE} />
        <meshStandardMaterial attach="material-2" map={back} />
        <meshStandardMaterial attach="material-3" color={EDGE} />
        <meshStandardMaterial attach="material-4" color={EDGE} />
        <meshStandardMaterial attach="material-5" color={EDGE} />
      </mesh>
      {canDraw && <Pulse color="#f5c842" radius={0.85} position={[0, 0.01, 0]} />}
      <Html position={[0, 0, CARD_H / 2 + 0.35]} center zIndexRange={LABEL_Z}>
        <div className="pointer-events-none select-none whitespace-nowrap text-center text-xs font-semibold text-sea-300">
          <div className="text-base font-black text-brass">{count}</div>
          {canDraw ? 'Bấm để rút' : 'Chồng bài'}
          {faceUp.map((f) => (
            <div key={f.index} className="mt-0.5 rounded-full bg-rose-950/90 px-2 text-rose-200">
              {CARDS[f.kind].name} ở vị trí {f.index + 1}
            </div>
          ))}
        </div>
      </Html>
    </group>
  );
}

function Discard({ cards, count, dragging }) {
  return (
    <group position={DISCARD}>
      {cards.slice(-4).map((c, i) => {
        const h = hash(c.id);
        return (
          <CardMesh
            key={c.id}
            kind={c.kind}
            position={[((h % 7) - 3) * 0.02, 0.008 + i * (CARD_T + 0.002), (((h >> 3) % 7) - 3) * 0.02]}
            rotation={[0, ((h % 13) - 6) * 0.04, 0]}
          />
        );
      })}
      {dragging && <Pulse color="#f5c842" radius={0.85} position={[0, 0.01, 0]} />}
      <Html position={[0, 0, CARD_H / 2 + 0.35]} center zIndexRange={LABEL_Z}>
        <div className="pointer-events-none select-none whitespace-nowrap text-xs font-semibold text-sea-300">
          {dragging ? 'Thả lên bàn để đánh' : `Bài bỏ (${count})`}
        </div>
      </Html>
    </group>
  );
}

function Altar({ cards }) {
  if (!cards.length) return null;
  return (
    <group position={ALTAR}>
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.25 * cards.length + 0.3, 0.16, 1.7]} />
        <meshStandardMaterial color="#7c4a1e" roughness={0.6} />
      </mesh>
      {cards.map((c, i) => (
        <CardMesh key={c.id} kind={c.kind} position={[(i - (cards.length - 1) / 2) * 1.15, 0.17, 0]} scale={0.9} />
      ))}
      <Html position={[0, 0, 1.1]} center zIndexRange={LABEL_Z}>
        <div className="pointer-events-none select-none text-xs font-semibold text-sea-300">Bàn thờ</div>
      </Html>
    </group>
  );
}

function Lantern({ position }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + position[0]) * 0.06;
  });
  return (
    <group ref={ref} position={position}>
      <mesh scale={[1, 1.15, 1]}>
        <sphereGeometry args={[0.5, 24, 16]} />
        <meshStandardMaterial color="#dc2626" emissive="#b91c1c" emissiveIntensity={0.9} roughness={0.5} />
      </mesh>
      {[0.6, -0.6].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.12, 16]} />
          <meshStandardMaterial color="#d4a017" metalness={0.5} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, -0.95, 0]}>
        <cylinderGeometry args={[0.03, 0.08, 0.6, 8]} />
        <meshStandardMaterial color="#f5c842" />
      </mesh>
    </group>
  );
}

function Table() {
  return (
    <group>
      <mesh position={[0, -0.2, 0]} scale={[RX + 0.45, 1, RZ + 0.45]} receiveShadow>
        <cylinderGeometry args={[1, 1, 0.4, 72]} />
        <meshStandardMaterial color="#3b1a10" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.002, 0]} scale={[RX, 1, RZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1, 72]} />
        <meshStandardMaterial color="#6b1220" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.004, 0]} scale={[RX - 0.35, 1, RZ - 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.985, 1, 96]} />
        <meshStandardMaterial color="#d4a017" metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  );
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** One card travelling across the table: an arc, with a flip when it is revealed. */
function Flight({ flight, from, to }) {
  const ref = useRef();
  const start = useRef(null);
  const end = usePhao((s) => s.endFlight);
  const pos = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!from || !to) end(flight.id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }) => {
    if (!from || !to || !ref.current) return;
    if (start.current == null) start.current = clock.elapsedTime + (flight.delay ?? 0) / 1000;
    const t = Math.min(1, Math.max(0, (clock.elapsedTime - start.current) / 0.7));
    const e = ease(t);
    pos.lerpVectors(from, to, e);
    pos.y += Math.sin(Math.PI * e) * 1.8 + 0.05;
    ref.current.position.copy(pos);
    const faceDown = flight.reveal === 'back' || !flight.card;
    const flip = flight.reveal === 'flip' ? Math.min(1, Math.max(0, (t - 0.25) / 0.55)) : faceDown ? 0 : 1;
    ref.current.rotation.set(0, (1 - e) * 0.5, Math.PI * (1 - flip));
    ref.current.visible = clock.elapsedTime >= start.current;
    if (t >= 1) end(flight.id);
  });

  return (
    <group ref={ref} visible={false}>
      <CardMesh kind={flight.card?.kind ?? null} />
    </group>
  );
}

function Flights({ seats }) {
  const flights = usePhao((s) => s.flights);
  const where = (anchor) => {
    if (anchor === 'deck') return DECK.clone().setY(0.6);
    if (anchor === 'discard') return DISCARD.clone().setY(0.1);
    if (anchor === 'altar') return ALTAR.clone().setY(0.3);
    if (anchor === 'hand') return MY_HAND.clone();
    const seat = seats.get(anchor.replace('seat:', ''));
    return seat ? new THREE.Vector3(seat.x, 0.15, seat.z) : null;
  };
  return flights.map((f) => <Flight key={f.id} flight={f} from={where(f.from)} to={where(f.to)} />);
}

function Scene() {
  const view = usePhao((s) => s.view);
  const dragging = usePhao((s) => s.dragging);
  const landing = usePhao((s) => s.flights.filter((f) => f.to === 'discard' && f.card).map((f) => f.card.id).join(','));
  const myId = useSession((s) => s.myId);
  const seats = useSeats(view.players, myId);
  const canDraw = view.phase === 'playing' && view.currentId === myId && view.stage === 'turn';
  const discard = view.discard.filter((c) => !landing.split(',').includes(c.id));

  return (
    <>
      <hemisphereLight args={['#fff7ed', '#3d1218', 1.0]} />
      <directionalLight
        position={[6, 14, 8]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
      />
      <Table />
      <Lantern position={[-RX + 0.8, 2.6, -RZ - 0.8]} />
      <Lantern position={[RX - 0.8, 2.6, -RZ - 0.8]} />
      <Deck count={view.deckCount} canDraw={canDraw} faceUp={view.deckFaceUp} />
      <Discard cards={discard} count={view.discardCount} dragging={dragging} />
      <Altar cards={view.altar} />
      {view.players.map((p) => seats.get(p.id) && <Seat key={p.id} p={p} seat={seats.get(p.id)} view={view} myId={myId} />)}
      <Flights seats={seats} />
      <CameraRig home={HOME} target={TARGET} panLimit={6} />
    </>
  );
}

export default function Table3D() {
  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );
  return (
    <div className="absolute inset-0" {...dropTarget()}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: HOME, fov: 42, near: 0.1, far: 120 }}
        gl={{ antialias: true, alpha: true }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: 'none' }}
      >
        <Scene />
      </Canvas>
    </div>
  );
}
