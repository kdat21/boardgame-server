import { CARDS } from '@games/phao-tet-engine';
import { backUrl, faceUrl } from './cardFace.js';

const SIZES = {
  xs: 'h-14 w-10 rounded-md',
  sm: 'h-24 w-16 rounded-lg',
  md: 'h-36 w-24 rounded-xl',
  lg: 'h-48 w-32 rounded-xl',
  hand: 'h-[13.5rem] w-[9.35rem] rounded-2xl',
};

/** The card's emoji, as printed in the corner of the card. */
export function CardIcon({ kind, className }) {
  return <span className={className}>{CARDS[kind]?.emoji ?? '✨'}</span>;
}

/** The back of a card: a red envelope pattern with a lantern and a firecracker. */
export function CardBack({ size = 'md', className = '' }) {
  return (
    <img
      src={backUrl()}
      alt=""
      draggable={false}
      className={`${SIZES[size]} ${className} shrink-0 select-none object-fill shadow-md ring-1 ring-black/30`}
    />
  );
}

/**
 * A face-up card, or its back when `card.hidden`. Clickable when `onClick` is set.
 * Hover shows the card's rule text.
 */
export default function Card({ card, size = 'md', selected = false, onClick, disabled = false, className = '', count }) {
  if (!card || card.hidden) {
    const back = <CardBack size={size} className={selected ? 'ring-4 ring-brass' : ''} />;
    return onClick ? (
      <button type="button" onClick={onClick} disabled={disabled} className={`${className} transition ${selected ? '-translate-y-3' : 'hover:-translate-y-1'}`} aria-label="Lá bài úp">
        {back}
      </button>
    ) : (
      back
    );
  }
  const def = CARDS[card.kind] ?? { name: card.kind, text: '' };
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      title={`${def.title ?? def.name} (${def.name}) — ${def.text}`}
      className={`${SIZES[size]} ${className} relative block shrink-0 overflow-hidden text-left shadow-md ring-1 ring-black/30 transition
        ${onClick && !disabled ? 'hover:-translate-y-1' : ''} ${selected ? '-translate-y-3 ring-4 ring-brass' : ''} ${disabled ? 'opacity-50' : ''}`}
    >
      <img src={faceUrl(card.kind)} alt={def.name} draggable={false} className="h-full w-full select-none object-fill" />
      {card.faceUp && <span className="absolute right-1 top-1 rounded bg-black/60 px-1 text-[8px] font-bold text-white">NGỬA</span>}
      {count != null && (
        <span className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-[10px] font-bold text-white">×{count}</span>
      )}
    </Tag>
  );
}
