// What a player builds on a city, tinted with their colour:
//   level 1  small house   - one-storey cottage
//   level 2  medium house  - two storeys with porch and balcony
//   level 3  big house     - villa with wings, columns, fence and trees
//   level 4  skyscraper    - stepped glass tower
// All four are modelled in the same unit space (1 unit = one small-house width) and drawn at
// ONE shared scale, so a higher level is always visibly bigger than a lower one.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const WHITE = new THREE.Color('#ffffff');
const BLACK = new THREE.Color('#000000');
const tone = (color, toward, amount) => new THREE.Color(color).lerp(toward, amount);

/** Gable roof: a triangle extruded along x. 1 long, 0.94 wide, 0.34 tall. */
let gableGeometry;
const gable = () => {
  if (!gableGeometry) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.47, 0);
    shape.lineTo(0.47, 0);
    shape.lineTo(0, 0.34);
    shape.closePath();
    gableGeometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
    gableGeometry.translate(0, 0, -0.5);
    gableGeometry.rotateY(Math.PI / 2);
  }
  return gableGeometry;
};

const Box = ({ p, s, c, emissive, shadow = false, r }) => (
  <mesh position={p} rotation={r} castShadow={shadow}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 0.55 : 0} />
  </mesh>
);
const Gable = ({ p, s, c, r }) => (
  <mesh geometry={gable()} position={p} scale={s} rotation={r} castShadow>
    <meshStandardMaterial color={c} flatShading />
  </mesh>
);
const Window = ({ p, size = 0.15, facing = 'z' }) => {
  const dims = facing === 'z' ? [size, size, 0.02] : [0.02, size, size];
  const frame = facing === 'z' ? [size + 0.04, size + 0.04, 0.015] : [0.015, size + 0.04, size + 0.04];
  return (
    <group position={p}>
      <Box p={[0, 0, 0]} s={frame} c="#f8fafc" />
      <Box p={facing === 'z' ? [0, 0, 0.01] : [0.01, 0, 0]} s={dims} c="#fde68a" emissive="#f59e0b" />
    </group>
  );
};
const Tree = ({ p, s = 1 }) => (
  <group position={p} scale={s}>
    <mesh position={[0, 0.07, 0]}>
      <cylinderGeometry args={[0.02, 0.025, 0.14, 6]} />
      <meshStandardMaterial color="#6b4a2b" />
    </mesh>
    <mesh position={[0, 0.2, 0]} castShadow>
      <coneGeometry args={[0.1, 0.24, 7]} />
      <meshStandardMaterial color="#2f8f46" flatShading />
    </mesh>
  </group>
);
const Shrub = ({ p }) => (
  <mesh position={p}>
    <sphereGeometry args={[0.06, 9, 7]} />
    <meshStandardMaterial color="#3aa655" flatShading />
  </mesh>
);

function useColors(color) {
  return useMemo(
    () => ({
      wall: tone(color, WHITE, 0.75),
      wall2: tone(color, WHITE, 0.55),
      roof: tone(color, BLACK, 0.1),
      dark: tone(color, BLACK, 0.45),
    }),
    [color],
  );
}

// --- level 0 ---------------------------------------------------------------------
/** Bare land that has been bought: a flag in the owner's colour. */
export function LandFlag({ color }) {
  return (
    <group>
      <mesh position={[0, 0.025, 0]} receiveShadow>
        <cylinderGeometry args={[0.3, 0.34, 0.05, 20]} />
        <meshStandardMaterial color="#b8b2a7" />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.2, 0.26, 0.04, 16]} />
        <meshStandardMaterial color="#6aae5a" flatShading />
      </mesh>
      <mesh position={[0, 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.018, 0.84, 8]} />
        <meshStandardMaterial color="#f1ede4" metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.91, 0]}>
        <sphereGeometry args={[0.032, 10, 8]} />
        <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.3} />
      </mesh>
      <Box p={[0.21, 0.76, 0]} s={[0.4, 0.26, 0.012]} c={color} emissive={color} shadow />
      <Box p={[0.21, 0.76, 0.008]} s={[0.4, 0.035, 0.006]} c="#ffffff" />
      {/* boundary stakes */}
      {[[-0.22, 0.22], [0.22, 0.22], [-0.22, -0.22], [0.22, -0.22]].map(([x, z]) => (
        <Box key={`${x}${z}`} p={[x, 0.1, z]} s={[0.025, 0.09, 0.025]} c="#8a6a45" />
      ))}
    </group>
  );
}

