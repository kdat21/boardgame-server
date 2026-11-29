// Practice mode: the room engine running in this tab against bots. It speaks the same
// events as the real server, with a snapshot every tick (there is no network to spare).
import { MAX_PLAYERS, VoDaiEngine } from '@games/vo-dai-engine';

const HUMAN_ID = 'you';

export class MockServer {
  constructor(deliver) {
    // Snapshots are cloned so the client never shares objects with the engine.
    this.send = (event, payload) => queueMicrotask(() => deliver(event, structuredClone(payload ?? {})));
    this.engine = new VoDaiEngine({ emit: this.send, snapEvery: 1 });
  }

  receive(event, payload = {}) {
    if (event === 'JOIN_ROOM') this.join(payload);
    else if (event !== 'LEAVE_ROOM') this.engine.act(HUMAN_ID, event, payload);
  }

  join({ name, color, variant, bots = 1 }) {
    const { engine } = this;
    if (engine.state.players.length) return;
    engine.addPlayer({ id: HUMAN_ID, name: name || 'Bạn', color, variant });
    for (let i = 0; i < Math.min(MAX_PLAYERS - 1, Math.max(1, bots)); i++) engine.act(HUMAN_ID, 'ADD_BOT');
    this.send('JOIN_ROOM', { playerId: HUMAN_ID, roomId: 'practice', state: engine.state });
  }

  close() {
    this.engine.close();
  }
}
