// Practice mode: the shared rules engine running in the browser, with one
// human ("you") and bot opponents. It answers the same events as the real
// server, so the rest of the client cannot tell the difference.

import { GameEngine } from "@games/co-ty-phu-engine";

const HUMAN_ID = "you";
const BOT_NAMES = ["Bot 1", "Bot 2", "Bot 3"];

export class MockServer {
  constructor(deliver) {
    this.engine = new GameEngine({ emit: deliver });
  }

  /** Entry point for client emits. */
  receive(event, payload = {}) {
    if (event === "JOIN_ROOM") this.join(payload);
    else this.engine.act(HUMAN_ID, event, payload);
  }

  join({ name, color, variant, bots = 2 }) {
    const { state } = this.engine;
    if (state.players.length) return;
    this.engine.addPlayer({ id: HUMAN_ID, name: name || "Bạn", color, variant });
    for (let i = 0; i < Math.min(3, Math.max(1, bots)); i++) {
      this.engine.addPlayer({
        id: `bot-${i + 1}`,
        name: BOT_NAMES[i],
        isBot: true,
      });
    }
    this.engine.emit("JOIN_ROOM", {
      playerId: HUMAN_ID,
      roomId: state.roomId,
      state,
    });
  }

  close() {
    this.engine.close();
  }
}
