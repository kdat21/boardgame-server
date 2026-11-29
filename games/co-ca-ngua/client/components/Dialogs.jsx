import { useEffect, useState } from 'react';
import { BookOpen, Crown, Trophy } from 'lucide-react';
import { Modal, button } from '@boardgames/ui';
import { useSession } from '@boardgames/client-core';
import { useNgua } from '../store.js';
import { actions } from '../socket.js';
import { RULE_HINTS, RULE_LABELS } from '../view.js';
import { HorseIcon } from './HorsePiece.jsx';

const REASONS = {
  finished: 'đưa cả 4 ngựa lên bậc 3–6',
  time: 'hết giờ — xếp hạng theo điểm',
  limit: 'ván quá dài — xếp hạng theo điểm',
};

export function ResultsDialog() {
  const over = useNgua((st) => st.over);
  const s = useNgua((st) => st.s);
  const myId = useSession((st) => st.myId);
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(true), [over]);
  if (!over || !s || !open) return null;
  const player = (id) => s.players.find((p) => p.id === id);
  const winner = player(over.winnerId);

  return (
    <Modal title="Kết quả" icon={Trophy} wide>
      <div className="mb-4 text-center">
        {winner ? (
          <>
            <div className="text-sm text-sea-300">{REASONS[over.reason]}</div>
            <div className="mt-1 font-display text-3xl font-bold" style={{ color: winner.color }}>
              {winner.id === myId ? 'Bạn thắng!' : `${winner.name} thắng!`}
            </div>
          </>
        ) : (
          <div className="font-display text-2xl font-bold">Hòa — {REASONS[over.reason]}</div>
        )}
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-sea-300">
          <tr>
            <th className="py-1.5 pr-2">Hạng</th>
            <th className="py-1.5">Người chơi</th>
            <th className="py-1.5 text-right" title="Tổng số bậc của các ngựa trong chuồng đích">Điểm chuồng</th>
            <th className="py-1.5 text-right" title="Tổng số ô đã đi của các ngựa còn trên đường">Điểm đường</th>
          </tr>
        </thead>
        <tbody>
          {over.ranking.map((row) => {
            const p = player(row.playerId);
            return (
              <tr key={row.playerId} className={`border-t border-sea-700 ${row.playerId === myId ? 'bg-white/5' : ''}`}>
                <td className="py-2 pr-2 font-bold">
                  {row.rank === 1 ? <Crown size={16} className="inline text-brass" /> : `#${row.rank}`}
                </td>
                <td className="py-2">
                  <span className="flex items-center gap-2">
                    <HorseIcon color={p?.color ?? '#888'} className="h-5 w-5" />
                    {p?.name ?? '—'}
                  </span>
                </td>
                <td className="py-2 text-right text-base font-bold">{row.home}</td>
                <td className="py-2 text-right text-sea-300">{row.track}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-sea-300/80">Điểm chuồng được tính trước (ngựa ở bậc 6 được 6 điểm); bằng nhau thì so điểm đường.</p>
      <div className="mt-5 flex gap-3">
        <button onClick={() => setOpen(false)} className={button.ghost}>
          Xem bàn cờ
        </button>
        <button onClick={actions.leave} className={button.primary}>
          Về sảnh
        </button>
      </div>
    </Modal>
  );
}

export function RulesDialog({ onClose }) {
  const rules = useNgua((st) => st.s?.rules);
  if (!rules) return null;
  const shown = Object.keys(RULE_LABELS).filter((k) => k !== 'minutes' || rules.mode === 'timed');
  return (
    <Modal title="Luật chơi" icon={BookOpen} wide>
      <ul className="mb-4 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
        <li>Mỗi người có 4 ngựa trong chuồng ở góc bàn. Đến lượt thì gieo xúc xắc rồi chọn một ngựa để đi.</li>
        <li>Ngựa chạy hết một vòng bàn (56 ô) tới cửa chuồng đích của mình, rồi leo các bậc 1–6.</li>
        <li>Dừng đúng ô có ngựa đối thủ thì đá ngựa đó về chuồng.</li>
        <li>Thắng khi cả 4 ngựa đứng ở các bậc 3, 4, 5, 6.</li>
      </ul>
      <h3 className="mb-2 font-display text-lg font-bold">Luật của bàn này</h3>
      <dl className="divide-y divide-sea-700 text-sm">
        {shown.map((k) => (
          <div key={k} className="py-2">
            <div className="flex justify-between gap-3">
              <dt className="text-sea-300">{RULE_LABELS[k].title}</dt>
              <dd className="font-semibold">{RULE_LABELS[k].options[String(rules[k])]}</dd>
            </div>
            {RULE_HINTS[k] && <p className="mt-0.5 text-xs text-sea-300/70">{RULE_HINTS[k]}</p>}
          </div>
        ))}
      </dl>
      <div className="mt-5 flex">
        <button onClick={onClose} className={button.primary}>
          Đã hiểu
        </button>
      </div>
    </Modal>
  );
}
