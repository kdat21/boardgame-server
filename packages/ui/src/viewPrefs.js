// Whether games are shown on the 3D tabletop or the flat 2D layout. Shared by
// every game and remembered per browser.
import { create } from 'zustand';

const KEY = 'boardgames:view';

export function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export const webglAvailable = typeof document !== 'undefined' && supportsWebGL();

function saved() {
  if (!webglAvailable) return '2d';
  try {
    return localStorage.getItem(KEY) === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

export const useViewPrefs = create((set) => ({
  viewMode: saved(), // '2d' | '3d'
  cameraResetNonce: 0,
  setViewMode: (viewMode) => {
    try {
      localStorage.setItem(KEY, viewMode);
    } catch {
      /* storage unavailable */
    }
    set({ viewMode });
  },
  resetCamera: () => set((s) => ({ cameraResetNonce: s.cameraResetNonce + 1 })),
}));

/** True when the 3D tabletop should be shown. */
export const useIs3d = () => useViewPrefs((s) => s.viewMode === '3d') && webglAvailable;
