import { RotateCcw } from 'lucide-react';
import { button } from './buttons.js';
import { useIs3d, useViewPrefs, webglAvailable } from './viewPrefs.js';

/** 2D / 3D switch, plus "reset camera" while in 3D. Drop it into any game's top bar. */
export default function ViewToggle() {
  const is3d = useIs3d();
  const setViewMode = useViewPrefs((s) => s.setViewMode);
  const resetCamera = useViewPrefs((s) => s.resetCamera);
  const mode = is3d ? '3d' : '2d';
  return (
    <>
      <span className="hidden text-xs text-sea-300/70 lg:block">
        {is3d && 'Kéo: xoay · Chuột phải: di chuyển · Cuộn: thu phóng'}
      </span>
      <div role="group" aria-label="Chế độ xem" className="flex rounded-full bg-sea-900/80 p-0.5 text-sm font-bold">
        {['2d', '3d'].map((m) => (
          <button
            key={m}
            onClick={() => setViewMode(m)}
            disabled={m === '3d' && !webglAvailable}
            aria-pressed={mode === m}
            title={m === '3d' && !webglAvailable ? 'Trình duyệt này không hỗ trợ WebGL' : `Xem ${m.toUpperCase()}`}
            className={`rounded-full px-3.5 py-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${
              mode === m ? 'bg-brass text-ink' : 'text-sea-300 hover:text-white'
            }`}
          >
            {m.toUpperCase()}
          </button>
        ))}
      </div>
      {is3d && (
        <button onClick={resetCamera} title="Đặt lại góc nhìn" aria-label="Đặt lại góc nhìn" className={button.icon}>
          <RotateCcw size={16} />
        </button>
      )}
    </>
  );
}
