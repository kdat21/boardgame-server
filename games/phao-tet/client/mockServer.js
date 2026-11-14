// Practice mode: the rules engine running in this tab, with bots. Only what
// the human may see is delivered, exactly as the real server would.
import { PhaoTetEngine } from "@games/phao-tet-engine";

const HUMAN_ID = "you";
const BOT_NAMES = [
  "Bot 1",
  "Bot 2",
  "Bot 3",
  "Bot 4",
  "Bot 5",
  "Bot 6",
  "Bot 7",
];

export class MockServer {
  constructor(deliver) {
    const send = (event, payload) =>
      setTimeout(() => deliver(event, structuredClone(payload ?? {})), 0);
    this.send = send;
    this.engine = new PhaoTetEngine({
      emit: send,
      sendTo: (playerId, event, payload) =>
        playerId === HUMAN_ID && send(event, payload),
    });
  }

  receive(event, payload = {}) {
    if (event === "JOIN_ROOM") this.join(payload);
    else this.engine.act(HUMAN_ID, event, payload);
  }

  join({ name, color, bots = 2 }) {
    const { engine } = this;
    if (engine.state.players.length) return;
    engine.addPlayer({ id: HUMAN_ID, name: name || "Bạn", color });
    for (let i = 0; i < Math.min(7, Math.max(1, bots)); i++)
      engine.addPlayer({ id: `bot-${i + 1}`, name: BOT_NAMES[i], isBot: true });
    this.send("JOIN_ROOM", {
      playerId: HUMAN_ID,
      roomId: "practice",
      state: engine.view(HUMAN_ID),
    });
  }

  close() {
    this.engine.close();
  }
}
