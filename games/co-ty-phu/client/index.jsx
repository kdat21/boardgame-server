import { Suspense, lazy, useEffect } from 'react';
import { Loader2, LogOut, Star } from 'lucide-react';
import { LABELS } from '@games/co-ty-phu-engine';
import { useSession } from '@boardgames/client-core';
import { ViewToggle, button } from '@boardgames/ui';
import { useGameStore } from './store/gameStore';
import { actions, bindSession } from './services/socket';
import './game.css';
import Lobby from './components/Lobby';
import GameStage from './components/GameStage';

const DevLab = lazy(() => import('./dev/DevLab'));

function TopBar() {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 px-4">
      <Star size={18} className="fill-brass text-brass" />
      <span className="font-display text-lg font-bold">{LABELS.gameName}</span>
      <span className="ml-auto" />
      <ViewToggle />
      <button onClick={actions.leave} title="Rời trận" aria-label="Rời trận" className={button.icon}>
        <LogOut size={16} />
      </button>
    </header>
  );
}

export default function CoTyPhu() {
  // /co-ty-phu/dev opens the developer workspace instead of a real game.
  if (window.location.pathname.split('/').filter(Boolean)[1] === 'dev') {
    return (
      <Suspense fallback={null}>
        <DevLab />
      </Suspense>
    );
  }
  return <Game />;
}

function Game() {
  // Take over the shared session while this game is on screen; leave the room on the way out.
  useEffect(() => {
    const unbind = bindSession();
    document.title = LABELS.gameName;
    return () => {
      actions.leave();
      unbind();
    };
  }, []);

  const connection = useSession((s) => s.connection);
  const players = useGameStore((s) => s.players);
  const phase = useGameStore((s) => s.gamePhase);

  const inGame = connection !== 'idle' && players.length > 0 && phase !== 'waiting';
  if (!inGame) return <Lobby />;

  return (
    <div className="game-root flex h-full flex-col overflow-hidden">
      <TopBar />
      <GameStage />

      {connection === 'reconnecting' && (
        <div className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-rose-900 px-4 py-1.5 text-sm font-semibold shadow-lg">
          <Loader2 size={15} className="animate-spin" /> Mất kết nối — đang kết nối lại…
        </div>
      )}

    </div>
  );
}
