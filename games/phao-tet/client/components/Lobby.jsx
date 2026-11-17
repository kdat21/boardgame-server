import { Lobby as SharedLobby } from '@boardgames/client-core';
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '@games/phao-tet-engine';
import { usePhao } from '../store.js';
import { actions } from '../socket.js';
import DeckSettings from './DeckSettings.jsx';

export default function Lobby() {
  const view = usePhao((s) => s.view);
  return (
    <SharedLobby
      title="Exploding Kittens"
      tagline="A card game for people who are into kittens and explosions and laser beams and sometimes goats."
      colors={PLAYER_COLORS}
      players={view?.players ?? []}
      hostId={view?.hostId}
      minPlayers={MIN_PLAYERS}
      maxPlayers={MAX_PLAYERS}
      maxBots={MAX_PLAYERS - 1}
      onJoin={actions.connect}
      onPractice={actions.startPractice}
      onStart={actions.startGame}
      settings={view ? <DeckSettings /> : null}
    />
  );
}
