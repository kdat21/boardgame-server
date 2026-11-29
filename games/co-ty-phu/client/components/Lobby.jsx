import { Lobby as SharedLobby } from '@boardgames/client-core';
import { characterSelect } from '@boardgames/ui';
import { LABELS, PLAYER_COLORS } from '@games/co-ty-phu-engine';
import { useGameStore } from '../store/gameStore';
import { actions } from '../services/socket';

// Characters only (no board pieces); new players start on the first one.
const characters = characterSelect();

/** The shared lobby, filled in with this game's name, colours and roster. */
export default function Lobby() {
  const players = useGameStore((s) => s.players);
  const hostId = useGameStore((s) => s.hostId);
  return (
    <SharedLobby
      title={LABELS.gameName}
      tagline={LABELS.tagline}
      colors={PLAYER_COLORS}
      {...characters}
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
