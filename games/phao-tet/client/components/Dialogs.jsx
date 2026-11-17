import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Eye, Flame, Play, Sparkles, Trophy } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { Modal, button } from '@boardgames/ui';
import { CARDS, IMITABLE, KINDS, isFood } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import Card from './Card.jsx';

const PROMPT_SECONDS = 20;
const nameOf = (view, id) => view.players.find((p) => p.id === id)?.name ?? '?';

function PlayerPicker({ players, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {players.map((p) => (
        <button
          key={p.id}
          onClick={() => onChange(p.id)}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${
            value === p.id ? 'border-brass bg-brass/15' : 'border-sea-700 hover:border-sea-600'
          }`}
        >
          <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
          {p.name}
          <span className="text-xs font-normal text-sea-300">{p.handCount} lá</span>
        </button>
      ))}
    </div>
  );
}

const Section = ({ title, children }) => (
  <div className="mb-4">
    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-sea-300">{title}</div>
    {children}
  </div>
);

/** Choices a card needs before it is played: what Godcat imitates, a target, a named card, cards for the safe. */
export function PlayDialog() {
  const dialog = usePhao((s) => s.dialog);
  const view = usePhao((s) => s.view);
  const close = usePhao((s) => s.closeDialog);
  const myId = useSession((s) => s.myId);
  const [as, setAs] = useState(null);
  const [target, setTarget] = useState(null);
  const [named, setNamed] = useState('defuse');
  const [stash, setStash] = useState([]);
  if (!dialog) return null;

  // Godcat takes on the needs of whatever it imitates.
  const needs = new Set(dialog.needs);
  if (as) {
    if (CARDS[as].target === 'other') needs.add('target');
    if (CARDS[as].target === 'dead') needs.add('dead');
  }
  const others = view.players.filter((p) => p.alive && p.id !== myId);
  const dead = view.players.filter((p) => !p.alive);
  const ready = (!needs.has('as') || as) && (!(needs.has('target') || needs.has('dead')) || target);
  const played = dialog.cardIds.map((id) => view.hand.find((c) => c.id === id)).filter(Boolean);

  const submit = () => {
    actions.play({ cardIds: dialog.cardIds, target, named, as, cards: stash });
    close();
  };

  return (
    <Modal title="Đánh bài" icon={Play} wide>
      <div className="mb-4 flex gap-2">
        {played.map((c) => (
          <Card key={c.id} card={c} size="sm" />
        ))}
      </div>
      {needs.has('as') && (
        <Section title="Godcat sẽ làm lá nào?">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {IMITABLE.map((k) => (
              <button
                key={k}
                onClick={() => {
                  setAs(k);
                  setTarget(null);
                }}
                title={CARDS[k].text}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${as === k ? 'border-brass bg-brass/15' : 'border-sea-700 hover:border-sea-600'}`}
              >
                {CARDS[k].name}
              </button>
            ))}
          </div>
        </Section>
      )}
      {needs.has('target') && (
        <Section title="Chọn người chơi">
          <PlayerPicker players={others} value={target} onChange={setTarget} />
        </Section>
      )}
      {needs.has('dead') && (
        <Section title="Chọn người đã chết">
          <PlayerPicker players={dead} value={target} onChange={setTarget} />
        </Section>
      )}
      {needs.has('named') && (
        <Section title="Gọi tên lá bạn muốn lấy">
          <select
            value={named}
            onChange={(e) => setNamed(e.target.value)}
            className="w-full rounded-lg border border-sea-700 bg-sea-950 px-3 py-2"
          >
            {KINDS.filter((k) => !isFood(k) && k !== 'devil').map((k) => (
              <option key={k} value={k}>
                {CARDS[k].name}
              </option>
            ))}
          </select>
        </Section>
      )}
      {needs.has('stash') && (
        <Section title={`Cất tối đa 3 lá vào Tower of Power (đã chọn ${stash.length})`}>
          <div className="flex flex-wrap gap-2">
            {view.hand
              .filter((c) => !dialog.cardIds.includes(c.id))
              .map((c) => (
                <Card
                  key={c.id}
                  card={c}
                  size="sm"
                  selected={stash.includes(c.id)}
                  onClick={() =>
                    setStash((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : s.length < 3 ? [...s, c.id] : s))
                  }
                />
              ))}
          </div>
        </Section>
      )}
      <div className="flex gap-3">
        <button className={button.ghost} onClick={close}>
          Hủy
        </button>
        <button className={button.primary} disabled={!ready} onClick={submit}>
          Đánh
        </button>
      </div>
    </Modal>
  );
}

