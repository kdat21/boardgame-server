import { useMemo } from 'react';
import { create } from 'zustand';
import {
  ANIM,
  BOARD_SIZE,
  CORNERS,
  RULES,
  TILE,
  createTiles,
  isProperty,
} from '@games/co-ty-phu-engine';

let logSeq = 0;
let flightSeq = 0;
const moveTimers = {};

const initialGame = () => ({
  hostId: null,
  players: [],
  tiles: createTiles(),
  currentTurnPlayerId: null,
  dice: [1, 1],
  rollNonce: 0,
  doublesCount: 0,
  gamePhase: 'waiting', // waiting | rolling | moving | action_modal | select_tile | ended
  pendingAction: null,
  displayPositions: {}, // where each token is drawn (lags `position` while animating)
  moving: {},
  log: [],
  winner: null,
});

function normalizePlayers(raw, previous) {
  const list = Array.isArray(raw) ? raw : Object.values(raw || {});
  return list.map((p, i) => {
    const old = previous.find((o) => o.id === p.id) || {};
    return {
      name: `Player ${i + 1}`,
      avatar: null,
      cash: 0,
      color: '#94a3b8',
      position: 0,
      lostIslandTurns: 0,
      worldTourActive: false,
      ownedProperties: [],
      escapeCards: 0,
      bankrupt: false,
      ...old,
      ...p,
    };
  });
}

export const useGameStore = create((set, get) => ({
  // UI-only state, never touched by the server.
  hoveredTile: null,
  selectedTile: null, // the tile last clicked; keeps its landmark highlighted in the diorama
  flights: [], // money in transit: { id, from, to, amount }
  ...initialGame(),

  addFlight: (flight) => set((s) => ({ flights: [...s.flights, { id: ++flightSeq, ...flight }] })),
  removeFlight: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),

  setHoveredTile: (hoveredTile) => set({ hoveredTile }),
  setSelectedTile: (selectedTile) => set((s) => ({ selectedTile: s.selectedTile === selectedTile ? null : selectedTile })),

  /** Merge a full or partial server snapshot into local state. */
  applySnapshot: (snap) => {
    if (!snap || typeof snap !== 'object') return;
    const s = get();
    const next = {};

    for (const key of ['hostId', 'currentTurnPlayerId', 'doublesCount', 'gamePhase']) {
      if (snap[key] !== undefined) next[key] = snap[key];
    }
    if (snap.pendingAction !== undefined) next.pendingAction = snap.pendingAction;
    else if (snap.gamePhase && !['action_modal', 'select_tile'].includes(snap.gamePhase)) {
      next.pendingAction = null;
    }
    if (Array.isArray(snap.dice) && snap.dice.join() !== s.dice.join()) next.dice = snap.dice;

    if (snap.tiles) {
      const incoming = Array.isArray(snap.tiles) ? snap.tiles : Object.values(snap.tiles);
      const tiles = s.tiles.slice();
      incoming.forEach((t, i) => {
        const index = t.index ?? t.id ?? i;
        if (tiles[index]) tiles[index] = { ...tiles[index], ...t, index };
      });
      next.tiles = tiles;
    }

    if (snap.players) {
      next.players = normalizePlayers(snap.players, s.players);
      const displayPositions = { ...s.displayPositions };
      next.players.forEach((p) => {
        if (!s.moving[p.id]) displayPositions[p.id] = p.position;
      });
      next.displayPositions = displayPositions;
    }

    if (snap.winnerId && !s.winner) {
      next.winner = { winnerId: snap.winnerId, reason: snap.winReason || snap.reason };
    }
    set(next);
  },

  patchPlayer: (id, patch) =>
    set((s) => ({ players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

  patchTile: (index, patch) =>
    set((s) => ({ tiles: s.tiles.map((t) => (t.index === index ? { ...t, ...patch } : t)) })),

  setTiles: (fn) => set((s) => ({ tiles: s.tiles.map(fn) })),

  showRoll: (dice) => set((s) => ({ dice, rollNonce: s.rollNonce + 1 })),

  /** Walk a token tile-by-tile (or jump, for teleports) to its new position. */
  animateMove: ({ playerId, from, to, path, teleport }) => {
    if (to == null) return;
    const start = from ?? get().displayPositions[playerId] ?? 0;
    let steps = path;
    if (!steps?.length) {
      steps = [];
      if (teleport || start === to) steps.push(to);
      else for (let p = start; p !== to; ) steps.push((p = (p + 1) % BOARD_SIZE));
    }
    clearInterval(moveTimers[playerId]);

    const place = (pos) =>
      set((s) => ({ displayPositions: { ...s.displayPositions, [playerId]: pos } }));
    const finish = () => {
      clearInterval(moveTimers[playerId]);
      set((s) => ({
        moving: { ...s.moving, [playerId]: false },
        players: s.players.map((p) => (p.id === playerId ? { ...p, position: to } : p)),
      }));
    };

    set((s) => ({ moving: { ...s.moving, [playerId]: true } }));
    let i = 0;
    const tick = () => {
      place(steps[i++]);
      if (i >= steps.length) finish();
    };
    tick();
    if (i < steps.length) moveTimers[playerId] = setInterval(tick, ANIM.stepMs);
  },

  pushLog: (text, tone = 'info') =>
    set((s) => ({ log: [...s.log.slice(-49), { id: ++logSeq, text, tone }] })),

  setWinner: (winner) => set({ winner, gamePhase: 'ended', pendingAction: null }),

  resetGame: () => {
    Object.values(moveTimers).forEach(clearInterval);
    set(initialGame());
  },
}));

/**
 * The action the game is currently waiting on. Uses the server's
 * `pendingAction` when present, otherwise infers it from the phase and the
 * tile the active player is standing on.
 */
export function usePendingAction() {
  const pending = useGameStore((s) => s.pendingAction);
  const phase = useGameStore((s) => s.gamePhase);
  const turnId = useGameStore((s) => s.currentTurnPlayerId);
  const players = useGameStore((s) => s.players);
  const tiles = useGameStore((s) => s.tiles);

  const derived = useMemo(() => {
    if (pending) return { playerId: turnId, ...pending };
    const player = players.find((p) => p.id === turnId);
    if (!player) return null;
    const tile = tiles[player.position];

    if (phase === 'select_tile') {
      const type = player.position === CORNERS.CHAMPIONSHIP ? 'championship' : 'world_tour';
      return { type, playerId: turnId };
    }
    if (phase !== 'action_modal') return null;

    const base = { playerId: turnId, tileIndex: tile.index };
    if (player.lostIslandTurns > 0) return { ...base, type: 'island' };
    if (!isProperty(tile)) return null;
    if (!tile.ownerId) return { ...base, type: 'buy' };
    if (tile.ownerId === turnId) return tile.type === TILE.CITY ? { ...base, type: 'upgrade' } : null;
    return tile.type === TILE.CITY ? { ...base, type: 'buyout' } : null;
  }, [pending, phase, turnId, players, tiles]);

  // Servers that send no deadline get a local one, fixed when the action appears.
  const key = derived ? `${derived.type}:${derived.playerId}:${derived.tileIndex ?? ''}` : '';
  const localDeadline = useMemo(() => Date.now() + RULES.actionSeconds * 1000, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(
    () => (derived ? { ...derived, deadline: derived.deadline ?? localDeadline } : null),
    [derived, localDeadline],
  );
}
