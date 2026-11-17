import { Suspense, lazy, useEffect, useState } from 'react';
import { BookOpen, Flame, Loader2, LogOut, ScrollText, X } from 'lucide-react';
import { useSession } from '@boardgames/client-core';
import { EventLog, ViewToggle, button, useIs3d } from '@boardgames/ui';
import { PRESETS } from '@games/phao-tet-engine';
import { usePhao } from './store.js';
import { actions, bindSession } from './socket.js';
import Lobby from './components/Lobby.jsx';
import Hand from './components/Hand.jsx';
import { PendingBar, Piles, Seats, TurnBanner } from './components/Table.jsx';
import { Effects, PeekDialog, PlayDialog, PromptDialog, RulesDialog, WinScreen } from './components/Dialogs.jsx';
import Flights2D from './components/Flights2D.jsx';
import CardLab from './components/CardLab.jsx';
import './game.css';

// three.js is only downloaded when the 3D table is shown.
const Table3D = lazy(() => import('./components/Table3D.jsx'));

function GameScreen() {
  const view = usePhao((s) => s.view);
  const log = usePhao((s) => s.log);
  const connection = useSession((s) => s.connection);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const is3d = useIs3d();
  const preset = PRESETS[view.config.preset]?.name ?? 'Tùy chỉnh';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex h-12 shrink-0 items-center gap-3 px-4">
        <Flame size={18} className="text-rose-400" />
        <span className="font-display text-lg font-bold">Exploding Kittens</span>
        <span className="rounded-full bg-sea-900/80 px-2 py-0.5 text-xs text-sea-300">Bộ bài: {preset}</span>
        <span className="ml-auto" />
        <ViewToggle />
        <button
          onClick={() => setLogOpen((v) => !v)}
          className={`${button.icon} ${logOpen ? 'ring-2 ring-brass' : ''}`}
          title="Diễn biến"
          aria-label="Mở / đóng diễn biến"
          aria-pressed={logOpen}
        >
          <ScrollText size={16} />
        </button>
        <button onClick={() => setRules(true)} className={button.icon} title="Các lá bài" aria-label="Các lá bài">
          <BookOpen size={16} />
        </button>
        <button onClick={actions.leave} className={button.icon} title="Rời trận" aria-label="Rời trận">
          <LogOut size={16} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 px-4 pb-4">
        <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto">
          {is3d ? (
            <div className="relative min-h-[18rem] flex-1 overflow-hidden rounded-2xl">
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center text-sea-300">
                    <Loader2 className="animate-spin" />
                  </div>
                }
              >
                <Table3D />
              </Suspense>
              <Hand floating />
              <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-2">
                <div className="pointer-events-auto">
                  <TurnBanner />
                </div>
                <div className="pointer-events-auto">
                  <PendingBar />
                </div>
              </div>
            </div>
          ) : (
            <>
              <Seats />
              <TurnBanner />
              <PendingBar />
              <div className="flex flex-1 items-center justify-center py-2">
                <Piles />
              </div>
            </>
          )}
          {!is3d && <Hand />}
        </main>
      </div>

      <aside
        className={`fixed bottom-0 right-0 top-12 z-30 flex w-72 max-w-[85vw] flex-col gap-2 rounded-tl-2xl border-l border-t border-sea-700 bg-sea-950/95 p-3 shadow-2xl backdrop-blur transition-transform duration-300 ${logOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'}`}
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
      {!is3d && <Flights2D />}
      <Effects />
      <PlayDialog />
      <PromptDialog />
      <PeekDialog />
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      <WinScreen />
    </div>
  );
}

function Game() {
  useEffect(() => {
    const unbind = bindSession();
    document.title = 'Exploding Kittens';
    return () => {
      actions.leave();
      unbind();
    };
  }, []);

  const connection = useSession((s) => s.connection);
  const phase = usePhao((s) => s.view?.phase);
  const inGame = connection !== 'idle' && phase && phase !== 'waiting';
  return inGame ? <GameScreen /> : <Lobby />;
}

// /phao-tet/dev opens the card lab instead of a game.
export default function PhaoTet() {
  return window.location.pathname.split('/').filter(Boolean)[1] === 'dev' ? <CardLab /> : <Game />;
}
