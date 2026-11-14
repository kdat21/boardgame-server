import { ArrowLeftRight, Bot, EyeOff, Flame, Hand, Hourglass, Skull, Timer, Vault, WifiOff } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { useCountdown } from '@boardgames/ui';
import { CARDS } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import Card, { CardBack } from './Card.jsx';
import { useInFlight } from './Flights2D.jsx';
import { dropTarget } from './Hand.jsx';

const nameOf = (view, id) => view.players.find((p) => p.id === id)?.name ?? '?';

function Seat({ p, view, myId }) {
  const current = view.currentId === p.id && view.phase === 'playing';
  const thief = p.takenBy && nameOf(view, p.takenBy);
  return (
    <div
      data-anchor={p.id === myId ? undefined : `seat:${p.id}`}
      className={`w-44 rounded-xl border bg-sea-900/90 p-2.5 transition ${p.alive ? '' : 'opacity-50 grayscale'}`}
      style={{
        borderColor: current ? p.color : '#5c1f28',
        boxShadow: current ? `0 0 0 2px ${p.color}, 0 0 20px -4px ${p.color}` : undefined,
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/80 font-bold text-white"
          style={{ background: p.color }}
        >
          {p.name[0]?.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate font-display text-sm font-bold">{p.name}</span>
            {p.id === myId && <span className="rounded bg-white/15 px-1 text-[9px] font-bold">BẠN</span>}
            {p.isBot && <Bot size={12} className="shrink-0 text-sea-300" />}
            {!p.connected && <WifiOff size={12} className="shrink-0 text-rose-300" />}
          </div>
          <div className="truncate text-[11px] text-sea-300">
            {!p.alive ? 'Đã nổ' : current ? `Đang đi${view.turnsLeft > 1 ? ` · còn ${view.turnsLeft} lượt` : ''}` : 'Đang chờ'}
          </div>
        </div>
        {!p.alive && <Skull size={16} className="text-rose-300" />}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <div className="flex">
          {Array.from({ length: Math.min(p.handCount, 5) }, (_, i) => (
            <div key={i} className={i ? '-ml-6' : ''}>
              <CardBack size="xs" />
            </div>
          ))}
        </div>
        <span className="text-sm font-bold tabular-nums">{p.handCount}</span>
        <span className="text-[11px] text-sea-300">lá</span>
      </div>

      {(p.table.length > 0 || p.safeCount > 0 || p.marked.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {p.table.map((c) => (
            <Card key={c.id} card={c} size="xs" />
          ))}
          {p.safeCount > 0 && (
            <span className="flex items-center gap-0.5 rounded bg-sea-950/70 px-1.5 py-0.5 text-[10px]" title="Số lá trong Két Sắt">
              <Vault size={11} /> {p.safeCount}
            </span>
          )}
          {p.marked.map((c) => (
            <div key={c.id} title="Lá bị Đánh Dấu — ai cũng thấy">
              <Card card={c} size="xs" className="ring-2 ring-rose-400" />
            </div>
          ))}
        </div>
      )}

      {(p.blind || thief) && (
        <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] font-semibold">
          {p.blind && (
            <span className="flex items-center gap-0.5 rounded-full bg-stone-700 px-1.5 py-0.5">
              <EyeOff size={10} /> Bịt mắt
            </span>
          )}
          {thief && (
            <span className="flex items-center gap-0.5 rounded-full bg-violet-900 px-1.5 py-0.5">
              <Hand size={10} /> {thief} chờ hớt
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function Seats() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {view.players.map((p) => (
        <Seat key={p.id} p={p} view={view} myId={myId} />
      ))}
    </div>
  );
}

/** Whose turn it is, and what is being waited on. */
export function TurnBanner() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  const current = view.players.find((p) => p.id === view.currentId);
  const mine = view.currentId === myId;
  const seconds = useCountdown(view.turnDeadline, mine && view.stage === 'turn' && Boolean(view.turnDeadline));
  if (!current || view.phase !== 'playing') return null;

  const waitingOn = view.prompts.flatMap((q) => q.waiting).filter((id) => id !== myId);
  let hint;
  if (view.stage === 'prompt' && waitingOn.length) hint = `Đang chờ ${waitingOn.map((id) => nameOf(view, id)).join(', ')} chọn…`;
  else if (view.stage === 'window') hint = 'Ai có lá Không! có thể chặn ngay bây giờ.';
  else if (mine) hint = 'Đánh bài (tùy ý), rồi rút một lá để kết thúc lượt.';
  else hint = `${current.name} đang suy nghĩ…`;

  return (
    <div
      className="flex items-center gap-3 rounded-xl px-4 py-2"
      style={{ background: `color-mix(in srgb, ${current.color} 28%, #2a0b10)`, borderLeft: `6px solid ${current.color}` }}
    >
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg font-bold leading-tight">
          {mine ? 'Lượt của bạn' : `Lượt của ${current.name}`}
          {view.turnsLeft > 1 && <span className="ml-2 text-sm text-brass">phải đi {view.turnsLeft} lượt</span>}
        </div>
        <div className="truncate text-sm text-white/85">{hint}</div>
      </div>
      {mine && view.turnDeadline && view.stage === 'turn' && (
        <span className={`flex items-center gap-1 font-bold tabular-nums ${seconds <= 10 ? 'text-rose-300' : 'text-brass'}`}>
          <Timer size={16} /> {seconds} giây
        </span>
      )}
    </div>
  );
}

/** A card waiting to take effect, with its countdown and the Không! button. */
export function PendingBar() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  const pending = view.pending;
  if (!pending) return null;

  const me = view.players.find((p) => p.id === myId);
  const canAct = me?.alive && !me.blind;
  const nope = canAct && !pending.watch && view.hand.find((c) => c.kind === 'nope');
  const eye = canAct && pending.watch && pending.by !== myId && view.hand.find((c) => c.kind === 'clairvoyance');
  const blocked = pending.nopes % 2 === 1;
  const remaining = Math.max(0, pending.deadline - Date.now());

  return (
    <div className="pop-in overflow-hidden rounded-xl border border-sea-600 bg-sea-900/95 shadow-xl">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div className="flex shrink-0 -space-x-6">
          {pending.cards.map((c) => (
            <Card key={c.id} card={c} size="sm" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {nameOf(view, pending.by)} {pending.watch ? '' : 'đánh '}
            <span className="text-brass">{pending.label}</span>
            {pending.target && <> → {nameOf(view, pending.target)}</>}
          </div>
          <div className={`text-sm font-bold ${blocked ? 'text-rose-300' : 'text-emerald-300'}`}>
            {pending.watch
              ? 'Ai có Thiên Lý Nhãn có thể theo dõi chỗ nhét pháo.'
              : blocked
                ? `ĐANG BỊ CHẶN (${pending.nopes} lần Không!) — chặn lại để cứu?`
                : pending.nopes
                  ? `Được gỡ chặn (${pending.nopes} lần Không!)`
                  : 'Sắp có hiệu lực…'}
          </div>
        </div>
        {nope && (
          <button
            onClick={actions.nope}
            className="shrink-0 rounded-xl bg-rose-600 px-5 py-3 font-display text-xl font-black tracking-wide text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
          >
            Không!
          </button>
        )}
        {eye && (
          <button
            onClick={() => actions.play({ cardIds: [eye.id] })}
            className="shrink-0 rounded-xl bg-slate-600 px-4 py-3 font-bold text-white shadow-lg hover:bg-slate-500"
          >
            Thiên Lý Nhãn
          </button>
        )}
      </div>
      <div className="h-1.5 bg-sea-950">
        <div
          key={pending.deadline}
          className={`pt-shrink h-full origin-left ${blocked ? 'bg-rose-400' : 'bg-brass'}`}
          style={{ animationDuration: `${remaining}ms` }}
        />
      </div>
    </div>
  );
}

/** Draw pile, discard pile and the altar. */
export function Piles() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  const canDraw = view.phase === 'playing' && view.currentId === myId && view.stage === 'turn';
  const landing = useInFlight('discard');
  const dragging = usePhao((s) => s.dragging);
  // Cards still flying to the pile show once they land.
  const top = view.discard.filter((c) => !landing.split(',').includes(c.id)).at(-1);

  return (
    <div className="flex flex-wrap items-center justify-center gap-8">
      <div className="flex flex-col items-center gap-1.5" data-anchor="deck">
        <button
          onClick={actions.draw}
          disabled={!canDraw}
          title={canDraw ? 'Rút một lá và kết thúc lượt' : 'Chồng bài rút'}
          className={`relative rounded-xl ${canDraw ? 'pt-deck-ready' : ''}`}
        >
          <div className="absolute left-1.5 top-1.5">
            <CardBack size="lg" />
          </div>
          <div className="absolute left-0.5 top-0.5">
            <CardBack size="lg" />
          </div>
          <CardBack size="lg" className="relative" />
          <span className="absolute inset-x-0 bottom-2 text-center text-2xl font-black text-brass drop-shadow">{view.deckCount}</span>
        </button>
        <div className="text-sm font-semibold text-sea-300">{canDraw ? 'Bấm để rút' : 'Chồng bài'}</div>
        {view.deckFaceUp.map((f) => (
          <div key={f.index} className="rounded-full bg-rose-950 px-2 py-0.5 text-xs font-semibold text-rose-200">
            {CARDS[f.kind].name} ngửa ở vị trí {f.index + 1}
          </div>
        ))}
      </div>

      <div
        className={`flex flex-col items-center gap-1.5 rounded-2xl p-1 transition ${dragging ? 'outline-dashed outline-2 outline-offset-4 outline-brass' : ''}`}
        data-anchor="discard"
        {...dropTarget()}
      >
        {top ? (
          <div key={top.id} className="pt-flip">
            <Card card={top} size="lg" />
          </div>
        ) : (
          <div className="flex h-48 w-32 items-center justify-center rounded-xl border-2 border-dashed border-sea-600 text-sm text-sea-300">
            Trống
          </div>
        )}
        <div className="text-sm font-semibold text-sea-300">{dragging ? 'Thả vào đây để đánh' : `Bài bỏ (${view.discardCount})`}</div>
      </div>

      {view.altar.length > 0 && (
        <div className="flex flex-col items-center gap-1.5" data-anchor="altar">
          <div className="flex gap-2 rounded-xl border border-brass-dark/60 bg-[#3b2f1a]/60 p-2">
            {view.altar.map((c) => (
              <Card key={c.id} card={c} size="sm" />
            ))}
          </div>
          <div className="text-sm font-semibold text-sea-300">Bàn thờ</div>
        </div>
      )}

      <div className="flex flex-col gap-2 text-sm text-sea-300">
        <span className="flex items-center gap-1.5">
          <ArrowLeftRight size={15} /> Chiều chơi: {view.direction === 1 ? 'thuận' : 'ngược'}
        </span>
        <span className="flex items-center gap-1.5">
          <Flame size={15} className="text-rose-400" /> Pháo đã nổ: {view.outCount}
        </span>
        <span className="flex items-center gap-1.5">
          <Hourglass size={15} /> Còn sống: {view.players.filter((p) => p.alive).length}/{view.players.length}
        </span>
      </div>
    </div>
  );
}
