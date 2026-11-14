import { useEffect, useRef } from 'react';

const TONES = { good: 'text-emerald-300', bad: 'text-rose-300', info: 'text-sea-300' };

/** Scrolling list of { id, text, tone } lines, newest at the bottom. */
export default function EventLog({ log, className = 'h-40', empty = 'Chưa có diễn biến nào…' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log]);
  return (
    <div ref={ref} className={`${className} overflow-y-auto rounded-xl bg-sea-950/60 px-3 py-2 text-sm leading-relaxed`}>
      {log.length === 0 && <div className="text-sea-300/60">{empty}</div>}
      {log.slice(-60).map((entry) => (
        <div key={entry.id} className={TONES[entry.tone] ?? TONES.info}>
          {entry.text}
        </div>
      ))}
    </div>
  );
}
