// Practice mode: the rules engine running in this tab, with one human ("you")
// and bot opponents. It answers the same events as the real server.
import { CoCaNguaEngine, MAX_PLAYERS } from '@games/co-ca-ngua-engine';

const HUMAN_ID = 'you';

export class MockServer {
  constructor(deliver) {
    this.send = (event, payload) => setTimeout(() => deliver(event, structuredClone(payload ?? {})), 0);
    this.engine = new CoCaNguaEngine({ emit: this.send });
  }

  receive(event, payload = {}) {
    if (event === 'JOIN_ROOM') this.join(payload);
    else if (event !== 'LEAVE_ROOM') this.engine.act(HUMAN_ID, event, payload);
  }

  join({ name, color, variant, bots = 2 }) {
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
