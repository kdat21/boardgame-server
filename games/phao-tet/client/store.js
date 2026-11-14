import { create } from 'zustand';

let seq = 0;
const initial = () => ({
  view: null, // this player's view of the game, straight from the server
  log: [],
  peeks: [], // cards someone let us see, shown one dialog at a time
  boom: null,
  nope: null,
  selected: [], // card ids picked in the hand
  dialog: null, // a card waiting for its target / options
  flights: [], // cards moving between deck, hands and piles: { id, from, to, card, reveal, delay }
  dragging: false, // a card from the hand is being dragged
});

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const usePhao = create((set) => ({
  ...initial(),
  setView: (view) =>
    set((s) => {
      const ids = new Set((view.hand ?? []).map((c) => c.id));
      return { view, selected: s.selected.filter((id) => ids.has(id)) };
    }),
  pushLog: (text, tone = 'info') => set((s) => ({ log: [...s.log.slice(-149), { id: ++seq, text, tone }] })),
  addPeek: (peek) => set((s) => ({ peeks: [...s.peeks, { ...peek, key: ++seq }] })),
  closePeek: () => set((s) => ({ peeks: s.peeks.slice(1) })),
  flashBoom: (playerId) => set({ boom: { playerId, key: ++seq } }),
  flashNope: (playerId, nopes) => set({ nope: { playerId, nopes, key: ++seq } }),
  toggle: (id) => set((s) => ({ selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id] })),
  clearSelection: () => set({ selected: [] }),
  openDialog: (dialog) => set({ dialog }),
  closeDialog: () => set({ dialog: null }),
  addFlights: (list) => {
    if (reducedMotion() || document.hidden) return;
    set((s) => ({ flights: [...s.flights, ...list.map((f) => ({ ...f, id: ++seq }))].slice(-16) }));
  },
  endFlight: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),
  setDragging: (dragging) => set({ dragging }),
  reset: () => set(initial()),
}));
