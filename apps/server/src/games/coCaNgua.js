// Cờ Cá Ngựa. Nothing is hidden, so the whole state is broadcast; the rules
// come from the game's engine package, the same code the browser runs for practice.
import { CoCaNguaEngine, MAX_PLAYERS } from '@games/co-ca-ngua-engine';

export default {
  id: 'co-ca-ngua',
  name: 'Cờ Cá Ngựa',
  maxPlayers: MAX_PLAYERS,

  create({ roomId, broadcast, timeScale }) {
    const engine = new CoCaNguaEngine({ emit: broadcast, roomId, humanTimeouts: true, timeScale });
    return {
      addPlayer: (player) => engine.addPlayer(player),
      removePlayer: (id) => {
        engine.removePlayer(id);
        engine.sync();
      },
      setConnected: (id, connected) => engine.setConnected(id, connected),
      handle: (playerId, event, payload) => engine.act(playerId, event, payload),
      getState: () => {
        engine.sync();
        return engine.state;
      },
      getPhase: () => engine.state.phase,
      dispose: () => engine.close(),
    };
  },
};
