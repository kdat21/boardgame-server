import { create } from 'zustand';

// UI state only (React re-renders on it). The fast-changing fight state — snapshots,
// prediction, effects — lives in ./net.js and is read every frame by the 3D scene.
let seq = 0;
const initial = () => ({
  s: null, // room state from the server: players, settings, phase, result
  log: [],
  banner: null, // { text, key } shown briefly: "KO!", "ĐÁNH!"
  ult: null, // { name, color, super, key }: the ultimate's name and a flash in the user's colour
  muted: (() => {
    try {
      return localStorage.getItem('vo-dai:muted') === '1';
    } catch {
      return false;
    }
  })(),
});

export const useVoDai = create((set) => ({
  ...initial(),
  setRoom: (s) => set({ s }),
  pushLog: (text, tone = 'info') => set((st) => ({ log: [...st.log.slice(-149), { id: ++seq, text, tone }] })),
  flash: (text) => set({ banner: { text, key: ++seq } }),
  ultimate: (u) => set({ ult: { ...u, key: ++seq } }),
  toggleMute: () =>
    set((st) => {
      try {
        localStorage.setItem('vo-dai:muted', st.muted ? '0' : '1');
      } catch {
        /* storage unavailable */
      }
      return { muted: !st.muted };
    }),
  reset: () => set((st) => ({ ...initial(), muted: st.muted })),
}));
