import { Suspense, lazy, useMemo } from 'react';
import { Loader2, Star } from 'lucide-react';
import { games } from './games.js';

function Home() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 overflow-y-auto p-6">
      <div className="text-center">
        <Star size={40} className="mx-auto fill-brass text-brass" />
        <h1 className="mt-2 font-display text-4xl font-bold">Chọn trò chơi</h1>
      </div>
      <div className="grid w-full max-w-3xl gap-4 sm:grid-cols-2">
        {games.map((game) => (
          <a
            key={game.id}
            href={`/${game.id}`}
            className="rounded-2xl border border-sea-700 bg-sea-900/90 p-6 shadow-xl transition hover:border-brass"
          >
            <div className="font-display text-2xl font-bold">{game.name}</div>
            <div className="mt-1 text-sea-300">{game.tagline}</div>
            <div className="mt-4 text-sm font-semibold text-brass">{game.players}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  // The path picks the game: /co-ty-phu. With a single game there is nothing to choose, so "/" opens it.
  const slug = window.location.pathname.split('/').filter(Boolean)[0];
  const game = games.find((g) => g.id === slug) ?? (games.length === 1 ? games[0] : null);
  const Game = useMemo(() => (game ? lazy(game.load) : null), [game]);

  if (!Game) return <Home />;
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center text-sea-300">
          <Loader2 className="animate-spin" />
        </div>
      }
    >
      <Game />
    </Suspense>
  );
}
