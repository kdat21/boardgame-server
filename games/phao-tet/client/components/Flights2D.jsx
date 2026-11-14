import { useLayoutEffect, useRef } from 'react';
import { usePhao } from '../store.js';
import Card, { CardBack } from './Card.jsx';

const W = 96; // a medium card, in px
const H = 144;
const DURATION = 620;

function centre(anchor) {
  const el = document.querySelector(`[data-anchor="${anchor}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, scale: Math.min(1.25, Math.max(0.35, r.height / H)) };
}

/** One card travelling between two places marked with data-anchor. */
function Flight({ flight }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const end = usePhao((s) => s.endFlight);

  useLayoutEffect(() => {
    const a = centre(flight.from);
    const b = centre(flight.to);
    if (!a || !b || !outer.current.animate) {
      end(flight.id);
      return undefined;
    }
    const at = (x, y, s, r) => `translate(${x - W / 2}px, ${y - H / 2}px) rotate(${r}deg) scale(${s})`;
    const lift = Math.min(a.y, b.y) - 70;
    const timing = { duration: DURATION, delay: flight.delay ?? 0, easing: 'cubic-bezier(.3,.7,.25,1)', fill: 'both' };
    const move = outer.current.animate(
      [
        { transform: at(a.x, a.y, a.scale, -10), opacity: 0.9 },
        { transform: at((a.x + b.x) / 2, lift, Math.max(a.scale, b.scale) * 1.15, 6), opacity: 1, offset: 0.5 },
        { transform: at(b.x, b.y, b.scale, 0), opacity: 1 },
      ],
      timing,
    );
    if (flight.reveal === 'flip') {
      inner.current.animate(
        [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.35 }, { transform: 'rotateY(0deg)' }],
        timing,
      );
    }
    move.onfinish = () => end(flight.id);
    return () => move.cancel();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const showBack = flight.reveal === 'back' || !flight.card;
  return (
    <div ref={outer} className="absolute left-0 top-0" style={{ width: W, height: H, perspective: 900, opacity: 0 }}>
      <div
        ref={inner}
        className="relative h-full w-full"
        style={{ transformStyle: 'preserve-3d', transform: showBack ? 'rotateY(180deg)' : 'none' }}
      >
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
          {flight.card && <Card card={flight.card} size="md" />}
        </div>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
          <CardBack size="md" />
        </div>
      </div>
    </div>
  );
}

/** Cards flying across the 2D table. */
export default function Flights2D() {
  const flights = usePhao((s) => s.flights);
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      {flights.map((f) => (
        <Flight key={f.id} flight={f} />
      ))}
    </div>
  );
}

/** Ids of cards still in the air towards `anchor`, so the destination can wait for them. */
export const useInFlight = (anchor) =>
  usePhao((s) => s.flights.filter((f) => f.to === anchor && f.card).map((f) => f.card.id).join(','));
