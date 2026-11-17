// Card faces as SVG, built from three layouts:
//   A  light card, dark torn artwork block      (turn, steal, deck, rescue)
//   B  dark card, two panels, orange title      (deadly, spirit, sacred, react)
//   C  clean card, round icon, big artwork      (food, peek, chaos)
// title and icon are the original ones; only the artwork, rules text and flavor are Pháo Tết.
// Pure string output, so it works in the browser (2D <img>, 3D canvas) and in Node.
import { CARDS, GROUPS } from '@games/phao-tet-engine';
import { artScene, motif } from './cardArt.js';

export const FACE_W = 512;
export const FACE_H = 740;
const FONT = "'Be Vietnam Pro','Segoe UI',system-ui,-apple-system,Roboto,sans-serif";
const EMOJI = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
const SET_NAME = 'EXPLODING KITTENS';

const TEMPLATE = {
  turn: 'A', steal: 'A', deck: 'A', rescue: 'A',
  deadly: 'B', spirit: 'B', sacred: 'B', react: 'B',
  food: 'C', peek: 'C', chaos: 'C',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// --- text measuring without a canvas (an estimate, kept slightly generous) ------------
function textWidth(text, size, bold = false) {
  let w = 0;
  for (const ch of text) {
    if ('iIl.,:;\'!|'.includes(ch)) w += 0.28;
    else if (ch === ' ') w += 0.27;
    else if ('tfjr()[]{}-·'.includes(ch)) w += 0.38;
    else if ('mwMW@'.includes(ch)) w += 0.88;
    else if (/[A-ZÀ-Ỹ]/.test(ch)) w += 0.68;
    else if (/[0-9]/.test(ch)) w += 0.58;
    else w += 0.55;
  }
  return w * size * (bold ? 1.06 : 1.0) * 1.03;
}

function wrap(text, size, maxW, bold = false) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (!line || textWidth(next, size, bold) <= maxW) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size (within [min, max]) at which `text` fits the box. */
function fitBlock(text, maxW, maxH, max, min, bold = false, lh = 1.25) {
  for (let size = max; size >= min; size -= 1) {
    const lines = wrap(text, size, maxW, bold);
    if (lines.length * size * lh <= maxH) return { size, lines, lh };
  }
  return { size: min, lines: wrap(text, min, maxW, bold), lh };
}

function fitLine(text, maxW, max, min, bold = true) {
  let size = max;
  while (size > min && textWidth(text, size, bold) > maxW) size -= 1;
  return size;
}

function paragraph(block, x, top, anchor, fill, extra = '') {
  const { size, lines, lh } = block;
  return lines
    .map(
      (line, i) =>
        `<text x="${x}" y="${Math.round(top + size * 0.9 + i * size * lh)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" fill="${fill}" ${extra}>${esc(line)}</text>`,
    )
    .join('');
}

/** Rules text centred vertically in a box, with { } braces either side. */
function rulesBlock(text, box, colors) {
  const { x, y, w, h } = box;
  const inner = w - 110;
  const blk = fitBlock(text, inner, h - 12, 22, 13, false, 1.24);
  const height = blk.lines.length * blk.size * blk.lh;
  const top = y + (h - height) / 2;
  const brace = (ch, bx) =>
    `<text x="${bx}" y="${y + h / 2 + 34}" text-anchor="middle" font-family="${FONT}" font-weight="300" font-size="${Math.min(110, h * 0.85)}" fill="${colors.brace}">${ch}</text>`;
  return (
    brace('{', x + 22) +
    brace('}', x + w - 22) +
    paragraph(blk, x + w / 2, top, 'middle', colors.text, `font-weight="600"`)
  );
}

function emojiAt(emoji, cx, cy, size) {
  const fs = emoji.length > 3 ? size * 0.5 : size * 0.64;
  return `<text x="${cx}" y="${cy + fs * 0.35}" text-anchor="middle" font-family="${EMOJI}" font-size="${fs}">${emoji}</text>`;
}

function art(kind, x, y, w, h, rx, uid) {
  return (
    `<clipPath id="cl${uid}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/></clipPath>` +
    `<g clip-path="url(#cl${uid})"><g transform="translate(${x},${y})">${artScene(kind, w, h, uid)}</g></g>`
  );
}

function caption(text, x, y, w) {
  if (!text) return '';
  const size = fitLine(text, w - 28, 18, 12, false);
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="32" fill="rgba(0,0,0,.5)"/>` +
    `<text x="${x + w / 2}" y="${y + 22}" text-anchor="middle" font-family="${FONT}" font-style="italic" font-size="${size}" fill="#fff">${esc(text)}</text>`
  );
}

function vertical(text, x, y, fill, size = 15) {
  return `<text transform="translate(${x},${y}) rotate(-90)" font-family="${FONT}" font-size="${size}" letter-spacing="2.5" fill="${fill}">${text}</text>`;
}

/** Text turned upside down, reading right to left, so its right edge is at (x, y). */
function flipped(text, x, y, size, fill, extra = '') {
  return `<text transform="translate(${x},${y}) rotate(180)" font-family="${FONT}" font-weight="800" font-size="${size}" fill="${fill}" ${extra}>${esc(text)}</text>`;
}

// --- layout A -------------------------------------------------------------------------
function layoutA(def, kind, accent) {
  const ts = fitLine(def.title, 340, 44, 22);
  const flavor = fitBlock(def.flavor, 342, 44, 18, 13, false, 1.2);
  const rough =
    `<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="13" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  return (
    `<defs>${rough}<linearGradient id="blob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1c1c"/><stop offset="1" stop-color="#3a3a3a"/></linearGradient></defs>` +
    `<rect width="${FACE_W}" height="${FACE_H}" fill="#f2f0ea"/>` +
    `<rect x="20" y="20" width="472" height="700" rx="36" fill="none" stroke="#161616" stroke-width="9"/>` +
    `<rect x="40" y="36" width="76" height="76" rx="15" fill="#fff" stroke="${accent}" stroke-width="4"/>${emojiAt(def.emoji, 78, 74, 76)}` +
    `<text x="132" y="${70}" font-family="${FONT}" font-weight="800" font-size="${ts}" fill="#161616">${esc(def.title)}</text>` +
    paragraph(flavor, 132, 106, 'start', '#7a766c', 'font-style="italic"') +
    `<rect x="40" y="172" width="432" height="478" rx="26" fill="url(#blob)" filter="url(#rough)"/>` +
    art(kind, 62, 192, 388, 296, 18, 'a') +
    rulesBlock(def.text, { x: 56, y: 498, w: 400, h: 140 }, { brace: 'rgba(255,255,255,.75)', text: '#ffffff' }) +
    vertical(SET_NAME, 38, 702, '#8a867a') +
    flipped(def.title, 392, 664, fitLine(def.title, 290, 30, 16), '#161616') +
    `<g transform="rotate(180 430 688)"><rect x="404" y="662" width="52" height="52" rx="11" fill="#fff" stroke="${accent}" stroke-width="3"/>${emojiAt(def.emoji, 430, 688, 52)}</g>`
  );
}

// --- layout B -------------------------------------------------------------------------
function layoutB(def, kind, accent) {
  const ts = fitLine(def.title, 350, 46, 22);
  return (
    `<defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient>` +
    `<radialGradient id="red" cx="50%" cy="30%" r="85%"><stop offset="0" stop-color="#c5463a"/><stop offset="1" stop-color="#5f130e"/></radialGradient>` +
    `<clipPath id="cardB"><rect x="24" y="26" width="464" height="688" rx="36"/></clipPath></defs>` +
    `<rect width="${FACE_W}" height="${FACE_H}" fill="#e8e9e4"/>` +
    `<g clip-path="url(#cardB)"><rect x="24" y="26" width="464" height="688" fill="#141b17"/>` +
    `<rect x="38" y="40" width="74" height="74" rx="14" fill="#0e1411" stroke="${accent}" stroke-width="3"/>${emojiAt(def.emoji, 75, 77, 74)}` +
    `<text x="300" y="${80}" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="${ts}" fill="url(#tg)">${esc(def.title)}</text>` +
    art(kind, 24, 130, 464, 322, 0, 'b') +
    caption(def.flavor, 24, 420, 464) +
    `<rect x="24" y="452" width="464" height="200" fill="url(#red)"/>` +
    `<path d="M24,452H488" stroke="#141b17" stroke-width="6"/>` +
    rulesBlock(def.text, { x: 44, y: 460, w: 424, h: 184 }, { brace: 'rgba(255,255,255,.8)', text: '#ffffff' }) +
    vertical(SET_NAME, 48, 702, '#7a857d', 14) +
    flipped(def.title, 400, 676, fitLine(def.title, 320, 34, 16), 'url(#tg)', 'letter-spacing=".5"') +
    `<g transform="rotate(180 440 684)"><rect x="414" y="658" width="52" height="52" rx="11" fill="#0e1411" stroke="${accent}" stroke-width="3"/>${emojiAt(def.emoji, 440, 684, 52)}</g></g>`
  );
}

// --- layout C -------------------------------------------------------------------------
function layoutC(def, kind, accent) {
  const ts = fitLine(def.title, 330, 46, 22);
  return (
    `<rect width="${FACE_W}" height="${FACE_H}" fill="#f4f4f1"/>` +
    `<rect x="24" y="24" width="464" height="692" rx="40" fill="#f9f9f7" stroke="#cfcfc8" stroke-width="6"/>` +
    `<circle cx="90" cy="96" r="47" fill="#fff" stroke="#151515" stroke-width="5"/>${emojiAt(def.emoji, 90, 96, 82)}` +
    `<text x="152" y="88" font-family="${FONT}" font-weight="800" font-size="${ts}" fill="#1a1a1a">${esc(def.title)}</text>` +
    art(kind, 44, 160, 424, 316, 24, 'c') +
    `<rect x="44" y="160" width="424" height="316" rx="24" fill="none" stroke="#d4d4cc" stroke-width="3"/>` +
    caption(def.flavor, 44, 444, 424) +
    rulesBlock(def.text, { x: 44, y: 488, w: 424, h: 148 }, { brace: '#b4b4ac', text: '#3d3d38' }) +
    vertical(SET_NAME, 42, 702, '#a3a39a') +
    flipped(def.title, 372, 676, fitLine(def.title, 290, 32, 16), '#1a1a1a') +
    `<circle cx="428" cy="666" r="36" fill="#fff" stroke="#151515" stroke-width="5"/><g transform="rotate(180 428 666)">${emojiAt(def.emoji, 428, 666, 62)}</g>`
  );
}

const cache = new Map();

/** The full SVG markup of a card face. */
export function cardSvg(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const def = CARDS[kind];
  if (!def) return backSvg();
  const accent = GROUPS[def.group]?.color ?? '#475569';
  const layout = { A: layoutA, B: layoutB, C: layoutC }[TEMPLATE[def.group] ?? 'C'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE_W} ${FACE_H}" width="${FACE_W}" height="${FACE_H}">${layout(def, kind, accent)}</svg>`;
  cache.set(kind, svg);
  return svg;
}

/** The back: a red envelope pattern with a lantern and firecracker. */
export function backSvg() {
  if (cache.has('back')) return cache.get('back');
  let lattice = '';
  for (let i = -FACE_H; i < FACE_W + FACE_H; i += 34) {
    lattice += `<path d="M${i},0L${i + FACE_H},${FACE_H}M${i + FACE_H},0L${i},${FACE_H}" />`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE_W} ${FACE_H}" width="${FACE_W}" height="${FACE_H}">` +
    `<defs><radialGradient id="bk" cx="50%" cy="45%" r="80%"><stop offset="0" stop-color="#d42626"/><stop offset="1" stop-color="#8f1414"/></radialGradient></defs>` +
    `<rect width="${FACE_W}" height="${FACE_H}" fill="url(#bk)"/>` +
    `<g stroke="#f5c842" stroke-width="2" opacity=".16">${lattice}</g>` +
    `<rect x="18" y="18" width="476" height="704" rx="30" fill="none" stroke="#f5c842" stroke-width="9"/>` +
    `<rect x="40" y="40" width="432" height="660" rx="20" fill="none" stroke="#f5c842" stroke-width="3" opacity=".75"/>` +
    `<circle cx="256" cy="370" r="150" fill="#a11717" stroke="#f5c842" stroke-width="6"/><circle cx="256" cy="370" r="132" fill="none" stroke="#f5c842" stroke-width="2" opacity=".7"/>` +
    `<g transform="translate(206,352) rotate(-8) scale(1.7)">${motif('lantern', '#e11d1d')}</g>` +
    `<g transform="translate(322,398) rotate(24) scale(1.5)">${motif('cracker', '#fbbf24')}</g>` +
    `<text x="256" y="112" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="38" letter-spacing="4" fill="#f5c842">EXPLODING KITTENS</text>` +
    `<text x="256" y="660" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="38" letter-spacing="4" fill="#f5c842" transform="rotate(180 256 650)">EXPLODING KITTENS</text>` +
    `</svg>`;
  cache.set('back', svg);
  return svg;
}

const urls = new Map();
const toUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function faceUrl(kind) {
  if (!urls.has(kind)) urls.set(kind, toUrl(cardSvg(kind)));
  return urls.get(kind);
}

export function backUrl() {
  if (!urls.has('back')) urls.set('back', toUrl(backSvg()));
  return urls.get('back');
}
