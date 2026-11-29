import { useEffect, useState } from 'react';
import { Crown, Keyboard, Trophy } from 'lucide-react';
import { Modal, button } from '@boardgames/ui';
import { useSession } from '@boardgames/client-core';
import { STAGES, STYLES, TICK_RATE } from '@games/vo-dai-engine';
import { useVoDai } from '../store.js';
import { actions, live } from '../net.js';
import { CONTROLS } from '../input.js';

/** 3-2-1 before the fight; the server freezes everyone for those three seconds. */
export function Countdown() {
  const phase = useVoDai((st) => st.s?.phase);
  const [n, setN] = useState(null);
  useEffect(() => {
    if (phase !== 'countdown') return setN(null);
    const start = performance.now();
    setN(3);
    const id = setInterval(() => {
      const left = 3 - Math.floor((performance.now() - start) / 1000);
      setN(left > 0 ? left : null);
    }, 100);
    return () => clearInterval(id);
  }, [phase]);
  if (!n) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
      <div key={n} className="vd-pop font-display text-[9rem] font-black text-white drop-shadow-[0_6px_0_rgba(0,0,0,0.5)]">{n}</div>
    </div>
  );
}

/** "KO!" / "ĐÁNH!" flashes. */
export function Banner() {
  const banner = useVoDai((st) => st.banner);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!banner) return undefined;
    setShown(banner);
    const id = setTimeout(() => setShown(null), 900);
    return () => clearTimeout(id);
  }, [banner]);
  if (!shown) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[22%] z-20 flex justify-center">
      <div key={shown.key} className="vd-pop font-display text-7xl font-black italic text-brass drop-shadow-[0_5px_0_rgba(0,0,0,0.55)]">
        {shown.text}
      </div>
    </div>
  );
}

/** An ultimate: a flash in the user's colour and its name across the screen. */
export function UltCallout() {
  const ult = useVoDai((st) => st.ult);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!ult) return undefined;
    setShown(ult);
    const id = setTimeout(() => setShown(null), 1100);
    return () => clearTimeout(id);
  }, [ult]);
  if (!shown) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-20" key={shown.key}>
      {!shown.small && <div className="vd-ult-flash absolute inset-0" style={{ '--c': shown.color }} />}
      <div className={`absolute inset-x-0 flex justify-center ${shown.small ? 'top-16' : 'top-[30%]'}`}>
        <div className={`vd-ult-name font-display font-black italic ${shown.small ? 'vd-ult-small' : ''}`} style={{ '--c': shown.color }}>
          {shown.super && <span className="vd-ult-super">SIÊU </span>}
          {shown.name}!
        </div>
      </div>
    </div>
  );
}

