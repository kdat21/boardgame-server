import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const num = (value, fallback) => (Number.isFinite(Number(value)) && value !== undefined ? Number(value) : fallback);

export const config = {
  port: num(process.env.PORT, 3001),
  /** Hard cap on people seated across all rooms at once. */
  maxUsers: num(process.env.MAX_USERS, 50),
  /** Game used when a client joins without naming one. */
  defaultGame: process.env.DEFAULT_GAME || 'co-ty-phu',
  /** Browser origins allowed to connect. "*" suits a private game among friends. */
  corsOrigin: process.env.CORS_ORIGIN || '*',
  /** A room whose players have all disconnected is deleted after this long. */
  emptyRoomTtlMs: num(process.env.EMPTY_ROOM_TTL_MS, 5 * 60 * 1000),
  /** A finished game's room is deleted after this long. */
  finishedRoomTtlMs: num(process.env.FINISHED_ROOM_TTL_MS, 10 * 60 * 1000),
  /** Built client to serve over HTTP, if it exists. Set CLIENT_DIST="" to disable. */
  clientDist: process.env.CLIENT_DIST ?? path.resolve(here, '../../web/dist'),
  /** Multiplies in-game delays; values below 1 fast-forward games (tests only). */
  timeScale: num(process.env.TIME_SCALE, 1),
};
