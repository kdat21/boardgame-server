import { useEffect, useRef, useState } from 'react';
import { Layers, Play } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { button } from '@boardgames/ui';
import { CARDS, IMITABLE, isFood } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import Card from './Card.jsx';
import { useInFlight } from './Flights2D.jsx';

const DRAG_TYPE = 'application/x-phao-cards';

/** Play these cards from the hand: straight away, or after asking for a target / options. */
export function requestPlay(cardIds) {
  const { view, openDialog } = usePhao.getState();
  const { myId } = useSession.getState();
  if (!view) return false;
  const cards = cardIds.map((id) => view.hand.find((c) => c.id === id)).filter(Boolean);
  const plan = analyze(cards, view, myId);
  if (!plan.ok) {
    usePhao.getState().pushLog(plan.reason, 'bad');
    return false;
  }
  if (plan.needs.length) openDialog({ cardIds: cards.map((c) => c.id), needs: plan.needs, kind: plan.kind });
  else actions.play({ cardIds: cards.map((c) => c.id) });
  return true;
}

/** Props that make an element accept cards dragged from the hand. */
export function dropTarget() {
  return {
    onDragOver: (e) => {
      if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault();
    },
    onDrop: (e) => {
      const ids = e.dataTransfer.getData(DRAG_TYPE);
      if (!ids) return;
      e.preventDefault();
      usePhao.getState().setDragging(false);
      requestPlay(ids.split(','));
    },
  };
}

/**
 * What the selected cards would do, or why they can't be played.
 * `needs` lists the choices still to make before sending: as, target, dead, named, stash.
 */
export function analyze(cards, view, myId) {
  const me = view.players.find((p) => p.id === myId);
  if (!cards.length) return { ok: false, reason: 'Chọn lá để đánh' };
  if (!me?.alive) return { ok: false, reason: 'Bạn đã bị loại' };
  const idle = view.phase === 'playing' && view.stage === 'turn';
  const myTurn = idle && view.currentId === myId;

  if (me.blind) {
    if (cards.length !== 1) return { ok: false, reason: 'Đang bịt mắt: đánh từng lá một' };
    return myTurn ? { ok: true, label: 'Đánh mù lá này', needs: [] } : { ok: false, reason: 'Chờ tới lượt bạn' };
  }

  if (cards.length > 1) {
    if (cards.length > 3 || !cards.every((c) => isFood(c.kind))) return { ok: false, reason: 'Chỉ Cat Card mới đánh đôi / bộ ba' };
    const plain = new Set(cards.filter((c) => !CARDS[c.kind].wild).map((c) => c.kind));
    if (plain.size > 1) return { ok: false, reason: 'Các lá phải cùng một món' };
    if (!myTurn) return { ok: false, reason: 'Chỉ đánh đôi / bộ ba trong lượt của bạn' };
    return cards.length === 2
      ? { ok: true, label: 'Đánh đôi — lấy ngẫu nhiên', kind: 'pair', needs: ['target'] }
      : { ok: true, label: 'Đánh bộ ba — gọi tên lá', kind: 'trio', needs: ['target', 'named'] };
  }

  const card = cards[0];
  let kind = card.kind;
  const needs = [];
  if (kind === 'godcat') needs.push('as');
  if (kind === 'clone') {
    const below = view.discard.at(-1)?.kind;
    if (!IMITABLE.includes(below)) return { ok: false, reason: 'Clone cần một lá hành động trên cùng bài bỏ' };
    kind = below;
  }
  const def = CARDS[kind];
  if (kind !== 'godcat') {
    if (def.play === 'never') return { ok: false, reason: isFood(kind) ? 'Cat Card cần đánh đôi hoặc bộ ba' : 'Lá này không đánh trực tiếp' };
    if (def.play === 'react') return { ok: false, reason: 'Dùng nút Nope khi có người đánh bài' };
    if (def.play === 'watch') return { ok: false, reason: 'Chỉ dùng khi có người Zombie Kitten' };
    if (def.play === 'turn' && !myTurn) return { ok: false, reason: 'Chờ tới lượt bạn' };
    if (def.play === 'now' && !idle) return { ok: false, reason: 'Chờ lá đang đánh có hiệu lực' };
    if (kind === 'armageddon' && !view.altar.some((c) => c.kind === 'godcat')) return { ok: false, reason: 'Godcat chưa ở trên bàn thờ' };
    if (def.target === 'other') needs.push('target');
    if (def.target === 'dead') {
      if (!view.players.some((p) => !p.alive)) return { ok: false, reason: 'Chưa có ai chết' };
      needs.push('dead');
    }
    if (kind === 'tower') needs.push('stash');
  } else if (!myTurn) {
    return { ok: false, reason: 'Chờ tới lượt bạn' };
  }
  return { ok: true, label: `Đánh ${CARDS[card.kind].name}`, kind, needs };
}

const HAND_CARD_PX = 150; // width of the "hand" card size

