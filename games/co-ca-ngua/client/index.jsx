import { Suspense, lazy, useEffect, useState } from 'react';
import { BookOpen, Loader2, LogOut, ScrollText, Volume2, VolumeX, X } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { EventLog, ViewToggle, button, useIs3d } from '@boardgames/ui';
import { useNgua } from './store.js';
import { actions, bindSession } from './socket.js';
import Lobby from './components/Lobby.jsx';
import Board2D from './components/Board2D.jsx';
import { GameClock, TurnHud } from './components/Panels.jsx';
import { ResultsDialog, RulesDialog } from './components/Dialogs.jsx';
import { HorseIcon } from './components/HorsePiece.jsx';
import './game.css';

// three.js is only downloaded when the 3D board is shown.
const Board3D = lazy(() => import('./components/Board3D.jsx'));

const spinner = (
  <div className="flex h-full items-center justify-center text-sea-300">
    <Loader2 className="animate-spin" />
  </div>
);

// The board takes the whole screen; there is no side panel. Players read the
// game from the board itself. A small turn control floats over it, and the
// event log is a drawer that stays closed until opened.
function GameScreen() {
  const log = useNgua((st) => st.log);
  const muted = useNgua((st) => st.muted);
  const toggleMute = useNgua((st) => st.toggleMute);
  const connection = useSession((st) => st.connection);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const is3d = useIs3d();

  return (
    <div className="ngua-root relative h-full overflow-hidden">
      {is3d ? (
        <div className="absolute inset-0">
          <Suspense fallback={spinner}>
            <Board3D />
          </Suspense>
        </div>
      ) : (
        <div className="ngua-board-area absolute inset-x-0 bottom-0 top-12 flex items-start justify-center px-2 pb-2 sm:items-center">
          <div className="ngua-board">
            <Board2D />
          </div>
        </div>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-12 items-center gap-3 px-4 [&>*]:pointer-events-auto">
        <HorseIcon color="#f5c842" className="h-6 w-6" />
        <span className="hidden whitespace-nowrap font-display text-lg font-bold sm:inline">Cờ Cá Ngựa</span>
        <GameClock />
        <span className="ml-auto" />
        <ViewToggle />
        <button onClick={toggleMute} className={button.icon} title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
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
        <button onClick={() => setRules(true)} className={button.icon} title="Luật chơi" aria-label="Luật chơi">
          <BookOpen size={16} />
        </button>
        <button onClick={actions.leave} className={button.icon} title="Rời trận" aria-label="Rời trận">
          <LogOut size={16} />
        </button>
      </header>

      <TurnHud showDice={!is3d} />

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

      {connection === 'reconnecting' && (
        <div className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-rose-900 px-4 py-1.5 text-sm font-semibold shadow-lg">
          <Loader2 size={15} className="animate-spin" /> Mất kết nối — đang kết nối lại…
        </div>
      )}
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      <ResultsDialog />
    </div>
  );
}

export default function CoCaNgua() {
  useEffect(() => {
    const unbind = bindSession();
    document.title = 'Cờ Cá Ngựa';
    return () => {
      actions.leave();
      unbind();
    };
  }, []);

  const connection = useSession((st) => st.connection);
  const phase = useNgua((st) => st.s?.phase);
  const inGame = connection !== 'idle' && phase && phase !== 'waiting';
  return inGame ? <GameScreen /> : <Lobby />;
}
