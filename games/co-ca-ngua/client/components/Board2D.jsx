import { useState } from 'react';
import { CENTER, HOME_START, SEATS, STABLE_CENTER, STABLE_SLOTS, TRACK, boardCells, cellOf } from '@games/co-ca-ngua-engine';
import { useNgua } from '../store.js';
import { actions } from '../socket.js';
import { useBoardView } from '../view.js';
import { HorsePiece } from './HorsePiece.jsx';

// The board as an SVG on the 15 × 15 grid, 10 units per cell.
const U = 10;
const px = ([r, c]) => [(c + 0.5) * U, (r + 0.5) * U];
const CELLS = boardCells();

function Arrow({ from, to }) {
  const [x, y] = from;
  const angle = (Math.atan2(to[1] - y, to[0] - x) * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none">
      <path d="M-2.6 -2.4 L2.6 0 L-2.6 2.4 Z" fill="#fff" />
    </g>
  );
}

function Stable({ seat, v }) {
  const color = v.color(seat);
  const [cx, cy] = px(v.view(STABLE_CENTER[seat]));
  const player = v.bySeat[seat];
  const active = player && v.s.currentId === player.id && v.s.phase === 'playing';
  return (
    <g>
      <rect x={cx - 28} y={cy - 28} width={56} height={56} rx={7} fill={color} fillOpacity={player ? 0.22 : 0.08} stroke={color} strokeWidth={active ? 2.6 : 1.6} className={active ? 'ngua-stable-active' : ''} />
      <rect x={cx - 23} y={cy - 23} width={46} height={46} rx={5} fill="none" stroke={color} strokeOpacity={0.45} strokeWidth={0.6} strokeDasharray="2 1.5" />
      {STABLE_SLOTS[seat].map((slot, i) => {
        const [x, y] = px(v.view(slot));
        return <circle key={i} cx={x} cy={y} r={6.2} fill="#000" fillOpacity={0.12} stroke={color} strokeOpacity={0.5} strokeWidth={0.6} />;
      })}
    </g>
  );
}

function Cells({ v }) {
  return CELLS.map((cell) => {
    const [x, y] = px(v.view([cell.r, cell.c]));
    const color = v.color(cell.seat);
    const key = `${cell.kind}-${cell.r}-${cell.c}`;
    if (cell.kind === 'home') {
      return (
        <g key={key}>
          <rect x={x - 4.4} y={y - 4.4} width={8.8} height={8.8} rx={1.6} fill={color} fillOpacity={0.55} stroke={color} strokeWidth={0.6} />
          <text x={x} y={y + 2} textAnchor="middle" fontSize={5.4} fontWeight={800} fill="#fff" pointerEvents="none">
            {cell.index}
          </text>
        </g>
      );
    }
    if (cell.kind === 'start') {
      const next = px(v.view(TRACK[(cell.index + 1) % TRACK.length]));
      return (
        <g key={key}>
          <circle cx={x} cy={y} r={4.5} fill={color} stroke="#fff" strokeWidth={0.7} />
          <Arrow from={[x, y]} to={next} />
          <title>Ô xuất chuồng</title>
        </g>
      );
    }
    if (cell.kind === 'gate') {
      return (
        <g key={key}>
          <circle cx={x} cy={y} r={4.5} fill={color} fillOpacity={0.75} stroke={color} strokeWidth={0.6} />
          <circle cx={x} cy={y} r={2.2} fill="#fff" fillOpacity={0.85} />
        </g>
      );
    }
    return <circle key={key} cx={x} cy={y} r={4.3} fill="#fffaf0" stroke={color} strokeWidth={1.1} strokeOpacity={0.85} />;
  });
}

/** Four triangles in the centre, each pointing at a seat's home column. */
function Center({ v }) {
  const [cx, cy] = px(CENTER);
  const h = U / 2;
  const corners = [
    [cx - h, cy - h],
    [cx + h, cy - h],
    [cx + h, cy + h],
    [cx - h, cy + h],
  ];
  // Triangle i sits on the side facing home column of the seat at that side.
  return [0, 1, 2, 3].map((side) => {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    // Side 0 = top edge; which seat's home column arrives there?
    const seat = [0, 1, 2, 3].find((s) => {
      const [r, c] = v.view(cellOf(s, HOME_START + 5));
      return side === 0 ? r < 7 : side === 1 ? c > 7 : side === 2 ? r > 7 : c < 7;
    });
    return <path key={side} d={`M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${cx} ${cy} Z`} fill={v.color(seat)} stroke="#fffaf0" strokeWidth={0.5} />;
  });
}