function ExplodePrompt({ prompt, view }) {
  const [revive, setRevive] = useState(prompt.data.dead[0] ?? null);
  const dead = view.players.filter((p) => prompt.data.dead.includes(p.id));
  return (
    <>
      <p className="mb-4 text-sm text-sea-300">Bạn có lá cứu mạng. Dùng lá nào?</p>
      {prompt.data.options.includes('zombie') && dead.length > 0 && (
        <Section title="Nếu dùng Zombie Kitten — hồi sinh ai?">
          <PlayerPicker players={dead} value={revive} onChange={setRevive} />
        </Section>
      )}
      <div className="flex gap-3">
        {prompt.data.options.map((use) => (
          <button key={use} className={button.primary} onClick={() => actions.answer(prompt.id, { use, revive })}>
            Dùng {CARDS[use].name}
          </button>
        ))}
      </div>
    </>
  );
}

function InsertPrompt({ prompt }) {
  const size = prompt.data.deckSize;
  const [position, setPosition] = useState(Math.floor(size / 2));
  return (
    <>
      {prompt.secret?.card && (
        <div className="mb-4 flex justify-center">
          <Card card={prompt.secret.card} size="md" />
        </div>
      )}
      <div className="mb-1 text-center font-semibold">
        Vị trí {position + 1} từ trên xuống <span className="text-sea-300">(trong {size + 1} chỗ)</span>
      </div>
      <input
        type="range"
        min={0}
        max={size}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        className="mb-3 w-full accent-[#f5c842]"
        aria-label="Vị trí trong chồng bài"
      />
      <div className="mb-4 flex justify-center gap-2 text-sm">
        {[
          ['Trên cùng', 0],
          ['Thứ hai', Math.min(1, size)],
          ['Dưới cùng', size],
        ].map(([label, pos]) => (
          <button key={label} onClick={() => setPosition(pos)} className="rounded-full border border-sea-600 px-3 py-1 hover:bg-sea-800">
            {label}
          </button>
        ))}
      </div>
      <div className="flex gap-3">
        <button className={button.ghost} onClick={() => actions.answer(prompt.id, { position: 'random' })}>
          Ngẫu nhiên
        </button>
        <button className={button.primary} onClick={() => actions.answer(prompt.id, { position })}>
          Nhét vào đây
        </button>
      </div>
    </>
  );
}

function GivePrompt({ prompt, view }) {
  const [cardId, setCardId] = useState(null);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {view.hand.map((c) => (
          <Card key={c.id} card={c} size="sm" selected={cardId === c.id} onClick={() => setCardId(c.id)} />
        ))}
      </div>
      <button className={`${button.primary} w-full`} disabled={!cardId} onClick={() => actions.answer(prompt.id, { cardId })}>
        Chọn lá này
      </button>
    </>
  );
}

