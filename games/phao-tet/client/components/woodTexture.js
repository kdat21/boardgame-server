// A brown wood-grain texture for the table top, painted once on a canvas.
import * as THREE from 'three';

let texture;

export function woodTexture() {
  if (texture) return texture;
  const W = 1024;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  let seed = 11;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };

  // Planks running left to right, each with its own tone.
  const planks = 8;
  const ph = H / planks;
  for (let p = 0; p < planks; p++) {
    const l = 30 + rnd() * 6;
    ctx.fillStyle = `hsl(${24 + rnd() * 5} 48% ${l}%)`;
    ctx.fillRect(0, p * ph, W, ph);
    for (let g = 0; g < 70; g++) {
      const y = p * ph + rnd() * ph;
      const amp = 1 + rnd() * 3;
      const f = 0.004 + rnd() * 0.01;
      ctx.strokeStyle = `hsla(${20 + rnd() * 6} 45% ${rnd() > 0.5 ? l - 9 : l + 7}% / ${0.12 + rnd() * 0.2})`;
      ctx.lineWidth = 0.6 + rnd() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const yy = y + Math.sin(x * f + g) * amp;
        if (x) ctx.lineTo(x, yy);
        else ctx.moveTo(x, yy);
      }
      ctx.stroke();
    }
    // a knot now and then
    if (rnd() > 0.6) {
      const kx = rnd() * W;
      const ky = p * ph + ph / 2;
      for (let r = 4; r < 22; r += 4) {
        ctx.strokeStyle = `hsla(20 45% 20% / ${0.35 - r / 90})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 2.4, r * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(30, 14, 6, .55)';
    ctx.fillRect(0, p * ph, W, 2);
  }
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
