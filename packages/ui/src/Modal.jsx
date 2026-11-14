import { Timer } from 'lucide-react';
import { useCountdown } from './useCountdown.js';

/**
 * Centred dialog with an optional countdown bar.
 * @param deadline      epoch ms; shows the timer when set
 * @param totalSeconds  full length of the countdown, for the bar
 * @param onExpire      called once when the deadline passes (optional)
 */
export default function Modal({ title, icon: Icon, deadline, totalSeconds = 20, onExpire, wide = false, children }) {
  const seconds = useCountdown(deadline, Boolean(deadline), onExpire);
  const fraction = Math.min(1, seconds / totalSeconds);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-label={title}
        className={`pop-in max-h-full w-full overflow-y-auto rounded-2xl border border-sea-600 bg-sea-900 shadow-2xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <div className="flex items-center gap-2 border-b border-sea-700 px-5 py-3">
          {Icon && <Icon size={20} className="shrink-0 text-brass" />}
          <h2 className="flex-1 font-display text-lg font-bold">{title}</h2>
          {deadline && (
            <span className={`flex items-center gap-1 font-bold tabular-nums ${seconds <= 5 ? 'text-rose-400' : 'text-brass'}`}>
              <Timer size={16} /> {seconds} giây
            </span>
          )}
        </div>
        {deadline && (
          <div className="h-1 bg-sea-950">
            <div
              className={`h-full transition-[width] duration-300 ease-linear ${seconds <= 5 ? 'bg-rose-400' : 'bg-brass'}`}
              style={{ width: `${fraction * 100}%` }}
            />
          </div>
        )}
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
