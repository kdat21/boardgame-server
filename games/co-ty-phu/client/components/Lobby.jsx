import { Suspense, lazy } from 'react';
import { Lobby as SharedLobby } from '@boardgames/client-core';
import { CHARACTERS } from '@boardgames/ui';
import { LABELS, PLAYER_COLORS } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import { actions } from '../services/socket';

// three.js is only downloaded once the lobby actually shows a preview.
const CharacterPreview = lazy(() => import('@boardgames/ui/three').then((m) => ({ default: m.CharacterPreview })));

/** The shared lobby, filled in with this game's name, colours and roster. */
export default function Lobby() {
  const players = useGameStore((s) => s.players);
  const hostId = useGameStore((s) => s.hostId);
  return (
    <SharedLobby
      title={LABELS.gameName}
      tagline={LABELS.tagline}
      colors={PLAYER_COLORS}
      variants={CHARACTERS}
      renderPreview={(props) => (
        <Suspense fallback={<div className="h-full" />}>
          <CharacterPreview {...props} />
        </Suspense>
      )}
      players={players}
      hostId={hostId}
      minPlayers={2}
      maxPlayers={4}
      onJoin={actions.connect}
      onPractice={actions.startPractice}
      onStart={actions.startGame}
    />
  );
}
