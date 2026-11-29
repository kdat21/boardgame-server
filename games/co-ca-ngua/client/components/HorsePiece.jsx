// A horse-head playing piece in SVG, centred on (0, 0) and `size` units tall.
// Our own drawing: a round base with a stylised horse head on top.
const HEAD =
  'M-2.2 3.2 C-2.4 1.2 -1.6 -0.2 -0.6 -1.1 C-1.6 -0.9 -2.7 -0.6 -3.3 -1.2 C-3.9 -1.8 -3.2 -2.7 -2.2 -3.3 C-1.2 -4 -0.4 -4.9 0.6 -5.1 L0.8 -6 L1.7 -4.9 C3.2 -4.4 3.9 -2.6 3.6 -0.4 C3.4 1.2 2.6 2 2.6 3.2 Z';

export function HorsePiece({ color, size = 10, dim = false }) {
  const k = size / 10;
  return (
    <g transform={`scale(${k})`} filter="url(#ngua-shadow)" opacity={dim ? 0.55 : 1}>
      <ellipse cx={0} cy={3.6} rx={4.4} ry={1.7} fill={color} stroke="#1f1a12" strokeWidth={0.5} />
      <path d={HEAD} fill={color} stroke="#1f1a12" strokeWidth={0.5} strokeLinejoin="round" />
      <path d="M0.6 -5.1 C-0.2 -3.6 -0.4 -2 -0.2 -0.4" fill="none" stroke="#1f1a12" strokeOpacity={0.55} strokeWidth={0.45} />
      <circle cx={1.6} cy={-3.2} r={0.45} fill="#1f1a12" />
      <path d="M-2.2 3.2 L2.6 3.2" stroke="#fff" strokeOpacity={0.5} strokeWidth={0.4} />
    </g>
  );
}

/** Stand-alone icon (for panels and dialogs). */
export function HorseIcon({ color, className = 'h-5 w-5' }) {
  return (
    <svg viewBox="-5 -6.6 10 12" className={className} aria-hidden>
      <defs>
        <filter id="ngua-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0.3" stdDeviation="0.3" floodOpacity="0.4" />
        </filter>
      </defs>
      <HorsePiece color={color} size={10} />
    </svg>
  );
}
