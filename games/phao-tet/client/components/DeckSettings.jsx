import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { CARDS, GROUPS, KINDS, LOCKED, MAX_COUNT, PRESETS, totalCards } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import { CardIcon } from './Card.jsx';

/** Host picks the deck in the waiting room; everyone else sees it. Counts follow the number of players. */
export default function DeckSettings() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  if (!view) return null;
  const host = view.hostId === myId;
  const { preset, selected, overrides, counts } = view.config;
  const players = view.players.length;

  const toggle = (k) => {
    const next = selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k];
    actions.configure({ selected: next, overrides });
  };
  const setCount = (k, n) => actions.configure({ selected, overrides: { ...overrides, [k]: Math.max(0, Math.min(MAX_COUNT, n)) } });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h3 className="font-display text-lg font-bold">Bộ bài</h3>
        <span className="text-sm text-sea-300">
          {totalCards(counts)} lá · {counts.bomb} Exploding Kitten{counts.imploding ? ` + ${counts.imploding} Imploding Kitten` : ''} · {counts.defuse} Defuse · cho{' '}
          {players} người
        </span>
        {host ? (
          Object.keys(overrides).length > 0 && (
            <button
              onClick={() => actions.configure({ selected, overrides: {} })}
              className="ml-auto flex items-center gap-1 rounded-full border border-sea-600 px-3 py-1 text-xs font-semibold hover:bg-sea-800"
            >
              <RotateCcw size={12} /> Đếm lại tự động
            </button>
          )
        ) : (
          <span className="ml-auto text-xs text-sea-300">Chỉ chủ phòng được chỉnh</span>
        )}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {Object.entries(PRESETS).map(([id, p]) => (
          <button
            key={id}
            disabled={!host}
            onClick={() => actions.configure({ preset: id })}
            title={p.note}
            className={`rounded-lg border px-3 py-1.5 text-left text-sm transition disabled:cursor-default ${
              preset === id ? 'border-brass bg-brass/15 font-bold' : 'border-sea-700 enabled:hover:border-sea-600'
            }`}
          >
            {p.name}
          </button>
        ))}
        {preset === 'custom' && <span className="rounded-lg border border-brass bg-brass/15 px-3 py-1.5 text-sm font-bold">Tùy chỉnh</span>}
      </div>

      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(GROUPS).map(([group, info]) => (
          <div key={group}>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: info.color }}>
              {info.name}
            </div>
            {KINDS.filter((k) => CARDS[k].group === group).map((k) => {
              const on = selected.includes(k);
              const locked = LOCKED.includes(k);
              const n = counts[k] ?? 0;
              return (
                <div key={k} className={`flex items-center gap-2 py-0.5 text-sm ${on ? '' : 'opacity-45'}`} title={CARDS[k].text}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!host || locked}
                    onChange={() => toggle(k)}
                    className="h-4 w-4 accent-[#f5c842]"
                    aria-label={CARDS[k].name}
                  />
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-sm leading-none" style={{ background: info.color }}>
                    <CardIcon kind={k} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {CARDS[k].title}
                    <span className="ml-1 text-xs text-sea-300">({CARDS[k].name})</span>
                  </span>
                  {on && host && !locked ? (
                    <span className="flex items-center gap-1">
                      <button onClick={() => setCount(k, n - 1)} className="rounded bg-sea-800 p-0.5 hover:bg-sea-700" aria-label={`Bớt ${CARDS[k].name}`}>
                        <Minus size={12} />
                      </button>
                      <span className={`w-5 text-center tabular-nums ${k in overrides ? 'font-bold text-brass' : ''}`}>{n}</span>
                      <button onClick={() => setCount(k, n + 1)} className="rounded bg-sea-800 p-0.5 hover:bg-sea-700" aria-label={`Thêm ${CARDS[k].name}`}>
                        <Plus size={12} />
                      </button>
                    </span>
                  ) : (
                    <span className="w-14 text-right tabular-nums text-sea-300">{on ? n : '—'}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-sea-300/80">
        Số lá được tính tự động theo số người chơi. Exploding Kitten luôn ít hơn số người một quả; mỗi người được chia sẵn một Defuse.
      </p>
    </div>
  );
}