// --- level 1 ---------------------------------------------------------------------
export function SmallHouse({ color }) {
  const c = useColors(color);
  return (
    <group>
      <Box p={[0, 0.02, 0]} s={[0.84, 0.04, 0.7]} c="#b8b2a7" />
      <Box p={[0, 0.2, 0]} s={[0.62, 0.34, 0.46]} c={c.wall} shadow />
      <Gable p={[0, 0.37, 0]} s={[0.72, 0.8, 0.56]} c={c.roof} />
      <Box p={[0.2, 0.54, -0.08]} s={[0.07, 0.17, 0.07]} c={c.dark} />
      <Box p={[0, 0.14, 0.235]} s={[0.12, 0.22, 0.025]} c="#5b3a29" />
      <Box p={[0, 0.045, 0.28]} s={[0.18, 0.03, 0.07]} c="#b8b2a7" />
      <Window p={[-0.2, 0.24, 0.235]} size={0.12} />
      <Window p={[0.2, 0.24, 0.235]} size={0.12} />
      <Shrub p={[-0.33, 0.06, 0.28]} />
    </group>
  );
}

// --- level 2 ---------------------------------------------------------------------
export function MediumHouse({ color }) {
  const c = useColors(color);
  return (
    <group>
      <Box p={[0, 0.02, 0]} s={[1.08, 0.04, 0.9]} c="#b8b2a7" />
      {/* two storeys, the upper one slightly set back */}
      <Box p={[0, 0.22, 0]} s={[0.9, 0.38, 0.64]} c={c.wall} shadow />
      <Box p={[0, 0.58, -0.02]} s={[0.78, 0.34, 0.56]} c={c.wall2} shadow />
      <Box p={[0, 0.405, 0.01]} s={[0.92, 0.03, 0.68]} c="#f8fafc" />
      <Gable p={[0, 0.75, -0.02]} s={[0.88, 1.0, 0.7]} c={c.roof} />
      <Box p={[-0.26, 0.98, -0.1]} s={[0.08, 0.2, 0.08]} c={c.dark} />
      {/* porch */}
      <Box p={[-0.2, 0.19, 0.345]} s={[0.14, 0.26, 0.025]} c="#5b3a29" />
      <Box p={[-0.2, 0.34, 0.42]} s={[0.3, 0.025, 0.2]} c={c.roof} />
      {[-0.33, -0.07].map((x) => (
        <Box key={x} p={[x, 0.18, 0.5]} s={[0.025, 0.32, 0.025]} c="#f8fafc" />
      ))}
      <Box p={[-0.2, 0.045, 0.5]} s={[0.34, 0.03, 0.2]} c="#b8b2a7" />
      <Window p={[0.2, 0.24, 0.325]} size={0.15} />
      <Window p={[0.34, 0.24, 0.325]} size={0.1} />
      {/* balcony */}
      <Box p={[0.1, 0.43, 0.38]} s={[0.46, 0.025, 0.12]} c="#f8fafc" />
      <Box p={[0.1, 0.47, 0.435]} s={[0.46, 0.05, 0.012]} c="#f8fafc" />
      <Window p={[-0.15, 0.6, 0.265]} size={0.14} />
      <Window p={[0.1, 0.6, 0.265]} size={0.14} />
      <Window p={[0.3, 0.6, 0.265]} size={0.14} />
      {[-1, 1].map((side) => (
        <Window key={side} p={[side * 0.455, 0.25, 0]} size={0.16} facing="x" />
      ))}
      <Shrub p={[0.46, 0.07, 0.38]} />
      <Shrub p={[-0.46, 0.07, 0.38]} />
      <Tree p={[0.42, 0.04, -0.33]} />
    </group>
  );
}

