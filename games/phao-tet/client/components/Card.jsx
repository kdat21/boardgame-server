import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowUpFromLine,
  Ban,
  Bomb,
  Box,
  Candy,
  Carrot,
  ChevronsRight,
  Cherry,
  Citrus,
  CircleDashed,
  CookingPot,
  Copy,
  Crosshair,
  Droplets,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  Ghost,
  Gift,
  Hand,
  HandHeart,
  Layers,
  Link2,
  Megaphone,
  Nut,
  PartyPopper,
  Pickaxe,
  RefreshCcw,
  ScanEye,
  Share2,
  Shield,
  Shovel,
  Shuffle,
  SkipForward,
  Skull,
  Sparkles,
  Swords,
  Tag,
  Telescope,
  Trash2,
  Vault,
  Wand2,
  WandSparkles,
} from 'lucide-react';
import { CARDS, GROUPS } from '@games/phao-tet-engine';

export const ICONS = {
  ArrowDownToLine, ArrowDownUp, ArrowUpFromLine, Ban, Bomb, Box, Candy, Carrot, ChevronsRight, Cherry, Citrus,
  CircleDashed, CookingPot, Copy, Crosshair, Droplets, Dumbbell, Eye, EyeOff, Flame, Ghost, Gift, Hand, HandHeart,
  Layers, Link2, Megaphone, Nut, PartyPopper, Pickaxe, RefreshCcw, ScanEye, Share2, Shield, Shovel, Shuffle,
  SkipForward, Skull, Sparkles, Swords, Tag, Telescope, Trash2, Vault, Wand2, WandSparkles,
};

const SIZES = {
  xs: { box: 'h-14 w-10', name: 'text-[8px]', text: null, radius: 'rounded-md' },
  sm: { box: 'h-24 w-16', name: 'text-[10px]', text: null, radius: 'rounded-lg' },
  md: { box: 'h-36 w-24', name: 'text-xs', text: 'text-[9px]', radius: 'rounded-xl' },
  lg: { box: 'h-48 w-32', name: 'text-sm', text: 'text-[11px]', radius: 'rounded-xl' },
};

export function CardIcon({ kind, className, style }) {
  const Icon = ICONS[CARDS[kind]?.icon] ?? Sparkles;
  return <Icon className={className} style={style} />;
}

/** The back of a card: a red envelope with a firecracker. */
export function CardBack({ size = 'md', className = '' }) {
  const s = SIZES[size];
  return (
    <div
      className={`${s.box} ${s.radius} ${className} flex shrink-0 items-center justify-center border-2 border-brass-dark shadow-md`}
      style={{ background: 'repeating-linear-gradient(45deg, #b91c1c 0 6px, #a11717 6px 12px)' }}
    >
      <div className={`flex h-[70%] w-[70%] items-center justify-center ${s.radius} border border-brass/70`}>
        <Flame className="h-1/2 w-1/2 text-brass" />
      </div>
    </div>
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
  const def = CARDS[card.kind] ?? { name: card.kind, group: 'chaos', text: '' };
  const color = GROUPS[def.group]?.color ?? '#475569';
  const s = SIZES[size];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      title={`${def.name} — ${def.text}`}
      className={`${s.box} ${s.radius} ${className} relative flex shrink-0 flex-col overflow-hidden border-2 bg-parchment text-left text-ink shadow-md transition
        ${onClick && !disabled ? 'hover:-translate-y-1' : ''} ${selected ? '-translate-y-3 ring-4 ring-brass' : ''} ${disabled ? 'opacity-50' : ''}`}
      style={{ borderColor: color }}
    >
      <div className="flex h-[42%] items-center justify-center" style={{ background: color }}>
        <CardIcon kind={card.kind} className="h-3/5 w-2/5 text-white" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 px-1 py-1">
        <div className={`${s.name} text-center font-bold leading-tight`}>{def.name}</div>
        {s.text && <div className={`${s.text} line-clamp-5 leading-snug text-stone-600`}>{def.text}</div>}
      </div>
      {card.faceUp && <span className="absolute right-1 top-1 rounded bg-black/40 px-1 text-[8px] font-bold text-white">NGỬA</span>}
      {count != null && (
        <span className="absolute left-1 top-1 rounded-full bg-black/50 px-1.5 text-[10px] font-bold text-white">×{count}</span>
      )}
    </Tag>
  );
}
