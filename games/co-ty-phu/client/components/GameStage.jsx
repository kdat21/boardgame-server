import { Suspense, lazy } from 'react';
import { Loader2 } from 'lucide-react';
import { useIs3d } from '@boardgames/ui';
import { useGameStore } from '../store/gameStore';
import Board from './Board';
import PlayerHud from './PlayerHud';
import MoneyFlights from './MoneyFlights';
import TileTooltip from './TileTooltip';
import ActionModals, { WinScreen } from './ActionModals';

// three.js is only downloaded when the 3D view is actually shown.
const Board3D = lazy(() => import('./Board3D'));

const CORNERS = ['left-4 top-4', 'right-4 top-4', 'left-4 bottom-4', 'right-4 bottom-4'];

/** Over the 3D board each seat gets its own screen corner. */
function CornerSeats({ players }) {
  return players.map((p, i) => (
    <div key={p.id} className={`pointer-events-auto absolute z-10 w-64 ${CORNERS[i % 4]}`}>
      <PlayerHud player={p} />
    </div>
  ));
}

function HudColumn({ players }) {
  return (
    <div className="flex w-64 shrink-0 flex-col justify-between gap-4" style={{ height: 'var(--board)' }}>
      {players.map((p) => (
        <PlayerHud key={p.id} player={p} />
      ))}
    </div>
  );
}

/** The board, the players around it and every overlay, driven entirely by the game store. */
export default function GameStage() {
  const players = useGameStore((s) => s.players);
  const is3d = useIs3d();

  // Seats alternate sides so turn order reads left, right, left, right.
  const left = players.filter((_, i) => i % 2 === 0);
  const right = players.filter((_, i) => i % 2 === 1);

  return (
    <>
      {is3d ? (
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 flex px-4 pb-4">
            <Suspense
              fallback={
                <div className="flex h-full flex-1 items-center justify-center text-sea-300">
                  <Loader2 className="animate-spin" />
                </div>
              }
            >
              <Board3D />
            </Suspense>
          </div>
          <CornerSeats players={players} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-4 px-4 pb-4">
          <HudColumn players={left} />
          <Board />
          <HudColumn players={right} />
        </div>
      )}


      <MoneyFlights />
      <TileTooltip />
      <ActionModals />
      <WinScreen />
    </>
  );
}
