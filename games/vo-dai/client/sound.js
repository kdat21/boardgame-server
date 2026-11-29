// Synthesised sounds (no audio files): punches, KOs, jumps, the countdown.
import { useVoDai } from './store.js';

let ctx = null;
function audio() {
  if (useVoDai.getState().muted || typeof window === 'undefined') return null;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, { at = 0, dur = 0.1, type = 'sine', gain = 0.1, slide = 0 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise({ at = 0, dur = 0.08, gain = 0.2, freq = 1200, q = 1 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t);
}

let lastSwing = 0;
export const sfx = {
  hit: (kb = 5) => {
    const heavy = Math.min(1, kb / 20);
    noise({ dur: 0.07 + heavy * 0.08, freq: 900 - heavy * 500, gain: 0.25 + heavy * 0.2 });
    tone(180 - heavy * 80, { dur: 0.12 + heavy * 0.1, type: 'square', gain: 0.07, slide: -60 });
  },
  block: () => tone(900, { dur: 0.08, type: 'triangle', gain: 0.07, slide: -300 }),
  swing: () => {
    const now = performance.now();
    if (now - lastSwing < 60) return;
    lastSwing = now;
    noise({ dur: 0.09, freq: 2600, gain: 0.05, q: 0.7 });
  },
  jump: () => tone(420, { dur: 0.1, type: 'sine', gain: 0.05, slide: 260 }),
  ko: () => {
    noise({ dur: 0.5, freq: 300, gain: 0.45, q: 0.5 });
    tone(110, { dur: 0.6, type: 'sawtooth', gain: 0.1, slide: -70 });
  },
  // A rising whoosh plus a chord that is different for each style's ultimate; the super one is louder and lower.
  ult: (kind, isSuper) => {
    const chords = { dragon: [392, 523, 659], tornado: [440, 554, 659], meteor: [196, 247, 294], lightning: [494, 622, 740], blade: [587, 740, 880], fireworks: [523, 659, 784] };
    const k = isSuper ? 0.5 : 1;
    noise({ dur: 0.45, freq: 900, gain: isSuper ? 0.3 : 0.18, q: 0.4 });
    (chords[kind] ?? chords.dragon).forEach((f, i) => tone(f * k * 2, { at: 0.05 + i * 0.06, dur: 0.45, type: 'sawtooth', gain: isSuper ? 0.07 : 0.05 }));
  },
  shockwave: () => {
    noise({ dur: 0.6, freq: 160, gain: 0.5, q: 0.4 });
    tone(70, { dur: 0.5, type: 'sine', gain: 0.25, slide: -30 });
  },
  bolt: () => {
    noise({ dur: 0.25, freq: 3200, gain: 0.3, q: 0.3 });
    tone(1800, { dur: 0.12, type: 'square', gain: 0.04, slide: -1500 });
  },
  stun: () => [1200, 900, 1300, 1000].forEach((f, i) => tone(f, { at: i * 0.04, dur: 0.05, type: 'square', gain: 0.035 })),
  counter: () => {
    tone(2400, { dur: 0.25, type: 'triangle', gain: 0.08, slide: -600 });
    tone(3600, { at: 0.02, dur: 0.18, type: 'sine', gain: 0.05 });
  },
  cut: () => {
    noise({ dur: 0.12, freq: 4200, gain: 0.25, q: 0.6 });
    tone(1600, { dur: 0.15, type: 'sawtooth', gain: 0.04, slide: -1200 });
  },
  plant: () => tone(300, { dur: 0.06, type: 'square', gain: 0.05 }),
  firecracker: () => {
    for (let i = 0; i < 6; i++) noise({ at: i * 0.045 + Math.random() * 0.02, dur: 0.05, freq: 1500 + Math.random() * 1500, gain: 0.3 });
  },
  burst: () => {
    tone(1400, { dur: 0.18, type: 'sine', gain: 0.04, slide: -900 }); // whistle
    noise({ at: 0.12, dur: 0.35, freq: 500, gain: 0.35, q: 0.5 }); // boom
    for (let i = 0; i < 4; i++) noise({ at: 0.2 + i * 0.05, dur: 0.04, freq: 3000, gain: 0.08 }); // crackle
  },
  ledge: () => tone(880, { dur: 0.08, type: 'triangle', gain: 0.06, slide: 200 }),
  grab: () => noise({ dur: 0.08, freq: 500, gain: 0.25, q: 1.2 }),
  throw: () => {
    noise({ dur: 0.25, freq: 900, gain: 0.2, q: 0.5 });
    tone(260, { dur: 0.25, type: 'triangle', gain: 0.06, slide: -120 });
  },
  item: () => [660, 990].forEach((f, i) => tone(f, { at: i * 0.08, dur: 0.12, type: 'triangle', gain: 0.08 })),
  shieldBreak: () => [880, 660, 440].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.12, type: 'square', gain: 0.06 })),
  countdown: () => [0, 1, 2].forEach((i) => tone(520, { at: i, dur: 0.15, type: 'square', gain: 0.06 })),
  go: () => tone(1040, { dur: 0.35, type: 'square', gain: 0.07 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.14, dur: 0.3, type: 'triangle', gain: 0.12 })),
};
