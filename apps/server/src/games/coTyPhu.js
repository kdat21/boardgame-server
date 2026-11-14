// Cờ Tỷ Phú. The rules come from the game's engine package, the same code the
// browser runs for practice mode.
import { GameEngine } from '@games/co-ty-phu-engine';

export default {
  id: 'co-ty-phu',
  name: 'Cờ Tỷ Phú',
  maxPlayers: 4,

  create({ roomId, broadcast, timeScale }) {
    const engine = new GameEngine({ emit: broadcast, roomId, humanTimeouts: true, timeScale });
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
      getPhase: () => {
        const phase = engine.state.gamePhase;
        return phase === 'waiting' || phase === 'ended' ? phase : 'playing';
      },
      dispose: () => engine.close(),
    };
  },
};