/** Time left in a timed match, from the newest snapshot. */
export function MatchClock() {
  const mode = useVoDai((st) => st.s?.settings.mode);
  const phase = useVoDai((st) => st.s?.phase);
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (mode !== 'timed') return setLeft(null);
    const id = setInterval(() => {
      const w = live.snaps.at(-1)?.world;
      if (w) setLeft(Math.max(0, Math.ceil((w.limit - w.tick) / TICK_RATE)));
    }, 250);
    return () => clearInterval(id);
  }, [mode, phase]);
  if (left === null) return null;
  return (
    <span className={`rounded-full px-3 py-1 font-bold tabular-nums ${left <= 30 ? 'bg-rose-900/80 text-rose-100' : 'bg-sea-900/80 text-brass'}`}>
      {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

export function ControlsHelp({ onClose }) {
  return (
    <Modal title="Điều khiển" icon={Keyboard}>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase tracking-wide text-sea-300">
          <tr>
            <th className="py-1 text-left">Hành động</th>
            <th className="py-1">Bên trái</th>
            <th className="py-1">Bên phải</th>
          </tr>
        </thead>
        <tbody>
          {CONTROLS.map(([what, a, b]) => (
            <tr key={what} className="border-t border-sea-700">
              <td className="py-2">{what}</td>
              <td className="py-2 text-center">
                <kbd className="vd-kbd">{a}</kbd>
              </td>
              <td className="py-2 text-center">
                <kbd className="vd-kbd">{b}</kbd>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-sea-300/80">
        Đòn đánh kèm hướng (←/→, ↑, ↓) là đòn mạnh; trên không có đòn riêng. Càng nhiều % sát thương thì bị hất càng xa — văng khỏi màn hình là mất mạng.
        Rơi sát mép võ đài sẽ tự bám mép: hướng vào trong để leo lên, đánh để leo lên kèm cú đá, nhảy để bật lên, đỡ để lăn vào, hướng ra ngoài hoặc ↓ để buông. Túm xuyên qua đỡ và thế thủ; bị túm thì bấm liên tục để thoát.
        W + K là tuyệt chiêu của lối đánh (cũng là cách bay về võ đài). Thanh Nộ dưới % đầy dần theo thời gian, khi đánh trúng và khi bị đánh; khi đầy, W + K tung siêu tuyệt chiêu.
      </p>
      <div className="mt-4 flex">
        <button onClick={onClose} className={button.primary}>
          Đã hiểu
        </button>
      </div>
    </Modal>
  );
}

const REASONS = { last: 'Người cuối cùng trụ lại', time: 'Hết giờ', cap: 'Trận quá dài — xếp theo mạng còn lại' };

export function Results() {
  const s = useVoDai((st) => st.s);
  const myId = useSession((st) => st.myId);
  const [open, setOpen] = useState(true);
  const result = s?.result;
  useEffect(() => setOpen(true), [result]);
  if (!result || !open) return null;
  const player = (id) => s.players.find((p) => p.id === id);
  const winner = player(result.ranking[0]?.id);
  const tie = result.ranking[1]?.rank === 1;
  const stock = s.settings.mode === 'stock';
  return (
    <Modal title="Kết quả" icon={Trophy} wide>
      <div className="mb-4 text-center">
        <div className="text-sm text-sea-300">
          {REASONS[result.reason]} · {STAGES[s.stage]?.name}
        </div>
        <div className="mt-1 font-display text-3xl font-bold" style={{ color: tie ? undefined : winner?.color }}>
          {tie ? 'Hòa!' : winner?.id === myId ? 'Bạn vô địch!' : `${winner?.name} vô địch!`}
        </div>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-sea-300">
          <tr>
            <th className="py-1.5 pr-2">Hạng</th>
            <th className="py-1.5">Võ sĩ</th>
            <th className="py-1.5 text-right">Hạ gục</th>
            <th className="py-1.5 text-right">Rơi</th>
            {stock && <th className="py-1.5 text-right">Mạng</th>}
            {!stock && <th className="py-1.5 text-right">Điểm</th>}
          </tr>
        </thead>
        <tbody>
          {result.ranking.map((r) => {
            const p = player(r.id);
            return (
              <tr key={r.id} className={`border-t border-sea-700 ${r.id === myId ? 'bg-white/5' : ''}`}>
                <td className="py-2 pr-2 font-bold">{r.rank === 1 ? <Crown size={16} className="inline text-brass" /> : `#${r.rank}`}</td>
                <td className="py-2">
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: p?.color }} />
                    {p?.name ?? '—'} <span className="text-xs text-sea-300">· {STYLES[p?.style]?.name}</span>
                  </span>
                </td>
                <td className="py-2 text-right font-bold">{r.kos}</td>
                <td className="py-2 text-right">{r.falls}</td>
                {stock && <td className="py-2 text-right">{r.stocks}</td>}
                {!stock && <td className="py-2 text-right font-bold">{r.score}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-5 flex gap-3">
        <button onClick={() => setOpen(false)} className={button.ghost}>
          Xem võ đài
        </button>
        <button onClick={actions.leave} className={button.primary}>
          Về sảnh
        </button>
      </div>
    </Modal>
  );
}
