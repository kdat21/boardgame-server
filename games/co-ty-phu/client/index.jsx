import { Suspense, lazy, useEffect } from 'react';
import { Loader2, LogOut, Star } from 'lucide-react';
import { LABELS } from '@games/co-ty-phu-engine';
import { useSession } from '@boardgames/client-core';
import { ViewToggle, button, useIs3d } from '@boardgames/ui';
import { useGameStore } from './store/gameStore';
import { actions, bindSession } from './services/socket';
import './game.css';
import Lobby from './components/Lobby';
import Board from './components/Board';
import PlayerHud from './components/PlayerHud';
import TileTooltip from './components/TileTooltip';
import ActionModals, { WinScreen } from './components/ActionModals';

// three.js is only downloaded when the 3D view is actually shown.
const Board3D = lazy(() => import('./components/Board3D'));

function HudColumn({ players, fill }) {
  return (
    <div
      className="flex w-64 shrink-0 flex-col justify-between gap-4"
      style={{ height: fill ? '100%' : 'var(--board)' }}
    >
      {players.map((p) => (
        <PlayerHud key={p.id} player={p} />
      ))}
    </div>
  );
}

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
  const is3d = useIs3d();

  const inGame = connection !== 'idle' && players.length > 0 && phase !== 'waiting';
  if (!inGame) return <Lobby />;

  // Seats alternate sides so turn order reads left, right, left, right.
  const left = players.filter((_, i) => i % 2 === 0);
  const right = players.filter((_, i) => i % 2 === 1);

  return (
    <div className="game-root flex h-full flex-col overflow-hidden">
      <TopBar />

      <div className="flex min-h-0 flex-1 items-center justify-center gap-4 px-4 pb-4">
        <HudColumn players={left} fill={is3d} />
        {is3d ? (
          <Suspense
            fallback={
              <div className="flex h-full flex-1 items-center justify-center text-sea-300">
                <Loader2 className="animate-spin" />
              </div>
            }
          >
            <Board3D />
          </Suspense>
        ) : (
          <Board />
        )}
        <HudColumn players={right} fill={is3d} />
      </div>

      {connection === 'reconnecting' && (
        <div className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-rose-900 px-4 py-1.5 text-sm font-semibold shadow-lg">
          <Loader2 size={15} className="animate-spin" /> Mất kết nối — đang kết nối lại…
        </div>
      )}

      <TileTooltip />
      <ActionModals />
      <WinScreen />
    </div>
  );
}