/** Where every horse is drawn, with horses sharing a cell nudged apart. */
function placements(v, shown) {
  const list = [];
  const count = new Map();
  for (const p of v.s.players) {
    const seat = p.seat;
    if (seat === null || !shown?.[p.id]) continue;
    shown[p.id].forEach((progress, horse) => {
      const cell = v.view(cellOf(seat, progress, horse));
      const key = cell.join();
      const n = count.get(key) ?? 0;
      count.set(key, n + 1);
      list.push({ player: p, horse, progress, cell, n });
    });
  }
  return list.map((h) => {
    const [x, y] = px(h.cell);
    const total = count.get(h.cell.join());
    const off = total > 1 ? (h.n - (total - 1) / 2) * 3.2 : 0;
    return { ...h, x: x + off, y: y - off * 0.4 };
  });
}

export default function Board2D() {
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
  const mySeat = v.me?.seat;

  const clickHorse = (horse) => {
    const moves = movesOf(horse);
    if (moves.length === 1) actions.move(moves[0]);
    else if (moves.length > 1) select(selected === horse ? null : horse);
  };

  const horses = placements(v, shown);
  // Draw the walking horse last so it passes over the others.
  horses.sort((a, b) => Number(walking?.playerId === a.player.id && walking?.horse === a.horse) - Number(walking?.playerId === b.player.id && walking?.horse === b.horse));

  return (
    <svg viewBox="-3 -3 156 156" className="ngua-board-svg h-full w-full select-none" role="img" aria-label="Bàn cờ cá ngựa">
      <defs>
        <filter id="ngua-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0.8" stdDeviation="0.8" floodOpacity="0.45" />
        </filter>
      </defs>
      <rect x={-2} y={-2} width={154} height={154} rx={8} fill="#f3ead6" stroke="#b98a2e" strokeWidth={1.4} />
      {Array.from({ length: SEATS }, (_, seat) => (
        <Stable key={seat} seat={seat} v={v} />
      ))}
      <Cells v={v} />
      <Center v={v} />

      {targets.map((m) => {
        const [x, y] = px(v.view(cellOf(mySeat, m.to)));
        const label = m.from < 0 ? 'Ra' : `${m.dir < 0 ? '↶' : '+'}${m.value}`;
        return (
          <g
            key={`${m.horse}-${m.dir}-${m.value}`}
            className="cursor-pointer"
            onClick={() => actions.move(m)}
            role="button"
            tabIndex={0}
            aria-label={`Đi tới đây (${label})`}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), actions.move(m))}
          >
            <circle cx={x} cy={y} r={5.4} fill="#f5c842" fillOpacity={0.35} stroke={m.capture.length ? '#e11d48' : '#b98a2e'} strokeWidth={1} strokeDasharray="2 1" className="ngua-target" />
            <text x={x} y={y - 6.8} textAnchor="middle" fontSize={4} fontWeight={800} fill={m.capture.length ? '#be123c' : '#7a5a14'} pointerEvents="none">
              {m.capture.length ? `Đá! ${label}` : label}
            </text>
          </g>
        );
      })}

      {kicks.map((k) => {
        const [x, y] = px(v.view(k.cell));
        return (
          <g key={k.id} pointerEvents="none">
            <circle cx={x} cy={y} r={5} fill="none" stroke="#e11d48" strokeWidth={1.4} className="ngua-kick" style={{ transformOrigin: `${x}px ${y}px` }} />
          </g>
        );
      })}

      {horses.map((h) => {
        const mine = h.player.id === v.myId;
        const movable = mine && movesOf(h.horse).length > 0;
        const isWalking = walking?.playerId === h.player.id && walking?.horse === h.horse;
        return (
          <g
            key={`${h.player.id}-${h.horse}`}
            className={`ngua-horse ${movable ? 'cursor-pointer' : ''}`}
            style={{ transform: `translate(${h.x}px, ${h.y}px)` }}
            onClick={movable ? () => clickHorse(h.horse) : undefined}
            role={movable ? 'button' : undefined}
            tabIndex={movable ? 0 : undefined}
            aria-label={movable ? `Ngựa ${h.horse + 1}` : undefined}
            onKeyDown={movable ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), clickHorse(h.horse)) : undefined}
            onMouseEnter={movable ? () => setHover(h.horse) : undefined}
            onMouseLeave={movable ? () => setHover(null) : undefined}
          >
            {movable && <circle r={6.4} fill="none" stroke="#f5c842" strokeWidth={1.2} className={selected === h.horse ? '' : 'ngua-movable'} />}
            <g transform={isWalking ? 'translate(0 -1.6) scale(1.12)' : undefined}>
              <HorsePiece color={h.player.color} size={10} />
            </g>
            <title>{`${h.player.name} — ngựa ${h.horse + 1}`}</title>
          </g>
        );
      })}
    </svg>
  );
}
