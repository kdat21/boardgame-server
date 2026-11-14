// Pháo Tết's side of the wire. Connecting, reconnecting and joining rooms are
// handled by @boardgames/client-core; this file maps events to the store and
// exposes the moves the UI can make.
//
//   client → server                         server → client
//   CONFIGURE { preset } | { selected,      GAME_STATE  this player's view (hand, prompts…)
//               overrides }   host, lobby   LOG { message, tone }  public or private line
//   START_GAME                              PEEK { title, cards }  cards you are allowed to see
//   PLAY { cardIds, target?, named?, as?,   BOOM { playerId }      someone drew a firecracker
//          cards? }                         NOPE { playerId, nopes }
//   NOPE                                    GAME_OVER { winnerId, reason }
//                                           DRAWN { playerId, to, from, card|null }   card faces only
//                                           PLAYED { playerId, cards }                for those allowed
//                                           PASSED { from, to, card|null }            to see them
//                                           TO_DECK { playerId }
//   DRAW
//   ANSWER { promptId, …choice }

import { session, useSession } from '@boardgames/client-core';
import { usePhao } from './store.js';
import { MockServer } from './mockServer.js';

export const GAME_ID = 'phao-tet';
const store = () => usePhao.getState();
/** Where a player's cards appear on screen: your own hand, or someone's seat. */
const spot = (playerId) => (playerId === useSession.getState().myId ? 'hand' : `seat:${playerId}`);

function onEvent(event, p) {
  switch (event) {
    case 'JOIN_ROOM':
      if (p.state) store().setView(p.state);
      break;
    case 'GAME_STATE':
      store().setView(p.state ?? p);
      break;
    case 'LOG':
      if (p.message) store().pushLog(p.message, p.tone);
      break;
    case 'ERROR':
      store().pushLog(p.message ?? 'Có lỗi xảy ra.', 'bad');
      break;
    case 'PEEK':
      store().addPeek(p);
      break;
    case 'BOOM':
      store().flashBoom(p.playerId);
      break;
    case 'NOPE':
      store().flashNope(p.playerId, p.nopes);
      break;
    case 'DRAWN':
      store().addFlights([{ from: 'deck', to: spot(p.to), card: p.card, reveal: p.card ? 'flip' : 'back' }]);
      break;
    case 'PLAYED': {
      const mine = p.playerId === useSession.getState().myId;
      store().addFlights(
        (p.cards ?? []).map((card, i) => ({
          from: spot(p.playerId),
          to: card.kind === 'godcat' ? 'altar' : 'discard',
          card,
          reveal: mine ? 'front' : 'flip',
          delay: i * 120,
        })),
      );
      break;
    }
    case 'PASSED':
      store().addFlights([{ from: spot(p.from), to: spot(p.to), card: p.card, reveal: p.card ? 'front' : 'back' }]);
      break;
    case 'TO_DECK':
      store().addFlights([{ from: spot(p.playerId), to: 'deck', card: null, reveal: 'back' }]);
      break;
    default:
  }
}

/** Route session traffic to this game. Returns the function that undoes it. */
export const bindSession = () => session.bindGame({ onEvent, onReset: () => store().reset() });

export const actions = {
  connect: (info) => session.connect({ ...info, game: GAME_ID }),
  startPractice: (info) => session.startLocal({ ...info, createServer: (deliver) => new MockServer(deliver) }),
  leave: session.leave,
  startGame: () => session.send('START_GAME'),
  configure: (config) => session.send('CONFIGURE', config),
  play: (payload) => {
    store().clearSelection();
    session.send('PLAY', payload);
  },
  nope: () => session.send('NOPE'),
  draw: () => session.send('DRAW'),
  answer: (promptId, choice) => session.send('ANSWER', { promptId, ...choice }),
};
