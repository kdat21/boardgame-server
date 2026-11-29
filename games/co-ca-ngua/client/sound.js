// Small synthesised sounds (no audio files): dice rattle, hoof steps, a kick, a win.
import { useNgua } from './store.js';

let ctx = null;
function audio() {
  if (useNgua.getState().muted || typeof window === 'undefined') return null;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, { at = 0, dur = 0.08, type = 'sine', gain = 0.12, slide = 0 } = {}) {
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

function noise({ at = 0, dur = 0.05, gain = 0.15, freq = 2000 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  roll: () => {
    for (let i = 0; i < 7; i++) noise({ at: i * 0.07 + Math.random() * 0.03, dur: 0.04, freq: 1800 + Math.random() * 1500, gain: 0.18 });
  },
  step: () => tone(520 + Math.random() * 60, { dur: 0.05, type: 'triangle', gain: 0.07 }),
  kick: () => {
    tone(220, { dur: 0.25, type: 'sawtooth', gain: 0.12, slide: -150 });
    noise({ dur: 0.12, freq: 600, gain: 0.25 });
  },
  home: () => [660, 880].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.12, type: 'triangle', gain: 0.1 })),
  turn: () => tone(740, { dur: 0.12, type: 'sine', gain: 0.08 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.14, dur: 0.3, type: 'triangle', gain: 0.12 })),
};
