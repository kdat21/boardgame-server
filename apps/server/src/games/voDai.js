// Võ Đài Hỗn Chiến, a real-time platform fighter. The engine runs its own 60 Hz
// loop per room and streams snapshots (volatile) plus reliable effect events.
import { MAX_PLAYERS, VoDaiEngine } from '@games/vo-dai-engine';

export default {
  id: 'vo-dai',
  name: 'Võ Đài Hỗn Chiến',
  maxPlayers: MAX_PLAYERS,

  create({ roomId, broadcast, timeScale }) {
    const engine = new VoDaiEngine({ emit: broadcast, roomId, humanTimeouts: true, timeScale, snapEvery: 2 });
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
      getPhase: () => (engine.state.phase === 'waiting' || engine.state.phase === 'ended' ? engine.state.phase : 'playing'),
      dispose: () => engine.close(),
    };
  },
};
