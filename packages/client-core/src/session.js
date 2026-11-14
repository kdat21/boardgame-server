// One connection to one room, shared by whichever game is on screen.
//
// Transport is picked from the server URL:
//   http(s)://…  → Socket.IO (auto-reconnect built in)
//   ws(s)://…    → plain WebSocket, JSON frames `{ "type": EVENT, "payload": {…} }`
//   startLocal() → an in-browser server (practice mode), same events, no network
//
// Handled here, for every game:
//   JOIN_ROOM { roomId, name, color, variant?, clientId, game }  sent on connect and on every reconnect
//   JOIN_ROOM { playerId, roomId, state }              the server's reply: we are seated
//   ERROR { message, fatal? }                          a refusal before being seated ends the attempt
//   LEAVE_ROOM                                         sent when leaving deliberately
// Every event, including those, is then passed to the bound game's `onEvent`.

import { create } from 'zustand';
import { localTransport, socketIoTransport, webSocketTransport } from './transports.js';

const idle = {
  connection: 'idle', // idle | connecting | connected | reconnecting | error
  connectionError: null,
  mode: null, // 'online' | 'practice'
  joined: false, // the server has given us a seat
  myId: null,
  myName: '',
  roomId: '',
};

export const useSession = create(() => ({ ...idle }));
const get = useSession.getState;
const set = useSession.setState;

let transport = null;
let joinInfo = null;
let game = null; // { onEvent(event, payload), onReset() }

/** Private per-tab id the server uses to give us our seat back after a reload or dropped connection. */
function clientId() {
  const KEY = 'boardgames:client-id';
  try {
    let id = sessionStorage.getItem(KEY);
    if (!id) sessionStorage.setItem(KEY, (id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`));
    return id;
  } catch {
    return undefined; // the server falls back to the connection id
  }
}

function onEvent(event, payload) {
  const p = payload && typeof payload === 'object' ? payload : {};

  if (event === 'JOIN_ROOM') {
    const me = p.playerId ?? p.you ?? transport?.id();
    set({ joined: true, myId: get().myId ?? me ?? null, roomId: p.roomId ?? get().roomId });
  }
  if (event === 'ERROR' && (p.fatal || !get().joined)) {
    leave();
    set({ connection: 'error', connectionError: p.message ?? 'Máy chủ từ chối kết nối.' });
    return;
  }
  game?.onEvent(event, p);
}

function onStatus(status, error) {
  const wasReconnecting = get().connection === 'reconnecting';
  set({ connection: status, connectionError: error ?? null });
  // (Re)announce ourselves whenever the link comes up so the server can restore our seat.
  if (status === 'connected' && joinInfo) {
    transport.emit('JOIN_ROOM', joinInfo);
    if (wasReconnecting) game?.onEvent('LOG', { message: 'Đã kết nối lại với máy chủ.', tone: 'good' });
  }
}

function open(mode, make, info) {
  leave();
  joinInfo = info;
  set({ mode, myName: info.name, roomId: info.roomId ?? '', connection: 'connecting' });
  transport = make();
}

function leave() {
  if (get().mode === 'online') transport?.emit('LEAVE_ROOM');
  transport?.close();
  transport = null;
  joinInfo = null;
  set({ ...idle });
  game?.onReset?.();
}

export const session = {
  /** Route events to a game. Returns a function that unbinds it. */
  bindGame(handlers) {
    game = handlers;
    return () => {
      if (game === handlers) game = null;
    };
  },

  /** Join (or create) `roomId` on a real server. `game` is the id registered on the server. */
  connect({ url, roomId, name, color, variant, game: gameId }) {
    const target = url.trim();
    const make = /^wss?:\/\//i.test(target)
      ? () => webSocketTransport(target, onEvent, onStatus)
      : () => socketIoTransport(target, onEvent, onStatus);
    open('online', make, { roomId, name, color, variant, game: gameId, clientId: clientId() });
  },

  /** Play against an in-browser server. Extra fields are passed to it in JOIN_ROOM. */
  startLocal({ createServer, name, color, variant, ...options }) {
    open('practice', () => localTransport(createServer, onEvent, onStatus), { roomId: 'practice', name, color, variant, ...options });
  },

  leave,
  send: (event, payload) => transport?.emit(event, payload),
};