export default function Hand({ floating = false }) {
  const view = usePhao((s) => s.view);
  const selected = usePhao((s) => s.selected);
  const toggle = usePhao((s) => s.toggle);
  const setDragging = usePhao((s) => s.setDragging);
  const myId = useSession((s) => s.myId);
  const arriving = useInFlight('hand');
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(900);

  useEffect(() => {
    if (!floating || !wrapRef.current) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [floating]);

  const me = view.players.find((p) => p.id === myId);
  // Cards still flying in from the deck appear when they land.
  const hand = view.hand.filter((c) => !arriving.split(',').includes(c.id));
  const cards = selected.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  const plan = analyze(cards, view, myId);
  const myTurn = view.phase === 'playing' && view.stage === 'turn' && view.currentId === myId;
  const overlap = hand.length > 20 ? '-ml-14' : hand.length > 15 ? '-ml-10' : hand.length > 11 ? '-ml-6' : 'ml-1.5';

  const playSelected = () => requestPlay(cards.map((c) => c.id));

  // Dragging a selected card carries the whole selection (a pair, a trio); otherwise just that card.
  const dragStart = (e, card) => {
    const ids = selected.includes(card.id) ? selected : [card.id];
    e.dataTransfer.setData(DRAG_TYPE, ids.join(','));
    e.dataTransfer.effectAllowed = 'move';
    setDragging(true);
  };

  const status = (
    <>
      {me?.blind && <span className="rounded-full bg-stone-700 px-2 py-0.5 text-xs font-semibold">Đang bịt mắt — bài úp cho tới khi rút</span>}
      {!me?.alive && <span className="rounded-full bg-rose-950 px-2 py-0.5 text-xs font-semibold text-rose-200">Bạn đã nổ — xem tiếp nhé</span>}
    </>
  );
  const buttons = (
    <>
      <button className={`${button.primary} flex items-center gap-2`} disabled={!plan.ok} onClick={playSelected} title={plan.reason}>
        <Play size={16} /> {plan.ok ? plan.label : plan.reason}
      </button>
      <button className={`${button.ghost} flex-none`} disabled={!myTurn} onClick={actions.draw}>
        Rút bài
      </button>
    </>
  );

  if (floating) {
    // Held in front of the screen like a hand of cards: fanned, tilted back, the
    // lower part below the edge; hover a card to lift it out.
    const n = hand.length;
    const avail = Math.max(320, width - 96);
    const step = n > 1 ? Math.min(HAND_CARD_PX * 0.8, (avail - HAND_CARD_PX) / (n - 1)) : 0;
    const total = step * (n - 1) + HAND_CARD_PX;
    const spread = Math.min(4.2, 56 / Math.max(n, 1));
    return (
      <div ref={wrapRef} className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center" data-anchor="hand">
        <div className="pointer-events-auto mb-1 flex flex-wrap items-center justify-center gap-2 rounded-full border border-sea-700/70 bg-sea-950/85 px-3 py-1.5 shadow-xl backdrop-blur">
          <div className="flex items-center gap-1.5 font-display text-sm font-bold">
            <Layers size={15} className="text-brass" /> Bài của bạn
            <span className="text-xs font-normal text-sea-300">({hand.length} lá)</span>
          </div>
          {status}
          {buttons}
        </div>
        <div className="relative w-full" style={{ height: '11.5rem', perspective: '1100px', perspectiveOrigin: '50% 100%' }}>
          {n === 0 && <div className="absolute inset-x-0 top-4 text-center text-sm text-sea-300">Bạn không còn lá nào.</div>}
          <div
            className="absolute left-1/2 top-0"
            style={{ width: total, marginLeft: -total / 2, transform: 'rotateX(18deg)', transformOrigin: '50% 100%', transformStyle: 'preserve-3d' }}
          >
            {hand.map((c, i) => {
              const o = i - (n - 1) / 2;
              const on = selected.includes(c.id);
              return (
                <div
                  key={c.id}
                  className={`pt-hand-card pointer-events-auto absolute top-0 cursor-grab active:cursor-grabbing ${on ? 'is-selected' : ''}`}
                  style={{ left: i * step, '--r': `${(o * spread).toFixed(2)}deg`, '--y': `${(o * o * 0.5).toFixed(1)}px`, zIndex: on ? 80 : i }}
                  draggable
                  onDragStart={(e) => dragStart(e, c)}
                  onDragEnd={() => setDragging(false)}
                >
                  <Card card={c} size="hand" onClick={() => toggle(c.id)} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-sea-700 bg-sea-900/90 p-3 shadow-xl" data-anchor="hand">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 font-display text-lg font-bold">
          <Layers size={18} className="text-brass" /> Bài của bạn
          <span className="text-sm font-normal text-sea-300">({hand.length} lá)</span>
        </div>
        {status}
        <div className="ml-auto flex gap-2">{buttons}</div>
      </div>
      <div className="flex min-h-[10rem] items-end overflow-x-auto px-2 pb-1 pt-4">
        {hand.length === 0 && <div className="m-auto text-sm text-sea-300">Bạn không còn lá nào.</div>}
        {hand.length > 0 && (
          <span className="sr-only">Bấm để chọn lá, hoặc kéo lá lên bàn để đánh.</span>
        )}
        {hand.map((c, i) => (
          <div
            key={c.id}
            className={`${i ? overlap : ''} cursor-grab active:cursor-grabbing`}
            style={{ zIndex: selected.includes(c.id) ? 50 : i }}
            draggable
            onDragStart={(e) => dragStart(e, c)}
            onDragEnd={() => setDragging(false)}
          >
            <Card card={c} size="md" selected={selected.includes(c.id)} onClick={() => toggle(c.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}
