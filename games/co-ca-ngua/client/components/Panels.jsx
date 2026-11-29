import { useEffect, useState } from 'react';
import { Dices, Timer } from 'lucide-react';
import { useCountdown } from '@boardgames/ui';
import { useNgua } from '../store.js';
import { actions } from '../socket.js';
import { useBoardView } from '../view.js';

// Cube rotation [x, y] that brings each value to the front.
const FACE_ROTATION = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACES = [
  [1, 'translateZ(var(--h))'],
  [6, 'rotateY(180deg) translateZ(var(--h))'],
  [2, 'rotateY(90deg) translateZ(var(--h))'],
  [5, 'rotateY(-90deg) translateZ(var(--h))'],
  [3, 'rotateX(90deg) translateZ(var(--h))'],
  [4, 'rotateX(-90deg) translateZ(var(--h))'],
];

export function Die({ value = 1, spins = 0, turnsX = 2, turnsY = 1, used = false }) {
  const [x, y] = FACE_ROTATION[value] ?? FACE_ROTATION[1];
  const transform = `rotateX(${x + spins * turnsX * 360}deg) rotateY(${y + spins * turnsY * 360}deg)`;
  return (
    <div className={`ngua-die ${used ? 'opacity-35' : ''}`}>
      <div className="ngua-die-tilt">
        <div className="ngua-die-cube" style={{ transform }}>
          {FACES.map(([face, t]) => (
            <div key={face} className="ngua-die-face" style={{ transform: t }}>
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className={PIPS[face].includes(i) ? 'ngua-die-pip' : ''} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** What to do now, without naming anyone: the board shows whose turn it is. */
function statusLine(v) {
  const { s } = v;
  if (s.phase === 'ended') return 'Ván đấu đã kết thúc';
  const stage = s.turn?.stage;
  if (!v.myTurn) return 'Lượt đối thủ';
  if (stage === 'roll') return 'Lượt bạn — gieo xúc xắc!';
  if (stage === 'move') return v.legal.length > 1 ? 'Chọn ngựa để đi' : 'Đang đi…';
  if (stage === 'idle') return 'Không có nước đi';
  return 'Lượt bạn';
}

/**
 * Small control floating over the board: whose colour is playing, the turn
 * timer and the roll button. In 2D it also shows the dice; in 3D they land on the table.
 */
export function TurnHud({ showDice }) {
  const v = useBoardView();
  const dice = useNgua((st) => st.dice);
  const deadline = v?.s.turn?.deadline;
  const seconds = useCountdown(deadline, Boolean(deadline));
  if (!v) return null;
  const { s } = v;
  const count = s.rules.dice;
  const t = s.turn;
  const values = t?.dice?.length ? t.dice.map((d) => d.value) : dice.values.length ? dice.values : Array(count).fill(1);
  const cur = s.players.find((p) => p.id === s.currentId);
  const canRoll = v.myTurn && t?.stage === 'roll';

  return (
    <div className="absolute bottom-3 left-1/2 z-20 w-[min(22rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-sea-700 bg-sea-950/80 p-3 shadow-2xl backdrop-blur sm:left-auto sm:right-4 sm:w-64 sm:translate-x-0">
      <div className="flex items-center gap-2">
        {cur && <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/70" style={{ background: cur.color }} />}
        <span className="flex-1 text-sm font-semibold">{statusLine(v)}</span>
        {deadline && s.phase === 'playing' && (
          <span className={`flex items-center gap-1 text-sm font-bold tabular-nums ${seconds <= 5 ? 'text-rose-400' : 'text-brass'}`}>
            <Timer size={14} /> {seconds}s
          </span>
        )}
      </div>
      <div className="mt-2.5 flex items-center gap-3">
        {showDice && (
          <div className="flex gap-2.5">
            {values.slice(0, count).map((value, i) => (
              <Die key={i} value={value} spins={dice.nonce} turnsX={i ? 1 : 2} turnsY={i ? 2 : 1} used={Boolean(t?.dice?.[i]?.used)} />
            ))}
          </div>
        )}
        <button
          onClick={actions.roll}
          disabled={!canRoll}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full bg-brass px-4 py-2.5 font-bold text-ink shadow-lg transition hover:bg-[#f0c874] active:scale-95 disabled:bg-sea-700 disabled:text-sea-300 disabled:shadow-none ${canRoll ? 'ngua-roll-ready' : ''}`}
        >
          <Dices size={18} /> Gieo
        </button>
      </div>
    </div>
  );
}

/** mm:ss left in a timed game. */
export function GameClock() {
  const clock = useNgua((st) => st.s?.clock);
  const phase = useNgua((st) => st.s?.phase);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!clock || phase !== 'playing') return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [clock, phase]);
  if (!clock) return null;
  const left = Math.max(0, Math.ceil((clock.endsAt - now) / 1000));
  const shown = phase === 'playing' ? left : 0;
  const mm = String(Math.floor(shown / 60)).padStart(2, '0');
  const ss = String(shown % 60).padStart(2, '0');
  return (
    <span
      className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-bold tabular-nums ${shown <= 60 ? 'bg-rose-900/80 text-rose-100' : 'bg-sea-900/80 text-brass'}`}
      title="Thời gian còn lại"
    >
      <Timer size={15} /> {mm}:{ss}
    </span>
  );
}
