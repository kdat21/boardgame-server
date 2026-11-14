// Card faces for the 3D table, painted on canvases with the same design as the
// 2D cards: group colour band, icon, Vietnamese name. Textures are cached per
// card kind and shared by every mesh.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { CARDS, GROUPS } from '@games/phao-tet-engine';
import { ICONS } from './Card.jsx';

export const CARD_W = 0.9;
export const CARD_H = 1.3;
export const CARD_T = 0.014;

const PX_W = 256;
const PX_H = 370;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const cache = new Map();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrap(ctx, text, max) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width <= max || !lines.at(-1)) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

/** Draw a lucide icon (an SVG) onto the canvas once it has loaded. */
function drawIcon(ctx, texture, iconName, color, x, y, size) {
  const svg = renderToStaticMarkup(createElement(ICONS[iconName] ?? ICONS.Sparkles, { color, size, strokeWidth: 2 }));
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, x, y, size, size);
    texture.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function make(key, paint) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = PX_W;
  canvas.height = PX_H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  paint(canvas.getContext('2d'), texture);
  texture.needsUpdate = true;
  cache.set(key, texture);
  return texture;
}

export function backTexture() {
  return make('back', (ctx, texture) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, PX_W, PX_H);
    ctx.strokeStyle = '#a11717';
    ctx.lineWidth = 9;
    for (let i = -PX_H; i < PX_W + PX_H; i += 18) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + PX_H, PX_H);
      ctx.stroke();
    }
    ctx.strokeStyle = '#b98a2e';
    ctx.lineWidth = 10;
    roundRect(ctx, 5, 5, PX_W - 10, PX_H - 10, 18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 200, 66, 0.7)';
    ctx.lineWidth = 3;
    roundRect(ctx, 38, 54, PX_W - 76, PX_H - 108, 14);
    ctx.stroke();
    drawIcon(ctx, texture, 'Flame', '#f5c842', PX_W / 2 - 50, PX_H / 2 - 50, 100);
  });
}

export function cardTexture(kind) {
  if (!kind || !CARDS[kind]) return backTexture();
  return make(kind, (ctx, texture) => {
    const def = CARDS[kind];
    const color = GROUPS[def.group].color;
    const band = Math.round(PX_H * 0.44);
    ctx.fillStyle = '#f3ead6';
    ctx.fillRect(0, 0, PX_W, PX_H);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, PX_W, band);
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    roundRect(ctx, 7, 7, PX_W - 14, PX_H - 14, 16);
    ctx.stroke();

    ctx.fillStyle = '#2b2418';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 40;
    let lines;
    do {
      ctx.font = `bold ${size}px ${FONT}`;
      lines = wrap(ctx, def.name, PX_W - 36);
      size -= 3;
    } while (lines.length > 2 && size > 22);
    size += 3;
    const mid = band + (PX_H - band) * 0.42;
    lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, PX_W / 2, mid + (i - (Math.min(lines.length, 2) - 1) / 2) * size * 1.1));

    ctx.fillStyle = color;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(GROUPS[def.group].name.toUpperCase(), PX_W / 2, PX_H - 34);

    drawIcon(ctx, texture, def.icon, '#ffffff', PX_W / 2 - 56, band / 2 - 56, 112);
  });
}
