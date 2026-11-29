import { Suspense, lazy, useEffect, useState } from 'react';
import { Keyboard, Loader2, LogOut, ScrollText, Swords, Volume2, VolumeX, X } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { EventLog, button } from '@boardgames/ui';
import { useVoDai } from './store.js';
import { actions, bindSession } from './net.js';
import { isTouchOnly } from './input.js';
import Lobby from './components/Lobby.jsx';
import { Banner, Countdown, ControlsHelp, MatchClock, Results, UltCallout } from './components/Overlay.jsx';
import './game.css';

// three.js is only downloaded once a fight starts.
const Arena3D = lazy(() => import('./components/Arena3D.jsx'));

const spinner = (
  <div className="flex h-full items-center justify-center text-sea-300">
    <Loader2 className="animate-spin" />
  </div>
);

/** The fight fills the page; a thin bar floats on top and the log is a drawer. */
function FightScreen() {
  const log = useVoDai((st) => st.log);
  const muted = useVoDai((st) => st.muted);
  const toggleMute = useVoDai((st) => st.toggleMute);
  const connection = useSession((st) => st.connection);
  const [help, setHelp] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  return (
    <div className="relative h-full overflow-hidden">
      <div className="absolute inset-0">
        <Suspense fallback={spinner}>
          <Arena3D />
        </Suspense>
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-12 items-center gap-3 px-4 [&>*]:pointer-events-auto">
        <Swords size={20} className="text-brass" />
        <span className="hidden whitespace-nowrap font-display text-lg font-bold drop-shadow sm:inline">Võ Đài Hỗn Chiến</span>
        <MatchClock />
        <span className="ml-auto" />
        <button onClick={toggleMute} className={button.icon} title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <button onClick={() => setHelp(true)} className={button.icon} title="Điều khiển" aria-label="Điều khiển">
          <Keyboard size={16} />
        </button>
        <button
          onClick={() => setLogOpen((x) => !x)}
          className={`${button.icon} ${logOpen ? 'ring-2 ring-brass' : ''}`}
          title="Diễn biến"
          aria-label="Mở / đóng diễn biến"
          aria-pressed={logOpen}
        >
          <ScrollText size={16} />
        </button>
        <button onClick={actions.leave} className={button.icon} title="Rời trận" aria-label="Rời trận">
          <LogOut size={16} />
        </button>
      </header>

      <aside
        className={`fixed bottom-0 right-0 top-12 z-30 flex w-80 max-w-[85vw] flex-col gap-2 rounded-tl-2xl border-l border-t border-sea-700 bg-sea-950/95 p-3 shadow-2xl backdrop-blur transition-transform duration-300 ${logOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'}`}
        aria-hidden={!logOpen}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-sea-300">Diễn biến</span>
          <button onClick={() => setLogOpen(false)} className={button.icon} aria-label="Đóng diễn biến">
            <X size={14} />
          </button>
        </div>
        <EventLog log={log} className="min-h-0 flex-1" />
      </aside>

      <Countdown />
      <Banner />
      <UltCallout />
      {connection === 'reconnecting' && (
        <div className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-rose-900 px-4 py-1.5 text-sm font-semibold shadow-lg">
          <Loader2 size={15} className="animate-spin" /> Mất kết nối — máy đang đánh thay bạn…
        </div>
      )}
      {help && <ControlsHelp onClose={() => setHelp(false)} />}
      <Results />
    </div>
  );
}

/** Phones and tablets: this game needs a keyboard. */
function NeedsKeyboard() {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <div className="max-w-sm rounded-2xl border border-sea-700 bg-sea-900/90 p-6 shadow-2xl">
        <Keyboard size={44} className="mx-auto text-brass" />
        <h1 className="mt-3 font-display text-2xl font-bold">Võ Đài Hỗn Chiến cần bàn phím</h1>
        <p className="mt-2 text-sm text-sea-300">Trò chơi đối kháng này chỉ điều khiển bằng bàn phím. Hãy mở trên máy tính để vào võ đài.</p>
        <a href="/" className={`${button.primary} mt-5 inline-block`}>
          Chọn trò khác
        </a>
      </div>
    </div>
  );
}

function Game() {
  useEffect(() => {
    const unbind = bindSession();
    document.title = 'Võ Đài Hỗn Chiến';
    return () => {
      actions.leave();
      unbind();
    };
  }, []);
  const connection = useSession((st) => st.connection);
  const phase = useVoDai((st) => st.s?.phase);
  const inGame = connection !== 'idle' && phase && phase !== 'waiting';
  return inGame ? <FightScreen /> : <Lobby />;
}

export default function VoDai() {
  const [touchOnly] = useState(isTouchOnly);
  return touchOnly ? <NeedsKeyboard /> : <Game />;
}