// --- level 3 ---------------------------------------------------------------------
export function BigHouse({ color }) {
  const c = useColors(color);
  const pyramid = (x, w, d, h, y) => (
    <mesh position={[x, y, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w, 1, d]} castShadow>
      <coneGeometry args={[0.5, h, 4]} />
      <meshStandardMaterial color={c.roof} flatShading />
    </mesh>
  );
  return (
    <group>
      <Box p={[0, 0.02, 0]} s={[1.7, 0.04, 1.08]} c="#b8b2a7" />
      {/* central block, two storeys */}
      <Box p={[0, 0.33, -0.02]} s={[0.78, 0.6, 0.66]} c={c.wall} shadow />
      <Gable p={[0, 0.63, -0.02]} s={[0.84, 1.15, 0.74]} c={c.roof} />
      <Gable p={[0, 0.63, 0.2]} s={[0.5, 1.0, 0.5]} c={c.roof} r={[0, Math.PI / 2, 0]} />
      {/* wings with hip roofs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box p={[side * 0.62, 0.23, 0]} s={[0.5, 0.4, 0.56]} c={c.wall2} shadow />
          {pyramid(side * 0.62, 0.62, 0.7, 0.26, 0.56)}
          <Window p={[side * 0.62, 0.26, 0.285]} size={0.14} />
          <Window p={[side * 0.88, 0.26, 0]} size={0.16} facing="x" />
        </group>
      ))}
      <Box p={[0.3, 0.84, -0.18]} s={[0.09, 0.22, 0.09]} c={c.dark} />
      <Box p={[-0.7, 0.62, -0.18]} s={[0.08, 0.2, 0.08]} c={c.dark} />
      {/* columned entrance */}
      <Box p={[0, 0.07, 0.5]} s={[0.56, 0.05, 0.24]} c="#f1ede4" />
      <Box p={[0, 0.5, 0.57]} s={[0.56, 0.04, 0.2]} c="#f8fafc" />
      {[-0.24, -0.08, 0.08, 0.24].map((x) => (
        <mesh key={x} position={[x, 0.29, 0.57]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 0.42, 8]} />
          <meshStandardMaterial color="#fafaf9" />
        </mesh>
      ))}
      <Box p={[0, 0.2, 0.315]} s={[0.17, 0.3, 0.025]} c="#5b3a29" />
      {[-0.25, 0.25].map((x) => (
        <Window key={`a${x}`} p={[x, 0.24, 0.315]} size={0.14} />
      ))}
      {[-0.25, 0, 0.25].map((x) => (
        <Window key={`b${x}`} p={[x, 0.55, 0.315]} size={0.13} />
      ))}
      {/* low fence along the front, with a gap for the drive */}
      {[-0.78, -0.68, -0.58, -0.48, -0.38, 0.38, 0.48, 0.58, 0.68, 0.78].map((x) => (
        <Box key={x} p={[x, 0.07, 0.5]} s={[0.025, 0.1, 0.025]} c="#f8fafc" />
      ))}
      <Box p={[-0.58, 0.1, 0.5]} s={[0.46, 0.015, 0.015]} c="#f8fafc" />
      <Box p={[0.58, 0.1, 0.5]} s={[0.46, 0.015, 0.015]} c="#f8fafc" />
      <Tree p={[-0.72, 0.04, -0.36]} s={1.3} />
      <Tree p={[0.72, 0.04, -0.36]} s={1.3} />
      <Shrub p={[-0.3, 0.07, 0.46]} />
      <Shrub p={[0.3, 0.07, 0.46]} />
    </group>
  );
}

