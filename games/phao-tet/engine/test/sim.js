// Plays many bot-only games on a virtual clock and checks the rules never
// lose, duplicate or leak a card. Run with `npm test`.
import { KINDS, PRESETS } from '../cards.js';
import { PhaoTetEngine } from '../engine.js';

let now = 0;
let seq = 0;
let timers = [];
globalThis.setTimeout = (fn, ms = 0) => {
  const id = ++seq;
  timers.push({ id, t: now + ms, fn });
  return id;
};
globalThis.clearTimeout = (id) => {
  timers = timers.filter((x) => x.id !== id);
};
Date.now = () => now;

const failures = [];
const fail = (msg) => {
  if (failures.length < 20) console.log('  FAIL', msg);
  failures.push(msg);
};
const played = Object.fromEntries(KINDS.map((k) => [k, 0]));
const reasons = {};
let games = 0;

async function runGame(preset, players, gameNo) {
  timers = [];
  // Card faces in movement events may only reach players allowed to see them.
  const sendTo = (pid, event, payload) => {
    const kind = payload?.card?.kind;
    if (!kind) return;
    if (event === 'DRAWN' && pid !== payload.to && kind !== 'bomb' && kind !== 'imploding') fail(`${preset}: ${pid} saw a card drawn by ${payload.to}`);
    if (event === 'PASSED' && pid !== payload.from && pid !== payload.to) fail(`${preset}: ${pid} saw a card passed between others`);
  };
  const engine = new PhaoTetEngine({ emit: () => {}, sendTo, humanTimeouts: gameNo % 4 === 0 });
  for (let i = 0; i < players; i++) engine.addPlayer({ id: `p${i}`, name: `P${i}`, isBot: i > 0 || gameNo % 4 !== 0 });
  // Every fourth game has a human seat that never acts: timeouts must play for it.
  if (gameNo % 4 === 0) engine.state.players[0].connected = true;
  engine.state.hostId = 'p0';
  engine.configure(engine.state.players[0], { preset });
  engine.start(engine.state.players[0]);
  let steps = 0;
  while (engine.state.phase === 'playing' && steps++ < 400000) {
    if (!timers.length) {
      fail(`${preset}/${players}: stalled with nothing scheduled (stage ${engine.view('p0').stage})`);
      break;
    }
    timers.sort((a, b) => a.t - b.t || a.id - b.id);
    const ev = timers.shift();
    now = ev.t;
    ev.fn();
    await null; // let queued state syncs run

    const s = engine.state;
    if (s.phase === 'playing' && !engine.blocked() && !engine.queue.length) {
      const counted = engine.countAll();
      if (counted !== engine.totalCards) {
        fail(`${preset}/${players}: card count ${counted} != ${engine.totalCards} at turn ${s.turnNo}`);
        break;
      }
    }
    if (steps % 97 === 0) {
      const ids = [s.deck, s.discard, s.out, s.altar, ...s.players.flatMap((p) => [p.hand, p.table, p.safe])].flat().map((c) => c.id);
      if (new Set(ids).size !== ids.length) fail(`${preset}/${players}: duplicate card ids`);
      const viewer = s.players[steps % s.players.length];
      const v = engine.view(viewer.id);
      v.prompts = v.prompts.map((q) => ({ ...q, secret: null })); // the viewer's own choices may show top cards
      const json = JSON.stringify(v);
      for (const other of s.players) {
        if (other === viewer) continue;
        for (const c of other.hand) {
          if (!other.marked.includes(c.id) && json.includes(`"${c.id}"`)) fail(`${preset}: ${viewer.id} can see a card in ${other.id}'s hand`);
        }
      }
      for (const c of s.deck) if (json.includes(`"${c.id}"`)) fail(`${preset}: ${viewer.id} can see a deck card id`);
    }
  }
  if (engine.state.phase !== 'ended') fail(`${preset}/${players}: game did not finish`);
  else {
    reasons[engine.state.winReason] = (reasons[engine.state.winReason] ?? 0) + 1;
    if (process.env.DEBUG && engine.state.winReason === 'timeout') {
      const st = engine.state;
      console.log(`timeout ${preset}/${players}: alive ${engine.alive().length}, deck ${st.deck.length} (bombs ${st.deck.filter((c) => c.kind === 'bomb').length}), held bombs ${st.players.reduce((n, p) => n + p.hand.filter((c) => c.kind === 'bomb').length, 0)}, out ${st.out.length}, defuse in deck ${st.deck.filter((c) => c.kind === 'defuse').length}, hands ${st.players.filter((p) => p.alive).map((p) => p.hand.length).join('/')}`);
    }
    if (!engine.player(engine.state.winnerId)) fail(`${preset}: no winner`);
  }
  for (const [k, v] of Object.entries(engine.stats.played)) if (k in played) played[k] += v;
  engine.close();
  games++;
}

const presets = Object.keys(PRESETS);
let n = 0;
for (const preset of presets) {
  const rounds = preset === 'tat-ca' || preset === 'hon-loan' ? 60 : 25;
  for (let i = 0; i < rounds; i++) await runGame(preset, 2 + (i % 7), n++);
}
const never = Object.entries(played).filter(([k, v]) => !v && !['bomb', 'defuse', 'imploding', 'streaking', 'zombie', 'devil', 'clairvoyance'].includes(k) && !k.match(/banh|mut|dua|hat|cu_|feral/));
console.log(`${games} games · endings ${JSON.stringify(reasons)}`);
console.log('cards played:', Object.entries(played).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(' '));
if (never.length) console.log('never played by bots:', never.map(([k]) => k).join(', '));
console.log(failures.length ? `\n${failures.length} problem(s)` : '\nAll checks passed');
process.exit(failures.length ? 1 : 0);
