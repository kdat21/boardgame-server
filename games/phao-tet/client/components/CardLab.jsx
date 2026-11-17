// Developer workspace: every card face in one place (open /phao-tet/dev).
import { useEffect, useMemo, useState } from 'react';
import { CARDS, GROUPS, KINDS } from '@games/phao-tet-engine';
import { backUrl, faceUrl } from './cardFace.js';

const PLAY = { turn: 'Own turn', now: 'Any time', react: 'Reaction', watch: 'Watching', never: 'Not played' };

export default function CardLab() {
  const [group, setGroup] = useState('all');
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(220);
  const [back, setBack] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const kinds = useMemo(
    () =>
      KINDS.filter((k) => group === 'all' || CARDS[k].group === group).filter((k) => {
        const q = query.trim().toLowerCase();
        return !q || `${CARDS[k].name} ${k} ${CARDS[k].text} ${CARDS[k].flavor}`.toLowerCase().includes(q);
      }),
    [group, query],
  );

  return (
    <div className="h-full overflow-y-auto bg-sea-950 p-4 text-sea-100">
      <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-4 flex flex-wrap items-center gap-3 border-b border-sea-700 bg-sea-950/95 px-4 py-3 backdrop-blur">
        <h1 className="font-display text-lg font-bold">Card lab</h1>
        <span className="text-xs text-sea-300">{kinds.length} / {KINDS.length} cards</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, rules…"
          className="rounded-lg border border-sea-700 bg-sea-900 px-3 py-1 text-sm"
        />
        <select value={group} onChange={(e) => setGroup(e.target.value)} className="rounded-lg border border-sea-700 bg-sea-900 px-2 py-1 text-sm">
          <option value="all">All groups</option>
          {Object.entries(GROUPS).map(([id, g]) => (
            <option key={id} value={id}>{g.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs">
          Size
          <input type="range" min="120" max="420" value={width} onChange={(e) => setWidth(+e.target.value)} />
        </label>
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} /> Show backs
        </label>
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${width}px, 1fr))` }}>
        {kinds.map((k) => {
          const def = CARDS[k];
          return (
            <button key={k} type="button" onClick={() => setOpen(k)} className="group text-left">
              <img
                src={back ? backUrl() : faceUrl(k)}
                alt={def.name}
                className="w-full rounded-2xl shadow-lg ring-1 ring-black/40 transition group-hover:-translate-y-1"
                style={{ aspectRatio: '512 / 740' }}
              />
              <div className="mt-1 truncate text-xs font-semibold">{def.name}</div>
              <div className="text-[10px] text-sea-300">{k} · {GROUPS[def.group].name} · {PLAY[def.play]}</div>
            </button>
          );
        })}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setOpen(null)}>
          <div className="flex max-h-full flex-wrap items-center justify-center gap-6" onClick={(e) => e.stopPropagation()}>
            <img src={faceUrl(open)} alt={CARDS[open].name} className="max-h-[90vh] rounded-3xl shadow-2xl" style={{ aspectRatio: '512 / 740' }} />
            <div className="max-w-xs text-sm">
              <div className="font-display text-xl font-bold">{CARDS[open].name}</div>
              <div className="mt-1 text-xs text-sea-300">{open} · {GROUPS[CARDS[open].group].name} · {PLAY[CARDS[open].play]}</div>
              <p className="mt-3">{CARDS[open].text}</p>
              <p className="mt-2 italic text-sea-300">{CARDS[open].flavor}</p>
              <button className="mt-4 rounded-lg bg-sea-800 px-3 py-1" onClick={() => setOpen(null)}>Close (esc)</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
