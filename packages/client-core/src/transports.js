// Interchangeable links to a game server. Each returns
// { emit(event, payload), close(), id() } and reports through
// `onEvent(event, payload)` and `onStatus(status, error?)`.

import { io } from 'socket.io-client';

export function socketIoTransport(url, onEvent, onStatus) {
  const socket = io(url, {
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
    timeout: 8000,
  });
  socket.on('connect', () => onStatus('connected'));
  socket.on('disconnect', (reason) => {
    if (reason !== 'io client disconnect') onStatus('reconnecting');
  });
  socket.on('connect_error', (err) => onStatus(socket.active ? 'reconnecting' : 'error', err.message));
  socket.onAny(onEvent);
  return {
    emit: (event, payload) => socket.emit(event, payload),
    close: () => socket.disconnect(),
    id: () => socket.id,
  };
}

export function webSocketTransport(url, onEvent, onStatus) {
  let ws;
  let attempts = 0;
  let closed = false;
  let retryTimer;
  const queue = [];

  const open = () => {
    ws = new WebSocket(url);
    ws.onopen = () => {
      attempts = 0;
      onStatus('connected');
      queue.splice(0).forEach((frame) => ws.send(frame));
    };
    ws.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data);
        const event = data.type ?? data.event;
        if (event) onEvent(event, data.payload ?? data.data ?? data);
      } catch {
        /* ignore non-JSON frames */
      }
    };
    ws.onclose = () => {
      if (closed) return;
      onStatus('reconnecting');
      retryTimer = setTimeout(open, Math.min(5000, 600 * 2 ** attempts++));
    };
  };
  open();

  return {
    emit: (event, payload) => {
      const frame = JSON.stringify({ type: event, payload });
      if (ws.readyState === WebSocket.OPEN) ws.send(frame);
      else queue.push(frame);
    },
    close: () => {
      closed = true;
      clearTimeout(retryTimer);
      ws.close();
    },
    id: () => null,
  };
}

/**
 * A "server" running in this browser tab (solo practice). `createServer(deliver)`
 * must return { receive(event, payload), close() } and call `deliver(event, payload)`
 * for everything it wants to tell the client.
 */
export function localTransport(createServer, onEvent, onStatus) {
  const server = createServer(onEvent);
  setTimeout(() => onStatus('connected'), 0);
  return {
    emit: (event, payload) => server.receive(event, payload),
    close: () => server.close(),
    id: () => 'you',
  };
}
