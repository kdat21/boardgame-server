import { Dices } from 'lucide-react';

// Cube rotation [x, y] that brings each value to the front.
const FACE_ROTATION = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
// Pip positions on a 3x3 grid.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACES = [
  [1, 'translateZ(var(--h))'],
  [6, 'rotateY(180deg) translateZ(var(--h))'],
  [2, 'rotateY(90deg) translateZ(var(--h))'],
  [5, 'rotateY(-90deg) translateZ(var(--h))'],
  [3, 'rotateX(90deg) translateZ(var(--h))'],
  [4, 'rotateX(-90deg) translateZ(var(--h))'],
];

function Die({ value, spins, turnsX, turnsY }) {
  const [x, y] = FACE_ROTATION[value] ?? FACE_ROTATION[1];
  // Whole extra turns per roll make the cube tumble before settling on its face.
  const transform = `rotateX(${x + spins * turnsX * 360}deg) rotateY(${y + spins * turnsY * 360}deg)`;
  return (
    <div className="die-scene">
      <div className="die-tilt">
        <div className="die-cube" style={{ transform }}>
          {FACES.map(([face, faceTransform]) => (
            <div key={face} className="die-face" style={{ transform: faceTransform }}>
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className={PIPS[face].includes(i) ? 'die-pip' : ''} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Dice({ dice, rollNonce, canRoll, onRoll, doublesCount, row = false }) {
  return (
    <div className={`flex items-center ${row ? 'gap-[2.4cqw]' : 'flex-col gap-[1.6cqw]'}`}>
      <div className="flex gap-[2.4cqw]" aria-label={`Xúc xắc: ${dice[0]} và ${dice[1]}`}>
        <Die value={dice[0]} spins={rollNonce} turnsX={2} turnsY={1} />
        <Die value={dice[1]} spins={rollNonce} turnsX={1} turnsY={2} />
      </div>
      <button
        onClick={onRoll}
        disabled={!canRoll}
        className="flex items-center gap-[0.7cqw] rounded-full bg-brass px-[2.4cqw] py-[0.9cqw] text-[1.7cqw] font-bold text-ink shadow-lg transition
          hover:bg-[#f0c874] active:scale-95 disabled:bg-sea-700 disabled:text-sea-300 disabled:shadow-none"
      >
        <Dices style={{ width: '2cqw', height: '2cqw' }} />
        Đổ xúc xắc
      </button>
      <div className={`text-[1.3cqw] font-semibold text-brass ${row ? 'w-[5cqw]' : 'h-[1.6cqw]'}`}>
        {doublesCount > 0 && `Đôi ×${doublesCount}`}
      </div>
    </div>
  );
}
