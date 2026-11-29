import { create } from 'zustand';

let seq = 0;
const initial = () => ({
  s: null, // the game state, straight from the server
  shown: null, // horse positions as drawn: lags `s.horses` while a horse walks
  walking: null, // { playerId, horse } currently animating
  dice: { values: [], nonce: 0, playerId: null }, // last roll; nonce bumps on every roll so dice tumble
  kicks: [], // recent captures for the "kicked home" effect: { id, playerId, horse, cell }
  selected: null, // my horse picked while choosing between several moves
  log: [],
  over: null, // GAME_OVER payload
  muted: (() => {
    try {
      return localStorage.getItem('co-ca-ngua:muted') === '1';
    } catch {
      return false;
    }
  })(),
});

export const useNgua = create((set) => ({
  ...initial(),
  setState: (s) => set((st) => ({ s, shown: st.walking ? st.shown : s.horses, selected: s.turn?.stage === 'move' ? st.selected : null })),
  setShown: (shown, walking = null) => set({ shown, walking }),
  rolled: (playerId, values) => set((st) => ({ dice: { values, nonce: st.dice.nonce + 1, playerId } })),
  addKick: (kick) => {
    const id = ++seq;
    set((st) => ({ kicks: [...st.kicks, { ...kick, id }].slice(-8) }));
    setTimeout(() => set((st) => ({ kicks: st.kicks.filter((k) => k.id !== id) })), 1400);
  },
  select: (selected) => set({ selected }),
  pushLog: (text, tone = 'info') => set((st) => ({ log: [...st.log.slice(-149), { id: ++seq, text, tone }] })),
  setOver: (over) => set({ over }),
  toggleMute: () =>
    set((st) => {
      try {
        localStorage.setItem('co-ca-ngua:muted', st.muted ? '0' : '1');
      } catch {
        /* storage unavailable */
      }
      return { muted: !st.muted };
    }),
  reset: () => set((st) => ({ ...initial(), muted: st.muted })),
}));
