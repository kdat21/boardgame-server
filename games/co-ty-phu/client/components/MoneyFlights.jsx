import { useLayoutEffect, useRef } from 'react';
import { money } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';

const COINS = 6;
const LEG_MS = 700;

function centreOf(el) {
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Where on screen a money endpoint is: a player's avatar, or the middle of the board for the bank. */
function pointOf(id) {
  if (id === 'bank') return centreOf(document.querySelector('[data-board-center]'));
  return centreOf(document.querySelector(`[data-avatar="${CSS.escape(String(id))}"]`));
}

/**
 * Coins travelling through the middle of the board: player -> bank, bank -> player,
 * or player -> middle -> player. Positions are read from the DOM when the flight starts.
 */
function Flight({ flight }) {
  const root = useRef(null);
  const removeFlight = useGameStore((s) => s.removeFlight);

  useLayoutEffect(() => {
    const el = root.current;
    const centre = pointOf('bank');
    const from = flight.from === 'bank' ? centre : pointOf(flight.from);
    const to = flight.to === 'bank' ? centre : pointOf(flight.to);
    const path = [from, centre, to].filter((p, i, a) => i === 0 || p !== a[i - 1]);
    const legs = path.length - 1;
    const duration = legs * LEG_MS;
    const animations = [...el.children].map((coin, i) => {
      const jitter = i === 0 ? { x: 0, y: 0 } : { x: Math.sin(i * 2.4) * 14, y: Math.cos(i * 1.7) * 14 };
      const keyframes = path.map((p, k) => ({
        transform: `translate(${p.x + jitter.x}px, ${p.y + jitter.y}px) translate(-50%, -50%) scale(${k === 0 || k === legs ? 0.8 : 1.15})`,
        opacity: k === 0 || k === legs ? 0.2 : 1,
        offset: k / legs,
      }));
      return coin.animate(keyframes, { duration, delay: i * 90, easing: 'ease-in-out', fill: 'both' });
    });
    const last = animations[animations.length - 1];
    last.onfinish = () => removeFlight(flight.id);
    return () => animations.forEach((a) => a.cancel());
  }, [flight, removeFlight]);

  const gain = flight.from === 'bank';
  return (
    <div ref={root}>
      {Array.from({ length: COINS }, (_, i) =>
        i === 0 ? (
          <div
            key={i}
            className="fixed left-0 top-0 z-[70] whitespace-nowrap rounded-full bg-brass px-3 py-1 text-sm font-bold text-ink shadow-lg"
            style={{ opacity: 0 }}
          >
            {gain ? '+' : ''}{money(flight.amount)}
          </div>
        ) : (
          <div
            key={i}
            className="fixed left-0 top-0 z-[69] flex h-5 w-5 items-center justify-center rounded-full border border-brass-dark bg-brass text-[10px] font-bold text-ink shadow"
            style={{ opacity: 0 }}
          >
            ƒ
          </div>
        ),
      )}
    </div>
  );
}

export default function MoneyFlights() {
  const flights = useGameStore((s) => s.flights);
  return (
    <div className="pointer-events-none fixed inset-0 z-[60]">
      {flights.map((f) => (
        <Flight key={f.id} flight={f} />
      ))}
    </div>
  );
}
