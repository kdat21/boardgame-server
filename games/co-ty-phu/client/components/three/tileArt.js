// Canvas artwork for buyable tiles (cities and beaches).
//
// Layout, top to bottom:
//   header (2/3)  pavement per colour group (sand and sea for beaches). The tile name sits on a
//                 plate at its bottom; the space above it stays free for the owner's buildings.
//   footer (1/3)  empty until somebody owns the tile, then the rent a visitor has to pay.
import { GROUPS, TILE, money } from '@games/co-ty-phu-engine';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const PARCHMENT = '#f3ead6';

export const HEADER_RATIO = 2 / 3;
export const NAME_PLATE_RATIO = 0.28; // share of the header kept for the name, printed on the pavement

// --- colour + random helpers -----------------------------------------------------
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
function mix(a, b, t) {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}
const shade = (hex, amount) => (amount >= 0 ? mix(hex, '#ffffff', amount) : mix(hex, '#000000', -amount));

/** Deterministic random numbers, so a tile repaints identically every time. */
function seeded(seed) {
  let a = (seed + 1) * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- pavements -----------------------------------------------------------------
// One style per colour group, tinted with the group's colour.
export const PAVEMENT_STYLE = {
  brown: 'running',
  pink: 'herringbone',
  green: 'square',
  blue: 'diamond',
  purple: 'cobble',
  red: 'basket',
  gold: 'hex',
  navy: 'flagstone',
};

function paintPavement(ctx, style, w, h, tint, rand) {
  // Light tones, so the pavement stays quiet behind the name and the buildings.
  const base = mix(tint, '#ece6da', 0.74);
  const joint = shade(base, -0.13);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = joint;
  ctx.fillRect(0, 0, w, h);

  const cell = (x, y, cw, ch, r = 4) => {
    ctx.fillStyle = shade(base, (rand() - 0.5) * 0.08);
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, cw - 4, ch - 4, r);
    ctx.fill();
  };
  const bond = (bw, bh, span, jitter = 0) => {
    for (let r = 0, y = -span; y < span; r++, y += bh) {
      for (let x = -span - (r % 2) * (bw / 2); x < span; x += bw) cell(x, y, bw + (jitter ? (rand() - 0.5) * jitter : 0), bh);
    }
  };
  const rotated = (angle, draw) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    draw(Math.hypot(w, h) / 2 + 40);
    ctx.restore();
  };

  switch (style) {
    case 'running':
      bond(64, 26, Math.max(w, h));
      break;
    case 'herringbone':
      rotated(Math.PI / 4, (span) => bond(54, 20, span));
      break;
    case 'square':
      for (let y = 0; y < h; y += 46) for (let x = 0; x < w; x += 46) cell(x, y, 46, 46, 3);
      break;
    case 'diamond':
      rotated(Math.PI / 4, (span) => {
        for (let y = -span; y < span; y += 44) for (let x = -span; x < span; x += 44) cell(x, y, 44, 44, 3);
      });
      break;
    case 'cobble':
      for (let r = 0, y = 0; y < h + 20; r++, y += 19) {
        for (let x = -10 + (r % 2) * 11; x < w + 20; x += 22) {
          ctx.fillStyle = shade(base, (rand() - 0.5) * 0.1);
          ctx.beginPath();
          ctx.ellipse(x, y, 10.5, 9.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'basket': {
      const block = 60;
      const bar = block / 3;
      for (let j = 0; j * block < h; j++) {
        for (let i = 0; i * block < w; i++) {
          for (let k = 0; k < 3; k++) {
            if ((i + j) % 2 === 0) cell(i * block, j * block + k * bar, block, bar, 3);
            else cell(i * block + k * bar, j * block, bar, block, 3);
          }
        }
      }
      break;
    }
    case 'hex': {
      const r = 22;
      const dx = r * Math.sqrt(3);
      for (let row = 0, y = 0; y < h + r * 2; row++, y += r * 1.5) {
        for (let x = (row % 2) * (dx / 2) - dx; x < w + dx; x += dx) {
          ctx.fillStyle = shade(base, (rand() - 0.5) * 0.08);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = Math.PI / 6 + (k * Math.PI) / 3;
            const px = x + (r - 2.5) * Math.cos(ang);
            const py = y + (r - 2.5) * Math.sin(ang);
            if (k) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          }
          ctx.fill();
        }
      }
      break;
    }
    default: // flagstone: big irregular slabs
      for (let y = 0, row = 0; y < h; row++) {
        const rowH = 44 + rand() * 26;
        for (let x = -rand() * 40; x < w; ) {
          const cw = 60 + rand() * 50;
          cell(x, y, cw, rowH, 8);
          x += cw;
        }
        y += rowH;
      }
  }
  ctx.restore();
}

/**
 * Beach tile: open sea along the header, a foamy shoreline, and sand below it that runs on
 * through the name and the footer. `shore` is where the water ends.
 */
function paintBeach(ctx, w, h, shore, rand) {
  // sand
  const sand = ctx.createLinearGradient(0, shore, 0, h);
  sand.addColorStop(0, '#efd9a2');
  sand.addColorStop(1, '#f7ebc6');
  ctx.fillStyle = sand;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(150, 110, 55, ${0.1 + rand() * 0.2})`;
    ctx.fillRect(rand() * w, shore + 10 + rand() * (h - shore - 10), 2 + rand() * 2, 2 + rand() * 2);
  }

  const edge = (offset, amp, phase) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= w; x += 5) ctx.lineTo(x, shore + offset + Math.sin(x / 24 + phase) * amp);
    ctx.lineTo(w, 0);
    ctx.closePath();
  };
  // wet sand, foam, then the sea itself
  edge(16, 6, 1.3);
  ctx.fillStyle = '#d8bf86';
  ctx.fill();
  edge(7, 6, 0.6);
  ctx.fillStyle = '#fbfbf2';
  ctx.fill();
  const sea = ctx.createLinearGradient(0, 0, 0, shore);
  sea.addColorStop(0, '#1f9ec4');
  sea.addColorStop(0.7, '#4fc3dd');
  sea.addColorStop(1, '#8fe0ea');
  edge(0, 6, 0);
  ctx.fillStyle = sea;
  ctx.fill();

  // ripples and glints
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const y = shore * (0.12 + i * 0.17) + Math.sin(x / 20 + i * 1.7) * 4;
      if (x) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(rand() * w, rand() * shore * 0.9, 8 + rand() * 10, 2);
  }
  // a few shells on the sand
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#f4b8a8' : '#fff7ed';
    ctx.beginPath();
    ctx.ellipse(rand() * w, shore + 36 + rand() * (h - shore - 50), 5, 3.5, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function fitName(ctx, text, maxW, maxH) {
  const words = text.split(' ');
  for (let size = 46; size >= 20; size -= 2) {
    ctx.font = `bold ${size}px ${FONT}`;
    const lines = [''];
    for (const word of words) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(next).width <= maxW || !lines[lines.length - 1]) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    if (lines.length <= 2 && lines.length * size * 1.1 <= maxH) return { lines, size };
  }
  return { lines: [text], size: 20 };
}

export function paintPropertyFace(ctx, tile, owner, fee, FW, FH) {
  const hh = FH * HEADER_RATIO;
  const rand = seeded(tile.index);
  ctx.clearRect(0, 0, FW, FH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const beach = tile.type === TILE.BEACH;
  // header background
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FW, hh);
  ctx.clip();
  if (!beach) {
    paintPavement(ctx, PAVEMENT_STYLE[tile.group] ?? 'running', FW, hh, GROUPS[tile.group].color, rand);
  }
  ctx.restore();
  if (beach) paintBeach(ctx, FW, FH, hh * 0.78, rand);

  // name, printed straight onto the pavement
  const strip = hh * NAME_PLATE_RATIO;
  const { lines, size } = fitName(ctx, tile.name, FW - 24, strip);
  ctx.lineJoin = 'round';
  lines.forEach((line, i) => {
    const y = hh - strip / 2 + (i - (lines.length - 1) / 2) * size * 1.08;
    ctx.lineWidth = size * 0.24;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeText(line, FW / 2, y);
    ctx.fillStyle = '#2b2418';
    ctx.fillText(line, FW / 2, y);
  });

  // footer: blank until owned, then the rent
  if (!beach) {
    ctx.fillStyle = PARCHMENT;
    ctx.fillRect(0, hh, FW, FH - hh);
  }
  if (owner && tile.blackout > 0) {
    // Power cut: no rent until the owner has passed the start tile enough times.
    ctx.fillStyle = 'rgba(20, 16, 30, 0.82)';
    ctx.fillRect(0, hh, FW, FH - hh);
    ctx.fillStyle = '#fde047';
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText('⚡ MẤT ĐIỆN', FW / 2, hh + (FH - hh) * 0.4);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(`còn ${tile.blackout} lần qua Cảng`, FW / 2, hh + (FH - hh) * 0.72);
  } else if (owner) {
    ctx.globalAlpha = beach ? 0.16 : 0.22;
    ctx.fillStyle = owner.color;
    ctx.fillRect(0, hh, FW, FH - hh);
    ctx.globalAlpha = 1;

    const cy = hh + (FH - hh) * 0.5;
    ctx.font = `bold 44px ${FONT}`;
    const text = money(fee);
    const w = ctx.measureText(text).width + 44;
    ctx.fillStyle = owner.color;
    ctx.beginPath();
    ctx.roundRect(FW / 2 - w / 2, cy - 22, w, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, FW / 2, cy + 5);

  }
}
