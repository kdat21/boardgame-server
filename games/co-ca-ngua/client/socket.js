// Cờ Cá Ngựa's side of the wire (contract in ../engine/engine.js). Connecting,
// reconnecting and joining rooms are handled by @boardgames/client-core; this
// file maps events to the store, walks horses square by square, and exposes the
// moves the UI can make.

import { session, useSession } from '@boardgames/client-core';
import { STABLE, TIMING, cellOf, isHome } from '@games/co-ca-ngua-engine';
import { useNgua } from './store.js';
import { MockServer } from './mockServer.js';
import { sfx } from './sound.js';

export const GAME_ID = 'co-ca-ngua';
const store = () => useNgua.getState();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const instant = () => document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Moves are walked one after another; the drawn positions catch up with the state at the end.
let walks = Promise.resolve();
let generation = 0;

async function walk(p, gen) {
  const st = store();
  if (gen !== generation || !st.s) return;
  const seatOf = (id) => st.s.players.find((x) => x.id === id)?.seat ?? 0;
  if (!instant()) {
    const shown = structuredClone(st.shown ?? st.s.horses);
    shown[p.playerId][p.horse] = p.from;
    for (const step of p.path) {
      if (gen !== generation) return;
      shown[p.playerId] = [...shown[p.playerId]];
      shown[p.playerId][p.horse] = step;
      store().setShown({ ...shown }, { playerId: p.playerId, horse: p.horse });
      sfx.step();
      await sleep(TIMING.step * 0.9);
    }
    for (const c of p.capture) {
      store().addKick({ playerId: c.playerId, horse: c.horse, cell: cellOf(seatOf(c.playerId), c.from, c.horse) });
      shown[c.playerId] = [...shown[c.playerId]];
      shown[c.playerId][c.horse] = STABLE;
    }
    if (p.capture.length) sfx.kick();
    else if (isHome(p.to)) sfx.home();
    store().setShown({ ...shown }, { playerId: p.playerId, horse: p.horse });
    await sleep(120);
  }
  if (gen === generation) store().setShown(store().s.horses, null);
}

function onEvent(event, p) {
  switch (event) {
    case 'JOIN_ROOM':
      if (p.state) store().setState(p.state);
      break;
    case 'START_GAME':
      if (p.state) store().setState(p.state);
      store().setOver(null);
      break;
    case 'GAME_STATE': {
      const prev = store().s;
      store().setState(p.state ?? p);
      const s = store().s;
      const me = useSession.getState().myId;
      if (s.phase === 'playing' && s.currentId === me && s.turn.stage === 'roll' && (prev?.currentId !== me || prev?.turn?.stage !== 'roll')) sfx.turn();
      break;
    }
    case 'ROLLED':
      store().rolled(p.playerId, p.dice);
      sfx.roll();
      break;
    case 'MOVED': {
      const gen = generation;
      walks = walks.then(() => walk(p, gen));
      break;
    }
    case 'GAME_OVER':
      walks = walks.then(() => {
        store().setOver(p);
        sfx.win();
      });
      break;
    case 'LOG':
      if (p.message) store().pushLog(p.message, p.tone);
      break;
    case 'ERROR':
      store().pushLog(p.message ?? 'Có lỗi xảy ra.', 'bad');
      break;
    default:
  }
}

function reset() {
  generation++;
  walks = Promise.resolve();
  store().reset();
}

/** Route session traffic to this game. Returns the function that undoes it. */
export const bindSession = () => session.bindGame({ onEvent, onReset: reset });

export const actions = {
  connect: (info) => session.connect({ ...info, game: GAME_ID }),
  startPractice: (info) => session.startLocal({ ...info, createServer: (deliver) => new MockServer(deliver) }),
  leave: session.leave,
  startGame: () => session.send('START_GAME'),
  configure: (rules) => session.send('CONFIGURE', rules),
  addBot: () => session.send('ADD_BOT'),
  removeBot: (id) => session.send('REMOVE_BOT', { id }),
  roll: () => session.send('ROLL'),
  move: (m) => {
    store().select(null);
    session.send('MOVE', { horse: m.horse, dir: m.dir, value: m.value });
  },
};