// --- level 4 ---------------------------------------------------------------------
function useGlass(color) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const spandrel = `#${tone(color, BLACK, 0.2).getHexString()}`;
    ctx.fillStyle = spandrel;
    ctx.fillRect(0, 0, 128, 256);
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 5; c++) {
        const lit = (r * 5 + c * 11) % 7 === 0;
        const g = ctx.createLinearGradient(0, 0, 0, 14);
        g.addColorStop(0, lit ? '#fde68a' : '#9bd3f0');
        g.addColorStop(1, lit ? '#f5c842' : '#3b82b6');
        ctx.fillStyle = g;
        ctx.fillRect(8 + c * 23, 7 + r * 17.5, 17, 12);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function Skyscraper({ color }) {
  const glass = useGlass(color);
  const c = useColors(color);
  const tower = (y, w, h, d, key) => (
    <group key={key} position={[0, y, 0]}>
      <mesh castShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial map={glass} roughness={0.25} metalness={0.2} />
      </mesh>
      {/* corner mullions in the owner's colour */}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <Box key={`${sx}${sz}`} p={[(sx * w) / 2, 0, (sz * d) / 2]} s={[0.045, h + 0.02, 0.045]} c={color} />
      )))}
      <Box p={[0, h / 2 + 0.02, 0]} s={[w + 0.06, 0.04, d + 0.06]} c={c.roof} />
    </group>
  );
  return (
    <group>
      <Box p={[0, 0.02, 0]} s={[1.14, 0.04, 0.96]} c="#b8b2a7" />
      {/* podium with canopy and sign */}
      <Box p={[0, 0.17, 0]} s={[1.06, 0.26, 0.88]} c={c.wall} shadow />
      <Box p={[0, 0.31, 0.02]} s={[1.1, 0.03, 0.92]} c="#f8fafc" />
      <Box p={[0, 0.27, 0.46]} s={[0.5, 0.035, 0.18]} c={c.roof} />
      <Box p={[0, 0.2, 0.445]} s={[0.36, 0.09, 0.02]} c="#fde68a" emissive="#f59e0b" />
      {[-0.4, 0.4].map((x) => (
        <Box key={x} p={[x, 0.15, 0.445]} s={[0.22, 0.14, 0.02]} c="#93c5fd" emissive="#1d4ed8" />
      ))}
      {tower(1.1, 0.8, 1.55, 0.64, 'a')}
      {tower(2.2, 0.6, 0.7, 0.5, 'b')}
      {tower(2.75, 0.4, 0.4, 0.34, 'c')}
      {/* spire and beacon */}
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[0.012, 0.025, 0.7, 6]} />
        <meshStandardMaterial color="#e5e7eb" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 3.56, 0]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      <Tree p={[-0.46, 0.04, 0.4]} />
      <Tree p={[0.46, 0.04, 0.4]} />
    </group>
  );
}

