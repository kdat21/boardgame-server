import { useEffect, useLayoutEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';
import { GROUPS, LABELS, TILE, money, rentFor } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';

const HEADER = {
  [TILE.BEACH]: '#0e7490',
  [TILE.START]: '#14532d',
  [TILE.ISLAND]: '#1e3a5f',
  [TILE.CHAMPIONSHIP]: '#854d0e',
  [TILE.TOUR]: '#4c1d95',
  [TILE.SECRET]: '#3b2f1a',
  [TILE.TAX]: '#44403c',
};

/** Floating info card for the tile under the cursor. Shared by the 2D and 3D boards. */
export default function TileTooltip() {
  const index = useGameStore((s) => s.hoveredTile);
  const tiles = useGameStore((s) => s.tiles);
  const players = useGameStore((s) => s.players);
  const ref = useRef(null);
  const pointer = useRef({ x: 0, y: 0 });

  const place = () => {
    const el = ref.current;
    if (!el) return;
    const { x, y } = pointer.current;
    const left = Math.max(8, Math.min(x + 18, window.innerWidth - el.offsetWidth - 8));
    let top = y + 20;
    if (top + el.offsetHeight > window.innerHeight - 8) top = y - el.offsetHeight - 14;
    el.style.transform = `translate(${left}px, ${Math.max(8, top)}px)`;
  };

  useEffect(() => {
    const move = (e) => {
      pointer.current = { x: e.clientX, y: e.clientY };
      place();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', move);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', move);
    };
  }, []);
  useLayoutEffect(place);

  const tile = index == null ? null : tiles[index];
  if (!tile) return null;

  const isCity = tile.type === TILE.CITY;
  const isProperty = isCity || tile.type === TILE.BEACH;
  const owner = players.find((p) => p.id === tile.ownerId);
  const kind = isCity ? GROUPS[tile.group].name : tile.type === TILE.BEACH ? LABELS.beach : tile.subtitle;

  return (
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed left-0 top-0 z-30 w-72 overflow-hidden rounded-xl border border-sea-600 bg-sea-900 shadow-2xl"
    >
      <div className="px-3 py-1.5 text-white" style={{ background: isCity ? GROUPS[tile.group].color : HEADER[tile.type] }}>
        <div className="font-display text-base font-bold leading-tight">{tile.name}</div>
        {kind && <div className="text-[11px] font-semibold uppercase tracking-wide opacity-85">{kind}</div>}
      </div>
      <div className="space-y-1.5 px-3 py-2.5">
        {tile.landmarkName && (
          <div className="flex items-start gap-1.5 text-sm font-semibold text-brass">
            <MapPin size={15} className="mt-0.5 shrink-0" />
            {tile.landmarkName}
          </div>
        )}
        {tile.attractionDesc && <p className="text-xs leading-snug text-sea-300">{tile.attractionDesc}</p>}
        {isProperty && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-sea-700 pt-2 text-xs">
            <span>
              Giá <b className="tabular-nums">{money(tile.price)}</b>
            </span>
            {owner ? (
              <>
                <span>
                  Phí <b className="tabular-nums text-brass">{money(rentFor(tile, tiles))}</b>
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: owner.color }} />
                  {owner.name}
                </span>
                {isCity && <span className="text-sea-300">{LABELS.levels[tile.buildingLevel]}</span>}
              </>
            ) : (
              <span className="text-sea-300">Chưa có chủ</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