function ArrangePrompt({ prompt }) {
  const cards = prompt.secret?.cards ?? [];
  const [order, setOrder] = useState(cards.map((_, i) => i));
  const move = (at, by) =>
    setOrder((o) => {
      const next = [...o];
      [next[at], next[at + by]] = [next[at + by], next[at]];
      return next;
    });
  return (
    <>
      <p className="mb-3 text-sm text-sea-300">Lá bên trái sẽ nằm trên cùng.</p>
      <div className="mb-4 flex flex-wrap justify-center gap-3">
        {order.map((i, at) => (
          <div key={cards[i].id} className="flex flex-col items-center gap-1">
            <span className="text-xs font-bold text-brass">{at + 1}</span>
            <Card card={cards[i]} size="sm" />
            <div className="flex gap-1">
              <button disabled={at === 0} onClick={() => move(at, -1)} className="rounded bg-sea-800 p-1 disabled:opacity-30" aria-label="Lên trên">
                <ArrowLeft size={14} />
              </button>
              <button disabled={at === order.length - 1} onClick={() => move(at, 1)} className="rounded bg-sea-800 p-1 disabled:opacity-30" aria-label="Xuống dưới">
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <button className={`${button.primary} w-full`} onClick={() => actions.answer(prompt.id, { order })}>
        Xếp như vậy
      </button>
    </>
  );
}

function KeepPrompt({ prompt }) {
  return (
    <>
      {prompt.secret?.card && (
        <div className="mb-4 flex justify-center">
          <Card card={prompt.secret.card} size="md" />
        </div>
      )}
      <div className="flex gap-3">
        <button className={button.ghost} onClick={() => actions.answer(prompt.id, { keep: false })}>
          {prompt.data.otherLabel}
        </button>
        <button className={button.primary} onClick={() => actions.answer(prompt.id, { keep: true })}>
          {prompt.data.keepLabel}
        </button>
      </div>
    </>
  );
}

const PROMPTS = { explode: ExplodePrompt, insert: InsertPrompt, give: GivePrompt, arrange: ArrangePrompt, keep: KeepPrompt };

/** Whatever the game is waiting for this player to decide. */
export function PromptDialog() {
  const view = usePhao((s) => s.view);
  const prompt = view?.prompts.find((q) => q.mine);
  if (!prompt || view.phase !== 'playing') return null;
  const Body = PROMPTS[prompt.type];
  return (
    <Modal
      key={prompt.id}
      title={prompt.data.title ?? 'Chọn'}
      icon={prompt.type === 'explode' ? Flame : Sparkles}
      deadline={prompt.deadline}
      totalSeconds={PROMPT_SECONDS}
      wide={prompt.type === 'give'}
    >
      {Body && <Body prompt={prompt} view={view} />}
    </Modal>
  );
}

/** Cards someone let us see (See the Future, Share the Future 3x, Reveal the Future 3x). */
export function PeekDialog() {
  const peek = usePhao((s) => s.peeks[0]);
  const close = usePhao((s) => s.closePeek);
  const promptOpen = usePhao((s) => s.view?.prompts.some((q) => q.mine));
  if (!peek || promptOpen) return null;
  return (
    <Modal key={peek.key} title={peek.title} icon={Eye}>
      {peek.cards.length === 0 && <p className="mb-4 text-sea-300">Chồng bài đã hết.</p>}
      <div className="mb-4 flex flex-wrap justify-center gap-3">
        {peek.cards.map((c, i) => (
          <div key={c.id} className="flex flex-col items-center gap-1">
            <span className="text-xs font-bold text-brass">{i === 0 ? '1 · trên cùng' : i + 1}</span>
            <Card card={c} size="sm" />
          </div>
        ))}
      </div>
      <button className={`${button.primary} w-full`} onClick={close}>
        Đã xem
      </button>
    </Modal>
  );
}

/** Every card in this game's deck, with its rule. */
export function RulesDialog({ onClose }) {
  const view = usePhao((s) => s.view);
  const counts = view.config.counts;
  return (
    <Modal title="Các lá bài trong ván này" icon={BookOpen} wide>
      <p className="mb-4 text-sm text-sea-300">
        Mỗi lượt: đánh bao nhiêu lá tùy ý, rồi rút một lá để kết thúc lượt. Rút phải Exploding Kitten mà không có Defuse là bị loại. Người cuối cùng
        còn sống thắng. Khi ai đó đánh bài, mọi người có vài giây để chặn bằng lá Nope.
      </p>
      <div className="mb-4 grid max-h-[55vh] gap-2 overflow-y-auto sm:grid-cols-2">
        {Object.entries(counts)
          .filter(([, n]) => n > 0)
          .map(([k, n]) => (
            <div key={k} className="flex gap-2 rounded-lg bg-sea-950/60 p-2">
              <Card card={{ id: k, kind: k }} size="xs" />
              <div className="min-w-0 text-sm">
                <div className="font-bold">
                  {CARDS[k].name} <span className="font-normal text-sea-300">×{n}</span>
                </div>
                <div className="text-xs leading-snug text-sea-300">{CARDS[k].text}</div>
              </div>
            </div>
          ))}
      </div>
      <button className={`${button.primary} w-full`} onClick={onClose}>
        Đóng
      </button>
    </Modal>
  );
}

export function WinScreen() {
  const view = usePhao((s) => s.view);
  const myId = useSession((s) => s.myId);
  if (view?.phase !== 'ended') return null;
  const winner = view.players.find((p) => p.id === view.winnerId);
  const reason = view.winReason === 'timeout' ? 'Hết giờ — người giữ nhiều bài nhất thắng' : 'Người cuối cùng còn trụ lại';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="pop-in w-full max-w-md rounded-2xl border-2 border-brass bg-sea-900 p-7 text-center shadow-2xl">
        <Trophy size={56} className="mx-auto text-brass" />
        <h2 className="mt-3 font-display text-3xl font-bold" style={{ color: winner?.color }}>
          {winner?.id === myId ? 'Bạn thắng!' : `${winner?.name ?? 'Ai đó'} thắng!`}
        </h2>
        <p className="mt-1 text-brass">{reason}</p>
        <div className="mt-5 space-y-1.5 text-left">
          {[...view.players]
            .sort((a, b) => (a.id === view.winnerId ? -1 : b.id === view.winnerId ? 1 : b.alive - a.alive))
            .map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-lg bg-sea-950/70 px-3 py-2 text-sm">
                <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
                <span className="flex-1 font-semibold">{p.name}</span>
                <span className="text-sea-300">{p.alive ? 'Sống sót' : 'Đã nổ'}</span>
              </div>
            ))}
        </div>
        <button className={`${button.primary} mt-6 w-full`} onClick={actions.leave}>
          Về sảnh chờ
        </button>
      </div>
    </div>
  );
}

/** Explosion flash and the big Nope stamp. */
export function Effects() {
  const boom = usePhao((s) => s.boom);
  const nope = usePhao((s) => s.nope);
  const view = usePhao((s) => s.view);
  return (
    <>
      {boom && (
        <div key={`b${boom.key}`} className="pt-boom pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <span className="font-display text-6xl font-black text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]">
            BÙM! {view && nameOf(view, boom.playerId)}
          </span>
        </div>
      )}
      {nope && (
        <div
          key={`n${nope.key}`}
          className="pt-stamp pointer-events-none fixed left-1/2 top-1/2 z-30 rounded-2xl border-8 border-rose-500 px-8 py-3 font-display text-7xl font-black text-rose-500"
        >
          KHÔNG!
        </div>
      )}
    </>
  );
}
