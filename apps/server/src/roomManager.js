// Rooms, seats and reconnection — everything that is the same for any board game.
//
// Identity: each browser tab sends a private `clientId` with JOIN_ROOM. The
// server maps it to a public `playerId` that appears in game state, so a
// player who reloads or loses signal gets their seat back, and nobody can
// take a seat by copying an id they saw in the state.

import { randomUUID } from 'node:crypto';
import { getGame } from './games/index.js';

const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export class RoomManager {
  constructor(io, config) {
    this.io = io;
    this.config = config;
    this.rooms = new Map();
  }

  /** People currently connected and seated, across all rooms. */
  get userCount() {
    let count = 0;
    for (const room of this.rooms.values()) for (const seat of room.seats.values()) if (seat.socket) count++;
    return count;
  }

  stats() {
    return {
      users: this.userCount,
      maxUsers: this.config.maxUsers,
      rooms: [...this.rooms.values()].map((room) => ({
        id: room.id,
        game: room.gameId,
        phase: room.game.getPhase(),
        players: room.seats.size,
        connected: [...room.seats.values()].filter((s) => s.socket).length,
      })),
    };
  }

  attach(socket) {
    socket.on('JOIN_ROOM', (payload) => this.safely(socket, () => this.join(socket, payload ?? {})));
    socket.on('LEAVE_ROOM', () => this.safely(socket, () => this.leave(socket, true)));
    socket.on('disconnect', () => this.safely(socket, () => this.leave(socket, false)));
    // Everything else is a game move: hand it to the room's game.
    socket.onAny((event, payload) => {
      if (event === 'JOIN_ROOM' || event === 'LEAVE_ROOM') return;
      const { room, seat } = this.locate(socket);
      if (!room) return;
      this.safely(socket, () => {
        room.game.handle(seat.playerId, event, payload && typeof payload === 'object' ? payload : {});
        this.scheduleCleanup(room);
      });
    });
  }

  /** A bad payload or a game bug must never take the server down. */
  safely(socket, fn) {
    try {
      fn();
    } catch (err) {
      console.error(`[error] socket ${socket.id}:`, err);
      socket.emit('ERROR', { code: 'internal', message: 'Lỗi máy chủ. Vui lòng thử lại.' });
    }
  }

  locate(socket) {
    const room = this.rooms.get(socket.data.roomId);
    const seat = room?.seats.get(socket.data.clientId);
    return seat?.socket === socket ? { room, seat } : {};
  }

  reject(socket, code, message) {
    socket.emit('ERROR', { code, message, fatal: true });
  }

  join(socket, payload) {
    const roomId = clean(payload.roomId, 24).toUpperCase();
    const name = clean(payload.name, 16);
    const clientId = clean(payload.clientId, 64) || socket.id;
    if (!roomId || !name) return this.reject(socket, 'bad_request', 'Cần nhập tên và mã phòng.');

    // One socket sits in one room: joining another vacates the old seat first.
    if (socket.data.roomId && socket.data.roomId !== roomId) this.leave(socket, true);

    let room = this.rooms.get(roomId);
    const wantedGame = clean(payload.game, 32);
    if (room && wantedGame && room.gameId !== wantedGame) {
      return this.reject(socket, 'wrong_game', 'Mã phòng này đang được dùng cho một trò chơi khác.');
    }
    const existing = room?.seats.get(clientId);

    if (existing) {
      // Returning player: hand the seat to this connection.
      if (existing.socket && existing.socket !== socket) {
        existing.socket.data.roomId = null;
        existing.socket.disconnect(true);
      }
      existing.socket = socket;
      room.game.setConnected(existing.playerId, true);
      this.seat(socket, room, clientId, existing);
      this.notice(room, `${existing.name} đã quay lại.`, 'good');
      return;
    }

    if (this.userCount >= this.config.maxUsers) {
      return this.reject(socket, 'server_full', `Máy chủ đã đủ ${this.config.maxUsers} người chơi. Hãy thử lại sau.`);
    }

    if (!room) {
      const gameId = wantedGame || this.config.defaultGame;
      const definition = getGame(gameId);
      if (!definition) return this.reject(socket, 'unknown_game', `Không có trò chơi "${gameId}".`);
      room = { id: roomId, gameId, seats: new Map(), cleanupTimer: null };
      room.game = definition.create({
        roomId,
        // `{ volatile: true }` lets Socket.IO drop a message a slow client is not ready for
        // (real-time games' snapshots: a newer one is coming anyway).
        broadcast: (event, data, opts) => (opts?.volatile ? this.io.to(roomId).volatile : this.io.to(roomId)).emit(event, data),
        // Private messages (a player's own hand, a peek at the deck) go to that seat only.
        sendTo: (playerId, event, data) => {
          for (const seat of room.seats.values()) if (seat.playerId === playerId) seat.socket?.emit(event, data);
        },
        timeScale: this.config.timeScale,
      });
      room.maxPlayers = definition.maxPlayers;
      this.rooms.set(roomId, room);
      console.log(`[room] ${roomId} created (${gameId})`);
    }

    if (room.game.getPhase() !== 'waiting') return this.reject(socket, 'in_progress', 'Phòng này đã bắt đầu chơi.');
    if (room.seats.size >= room.maxPlayers) return this.reject(socket, 'room_full', 'Phòng đã đủ người.');

    const seat = { playerId: randomUUID().slice(0, 8), name, socket };
    if (!room.game.addPlayer({ id: seat.playerId, name, color: clean(payload.color, 16), variant: clean(payload.variant, 24) })) {
      return this.reject(socket, 'room_full', 'Không thể vào phòng này.');
    }
    room.seats.set(clientId, seat);
    this.seat(socket, room, clientId, seat);
    this.notice(room, `${name} đã vào phòng.`);
    console.log(`[room] ${roomId}: ${name} joined (${room.seats.size}/${room.maxPlayers}, ${this.userCount} online)`);
  }

  /** Bind a socket to its seat and bring that player up to date. */
  seat(socket, room, clientId, seat) {
    socket.data.roomId = room.id;
    socket.data.clientId = clientId;
    socket.join(room.id);
    clearTimeout(room.cleanupTimer);
    const state = room.game.getState(seat.playerId); // also brings everyone else up to date
    socket.emit('JOIN_ROOM', { playerId: seat.playerId, roomId: room.id, game: room.gameId, state });
  }

  notice(room, message, tone = 'info') {
    this.io.to(room.id).emit('LOG', { message, tone });
  }

  /** `explicit` is a deliberate LEAVE_ROOM; otherwise the connection dropped and the seat is kept. */
  leave(socket, explicit) {
    const { room, seat } = this.locate(socket);
    socket.data.roomId = null;
    if (!room) return;
    socket.leave(room.id);
    seat.socket = null;

    if (room.game.getPhase() === 'waiting') {
      // Nothing at stake yet: free the seat for someone else.
      room.seats.delete(socket.data.clientId);
      room.game.removePlayer(seat.playerId);
      this.notice(room, `${seat.name} đã rời phòng.`);
    } else {
      room.game.setConnected(seat.playerId, false);
      this.notice(room, `${seat.name} ${explicit ? 'đã rời trận' : 'mất kết nối'} — máy sẽ đi thay.`, 'bad');
    }
    console.log(`[room] ${room.id}: ${seat.name} ${explicit ? 'left' : 'disconnected'} (${this.userCount} online)`);
    this.scheduleCleanup(room);
  }

  /** Delete rooms nobody is in, and finished games, after a grace period. */
  scheduleCleanup(room) {
    const anyoneHere = [...room.seats.values()].some((s) => s.socket);
    const phase = room.game.getPhase();
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;

    if (room.seats.size === 0) return this.destroy(room);
    if (anyoneHere && phase !== 'ended') return;
    const ttl = anyoneHere ? this.config.finishedRoomTtlMs : this.config.emptyRoomTtlMs;
    room.cleanupTimer = setTimeout(() => this.destroy(room), ttl);
    room.cleanupTimer.unref?.();
  }

  destroy(room) {
    if (this.rooms.get(room.id) !== room) return;
    clearTimeout(room.cleanupTimer);
    room.game.dispose();
    for (const seat of room.seats.values()) {
      if (!seat.socket) continue;
      seat.socket.data.roomId = null;
      seat.socket.leave(room.id);
    }
    this.rooms.delete(room.id);
    console.log(`[room] ${room.id} closed`);
  }

  closeAll() {
    for (const room of [...this.rooms.values()]) this.destroy(room);
  }
}
