// Pháo Tết. A card game with hidden hands: the engine sends each player only
// their own view, through `sendTo`.
import { MAX_PLAYERS, PhaoTetEngine } from '@games/phao-tet-engine';

export default {
  id: 'phao-tet',
  name: 'Exploding Kittens',
  maxPlayers: MAX_PLAYERS,

  create({ roomId, broadcast, sendTo, timeScale }) {
    const engine = new PhaoTetEngine({ emit: broadcast, sendTo, roomId, humanTimeouts: true, timeScale });
    return {
      addPlayer: (player) => engine.addPlayer(player),
      removePlayer: (id) => engine.removePlayer(id),
      setConnected: (id, connected) => engine.setConnected(id, connected),
      handle: (playerId, event, payload) => engine.act(playerId, event, payload),
      getState: (playerId) => {
        engine.sync();
        return engine.view(playerId);
      },
      getPhase: () => engine.state.phase,
      dispose: () => engine.close(),
    };
  },
};