// --- beaches ---------------------------------------------------------------------
/** Over-water bungalow: stilts, a dark deck, thatched roofs, a plunge pool and loungers. */
export function BeachVilla({ color }) {
  const c = useColors(color);
  // Thatch tinted toward the owner's colour, so the roof reads as theirs.
  const thatch = `#${tone(color, new THREE.Color('#b8aa92'), 0.35).getHexString()}`;
  const fringe = `#${tone(color, BLACK, 0.2).getHexString()}`;
  const wood = '#5a3b27';
  const deckY = 0.2;
  const roof = (x, z, radius, h, y, sz = 0.8) => (
    <group position={[x, y, z]}>
      <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, sz]} castShadow>
        <coneGeometry args={[radius, h, 4]} />
        <meshStandardMaterial color={thatch} flatShading />
      </mesh>
      {/* shaggy thatch fringe around the eaves */}
      <mesh position={[0, -h / 2 + 0.015, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.02, 1, sz * 1.02]}>
        <coneGeometry args={[radius, 0.05, 4]} />
        <meshStandardMaterial color={fringe} flatShading />
      </mesh>
    </group>
  );
  return (
    <group>
      {/* stilts */}
      {[[-0.72, -0.4], [0, -0.4], [0.72, -0.4], [-0.72, 0.4], [0, 0.4], [0.72, 0.4]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.1, z]}>
          <cylinderGeometry args={[0.04, 0.045, 0.2, 8]} />
          <meshStandardMaterial color="#cfd4d6" />
        </mesh>
      ))}
      {/* deck */}
      <Box p={[0, deckY, 0]} s={[1.62, 0.05, 0.98]} c={wood} shadow />
      <Box p={[0, deckY - 0.04, 0]} s={[1.66, 0.03, 1.02]} c="#3f2a1b" />
      {/* the hut on the right: back wall, side screen and a lit interior */}
      <Box p={[0.42, 0.38, -0.4]} s={[0.84, 0.3, 0.04]} c="#6b4630" />
      <Box p={[0.82, 0.38, -0.12]} s={[0.04, 0.3, 0.56]} c="#6b4630" />
      <Box p={[0.42, 0.34, -0.36]} s={[0.76, 0.22, 0.01]} c="#d7b48a" emissive="#f59e0b" />
      <Box p={[0.78, 0.4, 0.12]} s={[0.07, 0.34, 0.07]} c="#6b4630" />
      {[[0.02, -0.38], [0.8, -0.38], [0.02, 0.14], [0.8, 0.14]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.38, z]}>
          <cylinderGeometry args={[0.022, 0.022, 0.34, 6]} />
          <meshStandardMaterial color="#4a2f1e" />
        </mesh>
      ))}
      {/* the left cabin's posts */}
      {[[-0.1, -0.2], [-0.1, 0.1], [-0.5, -0.2]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.38, z]}>
          <cylinderGeometry args={[0.02, 0.02, 0.34, 6]} />
          <meshStandardMaterial color="#4a2f1e" />
        </mesh>
      ))}
      {/* two overlapping thatched roofs */}
      {roof(0.42, -0.12, 0.88, 0.5, 0.8, 0.72)}
      {roof(-0.3, -0.04, 0.62, 0.4, 0.75, 0.7)}
      <mesh position={[0.42, 1.1, -0.12]}>
        <cylinderGeometry args={[0.008, 0.008, 0.26, 5]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <Box p={[0.5, 1.2, -0.12]} s={[0.16, 0.09, 0.012]} c={color} emissive={color} />
      {/* privacy screen on the left */}
      <Box p={[-0.78, 0.4, -0.1]} s={[0.04, 0.34, 0.6]} c="#6b4630" />
      {/* sofa with cushions in the owner's colour */}
      <Box p={[-0.45, 0.26, -0.4]} s={[0.5, 0.07, 0.17]} c="#f3ede2" />
      <Box p={[-0.45, 0.33, -0.47]} s={[0.5, 0.1, 0.04]} c="#f3ede2" />
      {[-0.6, -0.5, -0.4, -0.3].map((x) => (
        <Box key={x} p={[x, 0.35, -0.4]} s={[0.07, 0.07, 0.04]} c={color} r={[0.3, 0, (x * 3) % 0.4]} />
      ))}
      {/* plunge pool */}
      <Box p={[-0.5, 0.3, 0.26]} s={[0.56, 0.14, 0.44]} c="#f1ede4" shadow />
      <Box p={[-0.5, 0.375, 0.26]} s={[0.46, 0.012, 0.34]} c="#7ad6ea" emissive="#38bdf8" />
      {/* loungers */}
      {[0.12, 0.5].map((x) => (
        <group key={x} position={[x, 0.255, 0.32]}>
          <Box p={[0, 0, 0]} s={[0.22, 0.03, 0.4]} c="#d9b36b" />
          <Box p={[0, 0.04, 0.01]} s={[0.2, 0.05, 0.36]} c="#f8f5ee" />
          <Box p={[0, 0.085, -0.15]} s={[0.17, 0.04, 0.06]} c={color} />
        </group>
      ))}
      {/* steps down to the water */}
      {[0, 1, 2].map((i) => (
        <Box key={i} p={[0.12, deckY - 0.03 - i * 0.045, 0.56 + i * 0.1]} s={[0.3, 0.03, 0.1]} c={wood} />
      ))}
      <Box p={[-0.04, 0.24, 0.62]} s={[0.015, 0.1, 0.3]} c="#7b5136" />
      <Box p={[0.28, 0.24, 0.62]} s={[0.015, 0.1, 0.3]} c="#7b5136" />
      <Box p={[0.9, 0.3, 0.3]} s={[0.04, 0.16, 0.5]} c={c.dark} />
    </group>
  );
}

const MODELS = { 0: LandFlag, 1: SmallHouse, 2: MediumHouse, 3: BigHouse, 4: Skyscraper };
// Widest footprint is the villa (1.7 x 1.08); the shared scale is chosen so it fits the area.
const FIT = [1.7, 1.1];

/** The owner's building, drawn in a w x d area centred on the origin. Beaches get the villa. */
export default function PlayerBuildings({ level, color, width, depth, beach = false }) {
  if (beach) {
    const scale = Math.min(width / 1.7, depth / 1.1, 1.1);
    return (
      <group scale={scale}>
        <BeachVilla color={color} />
      </group>
    );
  }
  const Model = MODELS[Math.min(4, level)];
  if (!Model) return null;
  const scale = Math.min(width / FIT[0], depth / FIT[1], 1.1);
  return (
    <group scale={scale}>
      <Model color={color} />
    </group>
  );
}
