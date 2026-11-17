// Pháo Tết artwork: small vector motifs (firecrackers, lanterns, blossoms, food…)
// composed into one scene per card. Everything returns SVG markup strings, so the
// same art is used by the 2D cards and the 3D textures.

const GOLD = '#f5c842';
const GOLD2 = '#d4a017';
const RED = '#dc2626';
const DRED = '#991b1b';
const INK = '#2b1a12';

const n = (v) => Math.round(v * 10) / 10;

function starPath(points, r1, r2, rot = 0) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = rot + (Math.PI * i) / points - Math.PI / 2;
    pts.push(`${n(Math.cos(a) * r)},${n(Math.sin(a) * r)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Arc with an arrow head at its end, angles in degrees (clockwise from 3 o'clock). */
function arcArrow(r, a0, a1, color, w) {
  const rad = (d) => (d * Math.PI) / 180;
  const p = (d) => [Math.cos(rad(d)) * r, Math.sin(rad(d)) * r];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const t = rad(a1 + 90); // tangent at the end
  const tip = [x1 + Math.cos(t) * w * 1.5, y1 + Math.sin(t) * w * 1.5];
  const b1 = [x1 + Math.cos(t + Math.PI / 2) * w * 1.25, y1 + Math.sin(t + Math.PI / 2) * w * 1.25];
  const b2 = [x1 - Math.cos(t + Math.PI / 2) * w * 1.25, y1 - Math.sin(t + Math.PI / 2) * w * 1.25];
  return (
    `<path d="M${n(x0)},${n(y0)}A${r},${r} 0 ${large} 1 ${n(x1)},${n(y1)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>` +
    `<path d="M${n(tip[0])},${n(tip[1])}L${n(b1[0])},${n(b1[1])}L${n(b2[0])},${n(b2[1])}Z" fill="${color}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`
  );
}

const spark = (r = 10, c = GOLD) => `<path d="${starPath(8, r, r * 0.38)}" fill="${c}"/><circle r="${n(r * 0.28)}" fill="#fff"/>`;

const MOTIFS = {
  spark: (r = 1) => spark(14 * r),

  cracker: (c = RED) =>
    `<path d="M0,-34C3,-46 10,-48 15,-56" stroke="#e5d3a1" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `<rect x="-12" y="-34" width="24" height="68" rx="5" fill="${c}"/>` +
    `<rect x="-12" y="-34" width="24" height="9" rx="3" fill="${GOLD}"/><rect x="-12" y="25" width="24" height="9" rx="3" fill="${GOLD}"/>` +
    `<rect x="-6" y="-20" width="5" height="42" rx="2.5" fill="#fff" opacity=".25"/>` +
    `<path d="M-12,-6H12M-12,4H12" stroke="${GOLD}" stroke-width="2" opacity=".75"/>` +
    `<g transform="translate(15,-58)">${spark(10)}</g>`,

  burst: (c = '#fb923c') =>
    `<path d="${starPath(12, 56, 34)}" fill="${c}"/><path d="${starPath(12, 42, 24)}" fill="#fde047"/><path d="${starPath(10, 26, 14)}" fill="#fff7d6"/>`,

  firework: (c = GOLD) => {
    let s = '';
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      s += `<path d="M${n(Math.cos(a) * 14)},${n(Math.sin(a) * 14)}L${n(Math.cos(a) * 38)},${n(Math.sin(a) * 38)}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
      s += `<circle cx="${n(Math.cos(a) * 46)}" cy="${n(Math.sin(a) * 46)}" r="${i % 2 ? 4 : 5.5}" fill="${c}"/>`;
    }
    return `${s}<circle r="7" fill="#fff"/>`;
  },

  lantern: (c = RED) =>
    `<path d="M0,-52V-60" stroke="${GOLD2}" stroke-width="3"/>` +
    `<ellipse cy="-4" rx="34" ry="40" fill="${c}"/>` +
    `<path d="M0,-44C-16,-24 -16,16 0,36M0,-44C16,-24 16,16 0,36M-24,-38C-36,-10 -30,20 -18,32M24,-38C36,-10 30,20 18,32" stroke="rgba(0,0,0,.25)" stroke-width="2.5" fill="none"/>` +
    `<ellipse cx="-12" cy="-16" rx="7" ry="14" fill="#fff" opacity=".22"/>` +
    `<rect x="-17" y="-50" width="34" height="10" rx="3" fill="${GOLD2}"/><rect x="-17" y="34" width="34" height="10" rx="3" fill="${GOLD2}"/>` +
    `<path d="M0,44V64" stroke="${GOLD}" stroke-width="3"/><ellipse cy="66" rx="4" ry="9" fill="${GOLD}"/>`,

  blossom: (c = '#f9a8d4') => {
    let s = '';
    for (let i = 0; i < 5; i++) s += `<ellipse cy="-17" rx="11" ry="16" fill="${c}" transform="rotate(${i * 72})"/>`;
    return `${s}<circle r="7" fill="#facc15"/><circle r="3" fill="#b45309"/>`;
  },

  bucket: () =>
    `<path d="M-32,-18H32L25,34Q0,41 -25,34Z" fill="#9a6232"/>` +
    `<path d="M-14,-16V36M0,-16V38M14,-16V36" stroke="#6b3f1d" stroke-width="2"/>` +
    `<rect x="-30" y="-2" width="60" height="6" fill="${GOLD2}"/><rect x="-26" y="20" width="52" height="6" fill="${GOLD2}"/>` +
    `<path d="M-32,-18Q0,-70 32,-18" fill="none" stroke="#6b7280" stroke-width="4"/>` +
    `<ellipse cy="-18" rx="32" ry="8" fill="#38bdf8"/><ellipse cy="-19" rx="24" ry="4" fill="#bae6fd" opacity=".7"/>`,

  drops: () => {
    const d = (x, y, s) =>
      `<path transform="translate(${x},${y}) scale(${s})" d="M0,-14C9,-3 12,4 7,11C3,16 -3,16 -7,11C-12,4 -9,-3 0,-14Z" fill="#38bdf8"/>`;
    return d(-18, 4, 1) + d(10, -8, 0.8) + d(20, 16, 1.1) + d(-2, 22, 0.6);
  },

  nope: () =>
    `<circle r="44" fill="rgba(255,255,255,.18)"/><circle r="40" fill="none" stroke="#ef4444" stroke-width="12"/>` +
    `<path d="M-28,-28L28,28" stroke="#ef4444" stroke-width="12" stroke-linecap="round"/>`,

  envelope: () =>
    `<rect x="-34" y="-44" width="68" height="88" rx="6" fill="${RED}" stroke="${GOLD}" stroke-width="3"/>` +
    `<path d="M-34,-44L0,-8L34,-44" fill="${DRED}" stroke="${GOLD}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cy="4" r="13" fill="${GOLD}"/><path d="${starPath(5, 8, 3.4)}" fill="${RED}" transform="translate(0 4)"/>`,

  coin: () =>
    `<circle r="24" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3"/><circle r="19" fill="none" stroke="${GOLD2}" stroke-width="1.5"/>` +
    `<rect x="-6" y="-6" width="12" height="12" fill="#7c2d12"/>`,

  banhchung: () =>
    `<rect x="-40" y="-40" width="80" height="80" rx="9" fill="#2e8b57"/>` +
    `<path d="M-40,-40L40,40M40,-40L-40,40" stroke="#1f6b3f" stroke-width="2" opacity=".55"/>` +
    `<path d="M-13,-40V40M13,-40V40M-40,-13H40M-40,13H40" stroke="#e8d9a0" stroke-width="4.5"/>` +
    `<path d="M-40,-40H40V-30L0,-12L-40,-30Z" fill="#fff" opacity=".12"/>`,

  melon: () =>
    `<g transform="translate(0,-14)"><path d="M-52,0A52,52 0 0 0 52,0Z" fill="#15803d"/><path d="M-46,0A46,46 0 0 0 46,0Z" fill="#fef3c7"/>` +
    `<path d="M-41,0A41,41 0 0 0 41,0Z" fill="#ef4444"/>` +
    `<g fill="#111827"><ellipse cx="-22" cy="12" rx="3" ry="5" transform="rotate(-20 -22 12)"/><ellipse cx="-4" cy="20" rx="3" ry="5"/><ellipse cx="16" cy="14" rx="3" ry="5" transform="rotate(20 16 14)"/><ellipse cx="28" cy="4" rx="3" ry="5" transform="rotate(35 28 4)"/><ellipse cx="-30" cy="1" rx="3" ry="5" transform="rotate(-35 -30 1)"/></g></g>`,

  seeds: () => {
    let s = '<path d="M-48,8H48Q44,44 0,46Q-44,44 -48,8Z" fill="#f1f5f9"/><path d="M-48,8H48" stroke="#cbd5e1" stroke-width="3"/>';
    const spots = [[-32, 4], [-16, -8], [0, -14], [16, -8], [32, 4], [-24, 10], [-6, 4], [12, 6], [26, 12], [-38, 10], [2, -2]];
    spots.forEach(([x, y], i) => {
      s += `<ellipse cx="${x}" cy="${y}" rx="8" ry="5" fill="${i % 3 ? '#7f1d1d' : '#1c1917'}" transform="rotate(${(i * 37) % 60 - 30} ${x} ${y})"/>`;
      s += `<ellipse cx="${x - 2}" cy="${y - 1.5}" rx="3" ry="1.4" fill="#fff" opacity=".35"/>`;
    });
    return s;
  },

  candy: () =>
    `<path d="M-22,0L-46,-15V15Z" fill="#fbbf24"/><path d="M22,0L46,-15V15Z" fill="#fbbf24"/>` +
    `<circle r="24" fill="#f59e0b"/><path d="M-17,-17Q0,-4 17,-17M-22,0H22M-17,17Q0,4 17,17" stroke="#b45309" stroke-width="2.5" fill="none"/>` +
    `<g fill="#fff" opacity=".85"><circle cx="-10" cy="-8" r="2.2"/><circle cx="8" cy="-10" r="2.2"/><circle cx="-2" cy="6" r="2.2"/><circle cx="12" cy="8" r="2.2"/><circle cx="-14" cy="10" r="2.2"/></g>`,

  pickle: () => {
    const bulb = (x, y, s) =>
      `<g transform="translate(${x},${y}) scale(${s})"><path d="M-3,-34L-8,-52M3,-34L8,-52M0,-34V-56" stroke="#65a30d" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path d="M0,-34C16,-12 24,6 16,22C10,34 -10,34 -16,22C-24,6 -16,-12 0,-34Z" fill="#f8f1d7" stroke="#d6c58d" stroke-width="2"/><path d="M-8,-8C-12,2 -10,12 -6,18" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/></g>`;
    return bulb(-26, 12, 0.9) + bulb(26, 12, 0.9) + bulb(0, 20, 1.1);
  },

  fruits: () =>
    `<path d="M-48,26H48L34,46H-34Z" fill="#b45309"/><rect x="-52" y="20" width="104" height="9" rx="4" fill="${GOLD}"/>` +
    `<circle cx="-30" cy="2" r="19" fill="#fb923c"/><circle cx="2" cy="4" r="21" fill="#4ade80"/><circle cx="34" cy="2" r="18" fill="#f43f5e"/>` +
    `<circle cx="-14" cy="-24" r="17" fill="#facc15"/><path d="M12,-40Q40,-34 36,-4Q24,-18 10,-16Z" fill="#fde047" stroke="#ca8a04" stroke-width="2"/>` +
    `<path d="M-26,-6Q-22,-10 -16,-6" stroke="#fff" stroke-width="3" fill="none" opacity=".5"/><circle cx="2" cy="-4" r="3" fill="#166534"/>`,

  eye: () =>
    `<path d="M-52,0Q0,-46 52,0Q0,46 -52,0Z" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
    `<circle r="21" fill="#0ea5e9"/><circle r="10.5" fill="#0b1220"/><circle cx="-7" cy="-7" r="4.5" fill="#fff"/>` +
    `<path d="M-30,-26L-38,-40M0,-36V-52M30,-26L38,-40" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,

  crystal: () =>
    `<path d="M-30,34H30L24,48H-24Z" fill="${GOLD2}"/><ellipse cy="34" rx="30" ry="7" fill="${GOLD}"/>` +
    `<circle cy="-4" r="38" fill="url(#crystal)"/><ellipse cx="-13" cy="-18" rx="9" ry="14" fill="#fff" opacity=".4" transform="rotate(30 -13 -18)"/>` +
    `<g transform="translate(6 2)">${spark(10, '#fde68a')}</g>`,

  cycle: (c = '#fde047') => arcArrow(34, 200, 340, c, 11) + arcArrow(34, 20, 160, c, 11),

  cards: () => {
    const card = (rot, x) =>
      `<g transform="translate(${x},0) rotate(${rot})"><rect x="-22" y="-32" width="44" height="64" rx="6" fill="#b91c1c" stroke="${GOLD}" stroke-width="3"/>` +
      `<rect x="-15" y="-25" width="30" height="50" rx="4" fill="none" stroke="${GOLD}" stroke-width="1.5" opacity=".7"/><g transform="scale(.55)">${spark(14)}</g></g>`;
    return card(-22, -26) + card(22, 26) + card(0, 0);
  },

  gift: () =>
    `<rect x="-38" y="-6" width="76" height="46" rx="4" fill="${RED}"/><rect x="-42" y="-20" width="84" height="18" rx="4" fill="${DRED}"/>` +
    `<rect x="-7" y="-20" width="14" height="60" fill="${GOLD}"/><path d="M0,-20Q-26,-52 -28,-30Q-26,-18 0,-20Q26,-18 28,-30Q26,-52 0,-20Z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="2"/>`,

  ghost: () =>
    `<path d="M-30,34V-8C-30,-38 30,-38 30,-8V34L20,25L10,34L0,25L-10,34L-20,25Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3" stroke-linejoin="round"/>` +
    `<ellipse cx="-11" cy="-8" rx="5" ry="8" fill="#0f172a"/><ellipse cx="11" cy="-8" rx="5" ry="8" fill="#0f172a"/><ellipse cy="12" rx="5" ry="7" fill="#0f172a"/>` +
    `<circle cx="-20" cy="4" r="4" fill="#fda4af" opacity=".7"/><circle cx="20" cy="4" r="4" fill="#fda4af" opacity=".7"/>`,

  skull: () =>
    `<path d="M-34,-4C-34,-40 34,-40 34,-4C34,8 28,14 22,18V34H-22V18C-28,14 -34,8 -34,-4Z" fill="#f1f5f9" stroke="#94a3b8" stroke-width="3" stroke-linejoin="round"/>` +
    `<ellipse cx="-14" cy="-2" rx="9" ry="11" fill="#0f172a"/><ellipse cx="14" cy="-2" rx="9" ry="11" fill="#0f172a"/>` +
    `<path d="M0,10L-5,20H5Z" fill="#0f172a"/><path d="M-12,34V24M0,34V24M12,34V24" stroke="#94a3b8" stroke-width="3"/>`,

  vault: () =>
    `<rect x="-40" y="-40" width="80" height="76" rx="8" fill="#475569" stroke="${GOLD}" stroke-width="5"/>` +
    `<rect x="-32" y="-32" width="64" height="60" rx="5" fill="#334155"/><circle r="19" fill="#64748b" stroke="${GOLD}" stroke-width="3"/>` +
    `<path d="M0,-12V12M-12,0H12M-8,-8L8,8M8,-8L-8,8" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/><circle r="4" fill="${GOLD}"/>` +
    `<rect x="-34" y="36" width="12" height="10" fill="#1e293b"/><rect x="22" y="36" width="12" height="10" fill="#1e293b"/>`,

  talisman: () =>
    `<path d="M0,-70V-52" stroke="${RED}" stroke-width="3"/><rect x="-24" y="-52" width="48" height="100" rx="3" fill="#fde047" stroke="${RED}" stroke-width="3.5"/>` +
    `<path d="M-14,-36H14M-14,-26Q0,-18 14,-26M-10,-12L10,-8L-10,0L10,4M-14,16Q0,26 14,16" fill="none" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"/>` +
    `<circle cy="34" r="8" fill="none" stroke="${RED}" stroke-width="3.5"/>`,

  ingot: () =>
    `<ellipse cy="-52" rx="30" ry="8" fill="none" stroke="${GOLD}" stroke-width="5"/>` +
    `<path d="M-48,-4Q-34,24 0,24Q34,24 48,-4Q34,-16 0,-16Q-34,-16 -48,-4Z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3"/>` +
    `<ellipse cy="-14" rx="22" ry="14" fill="#fde68a" stroke="${GOLD2}" stroke-width="3"/><path d="M-14,-14Q0,-24 14,-14" stroke="${GOLD2}" stroke-width="3" fill="none"/>` +
    `<g transform="translate(-44,-34)">${spark(9, '#fff7d6')}</g><g transform="translate(46,-30)">${spark(7, '#fff7d6')}</g>`,

  devil: () =>
    `<path d="M-30,-22L-46,-58L-12,-34ZM30,-22L46,-58L12,-34Z" fill="#450a0a"/>` +
    `<circle r="36" fill="${DRED}" stroke="#450a0a" stroke-width="3"/>` +
    `<path d="M-26,-10L-8,-2L-26,2ZM26,-10L8,-2L26,2Z" fill="#fde047"/><circle cx="-16" cy="-4" r="3" fill="#111"/><circle cx="16" cy="-4" r="3" fill="#111"/>` +
    `<path d="M-28,-18L-8,-10M28,-18L8,-10" stroke="#450a0a" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M-18,14Q0,28 18,14Q0,20 -18,14Z" fill="#fff"/><path d="M-10,17L-7,25L-4,19M4,19L7,25L10,17" fill="#fff"/>`,

  dragon: () =>
    `<path d="M-64,34C-44,-30 -12,54 8,2C22,-30 44,-8 50,-36" fill="none" stroke="${GOLD2}" stroke-width="19" stroke-linecap="round"/>` +
    `<path d="M-64,34C-44,-30 -12,54 8,2C22,-30 44,-8 50,-36" fill="none" stroke="${GOLD}" stroke-width="13" stroke-linecap="round"/>` +
    `<path d="M-64,34C-44,-30 -12,54 8,2C22,-30 44,-8 50,-36" fill="none" stroke="${DRED}" stroke-width="13" stroke-dasharray="2 9" opacity=".55"/>` +
    `<g transform="translate(54,-42)"><path d="M-4,-10L-12,-30L2,-14ZM6,-10L14,-28L12,-8Z" fill="${GOLD2}"/><circle r="15" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3"/>` +
    `<circle cx="4" cy="-3" r="4" fill="#fff"/><circle cx="5" cy="-3" r="2" fill="#111"/><path d="M12,6Q30,10 36,24M12,2Q32,0 40,8" fill="none" stroke="${GOLD2}" stroke-width="3" stroke-linecap="round"/></g>`,

  lion: () =>
    `<circle r="50" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3"/>` +
    `<g fill="${GOLD2}">${Array.from({ length: 14 }, (_, i) => `<circle cx="${n(Math.cos((i * Math.PI * 2) / 14) * 48)}" cy="${n(Math.sin((i * Math.PI * 2) / 14) * 48)}" r="9"/>`).join('')}</g>` +
    `<circle r="38" fill="${RED}" stroke="${DRED}" stroke-width="3"/><path d="M0,-38Q-6,-58 6,-62" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="-16" cy="-10" r="11" fill="#fff"/><circle cx="16" cy="-10" r="11" fill="#fff"/><circle cx="-14" cy="-9" r="5.5" fill="#111"/><circle cx="18" cy="-9" r="5.5" fill="#111"/>` +
    `<ellipse cy="6" rx="6" ry="4.5" fill="${GOLD}"/><path d="M-22,18Q0,36 22,18" fill="#7f1d1d" stroke="#fff" stroke-width="3"/>`,

  drum: () =>
    `<path d="M-40,-14V28Q0,46 40,28V-14Z" fill="${RED}"/><ellipse cy="-14" rx="40" ry="14" fill="#fecaca" stroke="${GOLD}" stroke-width="4"/><ellipse cy="-14" rx="30" ry="9" fill="#fde68a"/>` +
    `<g fill="${GOLD}">${[-32, -16, 0, 16, 32].map((x) => `<circle cx="${x}" cy="${n(-2 + Math.abs(x) * 0.02)}" r="3"/>`).join('')}</g>` +
    `<path d="M30,-62L8,-22M-4,-66L12,-24" stroke="#d6a76a" stroke-width="5" stroke-linecap="round"/>`,

  hand: () =>
    `<g fill="#f7c59f" stroke="#b9825a" stroke-width="3" stroke-linejoin="round">` +
    `<rect x="-24" y="-8" width="48" height="44" rx="12"/><rect x="-24" y="-50" width="10" height="46" rx="5"/><rect x="-11" y="-58" width="10" height="52" rx="5"/><rect x="2" y="-56" width="10" height="50" rx="5"/><rect x="15" y="-46" width="10" height="42" rx="5"/>` +
    `<rect x="-42" y="2" width="30" height="11" rx="5.5" transform="rotate(30 -30 8)"/></g>`,

  spiral: () => {
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const a = i * 0.28;
      const r = 3 + i * 0.6;
      d += `${i ? 'L' : 'M'}${n(Math.cos(a) * r)},${n(Math.sin(a) * r)}`;
    }
    return `<path d="${d}" fill="none" stroke="#c4b5fd" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
  },

  chain: () =>
    `<g transform="translate(-26,0) rotate(-28)">${MOTIFS.cracker(RED)}</g><g transform="translate(26,0) rotate(28)">${MOTIFS.cracker('#ea580c')}</g>` +
    `<ellipse cx="0" cy="26" rx="16" ry="8" fill="none" stroke="${GOLD}" stroke-width="5"/><ellipse cx="0" cy="34" rx="10" ry="16" fill="none" stroke="${GOLD2}" stroke-width="5" transform="rotate(90 0 34)"/>`,

  wand: () =>
    `<path d="M-40,40L24,-24" stroke="#78350f" stroke-width="9" stroke-linecap="round"/><path d="M-40,40L-22,22" stroke="${GOLD}" stroke-width="9" stroke-linecap="round"/>` +
    `<g transform="translate(30,-30)"><path d="${starPath(5, 22, 9)}" fill="${GOLD}" stroke="#fff7d6" stroke-width="2"/></g>` +
    `<g transform="translate(52,-8)">${spark(6, '#fff')}</g><g transform="translate(10,-50)">${spark(5, '#fff')}</g>`,

  trash: () =>
    `<path d="M-30,-14H30L24,44Q0,50 -24,44Z" fill="#64748b"/><path d="M-14,-8V42M0,-8V44M14,-8V42" stroke="#475569" stroke-width="3"/>` +
    `<rect x="-36" y="-24" width="72" height="11" rx="4" fill="#94a3b8"/><rect x="-10" y="-33" width="20" height="9" rx="3" fill="#94a3b8"/>`,

  pot: () =>
    `<path d="M-42,-4H42Q42,42 0,44Q-42,42 -42,-4Z" fill="${DRED}"/><rect x="-46" y="-12" width="92" height="12" rx="5" fill="#b91c1c"/>` +
    `<circle cx="-50" cy="6" r="7" fill="none" stroke="#450a0a" stroke-width="4"/><circle cx="50" cy="6" r="7" fill="none" stroke="#450a0a" stroke-width="4"/>` +
    `<path d="M-14,-18Q-22,-34 -12,-46M4,-18Q-4,-34 6,-46M22,-18Q14,-34 24,-46" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>` +
    `<path d="M-30,10Q0,22 30,10" stroke="${GOLD}" stroke-width="3" fill="none"/>`,

  megaphone: () =>
    `<path d="M-30,-14L26,-40V40L-30,14Z" fill="#fde047" stroke="${GOLD2}" stroke-width="3" stroke-linejoin="round"/><rect x="-44" y="-16" width="16" height="32" rx="5" fill="${RED}"/>` +
    `<path d="M40,-24Q54,0 40,24M50,-34Q72,0 50,34" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,

  target: () =>
    `<circle r="44" fill="#fff"/><circle r="44" fill="none" stroke="${RED}" stroke-width="6"/><circle r="30" fill="${RED}"/><circle r="18" fill="#fff"/><circle r="8" fill="${RED}"/>` +
    `<path d="M0,-56V-34M0,34V56M-56,0H-34M34,0H56" stroke="#111827" stroke-width="5" stroke-linecap="round"/>`,

  tomb: () =>
    `<path d="M-30,44V-14C-30,-48 30,-48 30,-14V44Z" fill="#94a3b8" stroke="#64748b" stroke-width="3"/><path d="M0,-30V-2M-10,-20H10" stroke="#475569" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M-42,44H42" stroke="#334155" stroke-width="6" stroke-linecap="round"/><path d="M-20,16H20M-16,26H16" stroke="#64748b" stroke-width="3"/>`,

  shovel: () =>
    `<path d="M0,-52V10" stroke="#78350f" stroke-width="8" stroke-linecap="round"/><path d="M-10,-52H10" stroke="#78350f" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M-16,8H16L12,44Q0,52 -12,44Z" fill="#94a3b8" stroke="#64748b" stroke-width="3" stroke-linejoin="round"/>`,

  pickaxe: () =>
    `<path d="M-4,-40L8,50" stroke="#78350f" stroke-width="9" stroke-linecap="round"/>` +
    `<path d="M-52,-14Q0,-60 52,-14Q0,-36 -52,-14Z" fill="#94a3b8" stroke="#64748b" stroke-width="3" stroke-linejoin="round"/>`,

  ffwd: (count = 2) => {
    let s = '';
    const w = 40;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * w;
      s += `<path d="M${x - 17},-34L${x + 17},0L${x - 17},34Z" fill="#fff7d6" stroke="${GOLD2}" stroke-width="4" stroke-linejoin="round"/>`;
    }
    const x2 = ((count - 1) / 2) * w + 30;
    return `${s}<rect x="${x2}" y="-34" width="9" height="68" rx="3" fill="${GOLD2}"/>`;
  },

  bolt: () => `<path d="M10,-52L-24,6H-2L-12,52L26,-8H4Z" fill="#fde047" stroke="${GOLD2}" stroke-width="3" stroke-linejoin="round"/>`,

  tag: (text = '×2') =>
    `<rect x="-30" y="-17" width="60" height="34" rx="17" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3"/>` +
    `<text y="9" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="${text.length > 3 ? 17 : 24}" fill="${INK}">${text}</text>`,

  arrow: () => `<path d="M-15,-38H15V-4H34L0,40L-34,-4H-15Z" fill="#fff7d6" stroke="${GOLD2}" stroke-width="4" stroke-linejoin="round"/>`,

  updown: () =>
    `<g transform="translate(-24,0) scale(.8)">${MOTIFS.arrow()}</g><g transform="translate(24,0) rotate(180) scale(.8)">${MOTIFS.arrow()}</g>`,

  cloth: () =>
    `<g transform="rotate(-14)"><rect x="-72" y="-15" width="144" height="30" rx="6" fill="#111827" stroke="#374151" stroke-width="3"/>` +
    `<path d="M60,0Q80,-24 94,-18M60,0Q80,22 94,18" fill="none" stroke="#111827" stroke-width="9" stroke-linecap="round"/></g>`,
};

/** Scene recipes: palette (centre → edge) and the motifs placed on a 300×300 stage. */
const SCENES = {
  bomb: ['fire', [['burst', 150, 140, 2.6], ['cracker', 150, 150, 2.1, 25], ['spark', 60, 64, 1.4], ['spark', 242, 58, 1], ['spark', 238, 240, 1.2]]],
  defuse: ['teal', [['bucket', 150, 170, 2.3], ['drops', 66, 84, 1.3], ['drops', 236, 96, 1.5], ['cracker', 86, 214, 1.1, -62], ['spark', 236, 226, 1]]],
  nope: ['crimson', [['lantern', 150, 135, 2.5, 0, '#ef4444'], ['nope', 150, 155, 3.1]]],
  skip: ['gold', [['ffwd', 150, 150, 2.7], ['lantern', 62, 66, 1, 0], ['cracker', 244, 232, 1.2, 30]]],
  attack: ['fire', [['lion', 140, 140, 2.5], ['tag', 238, 226, 1.6, 0, '×2'], ['spark', 48, 58, 1.1], ['spark', 252, 66, 0.9]]],
  favor: ['pink', [['gift', 150, 158, 2.4], ['blossom', 62, 64, 1.2], ['blossom', 244, 86, 1, 20, '#fde047'], ['coin', 236, 238, 1.1]]],
  shuffle: ['purple', [['cards', 150, 150, 2.1], ['cycle', 150, 150, 3.0]]],
  see3: ['night', [['eye', 150, 150, 2.7], ['tag', 238, 226, 1.5, 0, '×3'], ['spark', 54, 60, 1]]],

  banh_chung: ['jade', [['banhchung', 150, 150, 2.8], ['blossom', 54, 56, 1.2], ['blossom', 250, 246, 1.3, 15, '#fde047']]],
  mut_gung: ['gold', [['candy', 150, 150, 3.2, -15], ['candy', 66, 232, 1.5, 30], ['candy', 244, 74, 1.3, -40]]],
  dua_hau: ['melon', [['melon', 150, 168, 3.3], ['spark', 60, 60, 1.2], ['spark', 246, 66, 1]]],
  hat_dua: ['crimson', [['seeds', 150, 160, 3.1], ['coin', 66, 66, 1.1], ['coin', 242, 72, 0.9]]],
  cu_kieu: ['jade', [['pickle', 150, 168, 2.9], ['blossom', 58, 60, 1.1, 0, '#fde047'], ['blossom', 246, 80, 1]]],
  feral: ['gold', [['fruits', 150, 160, 2.8], ['tag', 232, 40, 1.4, 0, '★'], ['spark', 56, 66, 1.2]]],

  see5: ['night', [['eye', 150, 150, 2.7], ['tag', 238, 226, 1.5, 0, '×5'], ['spark', 54, 60, 1], ['spark', 248, 62, 0.8]]],
  reveal3: ['teal', [['eye', 158, 176, 2.2], ['megaphone', 80, 72, 1.5], ['tag', 238, 226, 1.4, 0, '×3']]],
  alter3: ['purple', [['crystal', 140, 150, 2.5], ['wand', 232, 90, 1.5], ['tag', 238, 226, 1.4, 0, '×3']]],
  alter3now: ['purple', [['crystal', 140, 150, 2.5], ['bolt', 232, 90, 1.6], ['tag', 232, 226, 1.4, 0, 'NOW']]],
  alter5: ['purple', [['crystal', 140, 150, 2.5], ['wand', 232, 90, 1.5], ['tag', 238, 226, 1.4, 0, '×5']]],
  share3: ['pink', [['crystal', 104, 160, 2.0], ['cards', 214, 150, 1.4], ['tag', 238, 226, 1.4, 0, '×3']]],
  shuffle_now: ['purple', [['cycle', 150, 150, 3.0], ['bolt', 150, 150, 1.5], ['tag', 232, 226, 1.4, 0, 'NOW']]],
  swap: ['teal', [['updown', 150, 150, 2.8], ['cards', 60, 66, 0.9]]],
  catomic: ['fire', [['burst', 150, 150, 3.0], ['cracker', 104, 160, 1.6, -22], ['cracker', 196, 160, 1.6, 22], ['cracker', 150, 140, 1.8]]],
  garbage: ['jade', [['trash', 150, 162, 2.7], ['cards', 76, 76, 0.9], ['spark', 236, 74, 1.1]]],
  potluck: ['gold', [['pot', 150, 160, 2.8], ['blossom', 60, 66, 1.1], ['blossom', 246, 76, 1, 0, '#fde047']]],

  super_skip: ['gold', [['ffwd', 150, 150, 2.5, 0, 3], ['tag', 238, 226, 1.4, 0, '★'], ['lantern', 62, 66, 1]]],
  reverse: ['teal', [['cycle', 150, 150, 3.1, 0, '#fde047'], ['lantern', 150, 150, 1.1]]],
  targeted_attack: ['fire', [['target', 150, 150, 2.6], ['lion', 150, 150, 1.0], ['tag', 238, 226, 1.4, 0, '×2']]],
  personal_attack: ['crimson', [['drum', 150, 160, 2.7], ['tag', 238, 226, 1.4, 0, '×3'], ['spark', 56, 66, 1.1]]],
  draw_bottom: ['night', [['cards', 150, 106, 1.8], ['arrow', 150, 214, 1.7]]],
  dig: ['gold', [['pickaxe', 150, 150, 2.8, 24], ['coin', 70, 230, 1.3], ['coin', 236, 232, 1]]],
  raising_heck: ['fire', [['devil', 150, 156, 2.7], ['arrow', 244, 76, 0.9, 180]]],
  bury: ['ink', [['tomb', 128, 160, 2.4], ['shovel', 232, 160, 2.0, 20]]],

  take: ['purple', [['hand', 130, 150, 2.5], ['envelope', 218, 132, 1.5, 12]]],
  mark: ['crimson', [['target', 150, 150, 2.8], ['spark', 60, 62, 1], ['spark', 244, 240, 1]]],
  curse: ['ink', [['eye', 150, 150, 2.6], ['cloth', 150, 150, 1.7]]],
  tower: ['gold', [['vault', 150, 160, 2.7], ['coin', 70, 70, 1.2], ['coin', 238, 78, 1]]],

  imploding: ['night', [['spiral', 150, 150, 3.2], ['cracker', 150, 150, 1.0]]],
  barking: ['fire', [['chain', 150, 150, 2.6], ['spark', 54, 60, 1.1], ['spark', 246, 62, 1]]],
  streaking: ['jade', [['talisman', 150, 156, 2.7], ['spark', 62, 70, 1.2], ['spark', 240, 84, 1]]],

  zombie: ['night', [['ghost', 150, 152, 2.7], ['lantern', 62, 66, 0.9], ['cracker', 240, 232, 1, -20]]],
  clairvoyance: ['night', [['eye', 150, 130, 2.3], ['ghost', 232, 226, 1.1], ['spark', 56, 232, 1]]],
  attack_dead: ['ink', [['skull', 148, 148, 2.6], ['tag', 238, 226, 1.4, 0, '×3'], ['lantern', 56, 66, 0.9]]],
  feed_dead: ['gold', [['fruits', 150, 168, 2.4], ['ghost', 66, 76, 1], ['ghost', 238, 80, 0.9]]],
  grave_robber: ['ink', [['tomb', 124, 160, 2.3], ['shovel', 226, 160, 2.1, 22]]],
  clone: ['pink', [['lantern', 104, 150, 2.2], ['lantern', 200, 150, 2.2, 0, '#f59e0b']]],

  godcat: ['gold', [['ingot', 150, 178, 2.9], ['spark', 56, 70, 1.3], ['spark', 246, 74, 1.1]]],
  devil: ['crimson', [['devil', 150, 150, 3.0], ['spark', 54, 66, 0.9]]],
  armageddon: ['night', [['firework', 82, 84, 2.0, 0, '#fde047'], ['firework', 220, 92, 1.8, 0, '#fb7185'], ['dragon', 150, 214, 1.7], ['lantern', 150, 90, 0.9]]],
};

const PALETTES = {
  fire: ['#fb923c', '#7f1d1d'],
  teal: ['#67e8f9', '#0c4a6e'],
  crimson: ['#ef4444', '#450a0a'],
  gold: ['#fde68a', '#b45309'],
  pink: ['#fbcfe8', '#9d174d'],
  purple: ['#a78bfa', '#2e1065'],
  night: ['#4f46e5', '#0b1030'],
  jade: ['#34d399', '#064e3b'],
  ink: ['#6b7280', '#0b0f14'],
  melon: ['#86efac', '#7f1d1d'],
};

const seeded = (key) => {
  let h = 7;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return () => {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    return h / 0x7fffffff;
  };
};

export function motif(name, arg) {
  return MOTIFS[name]?.(arg) ?? '';
}

/** The scene for `kind`, drawn into a w×h rectangle with its own background. */
export function artScene(kind, w, h, uid) {
  const [pal, items] = SCENES[kind] ?? ['night', []];
  const [c1, c2] = PALETTES[pal];
  const s = Math.min(w, h) / 300;
  const rnd = seeded(kind);
  let dots = '';
  for (let i = 0; i < 16; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    dots += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.8 + rnd() * 1.8)}" fill="#fff" opacity="${n(0.25 + rnd() * 0.45)}"/>`;
  }
  let rays = '';
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * 2 * i) / 14;
    const r = Math.max(w, h);
    rays += `<path d="M0,0L${n(Math.cos(a - 0.08) * r)},${n(Math.sin(a - 0.08) * r)}L${n(Math.cos(a + 0.08) * r)},${n(Math.sin(a + 0.08) * r)}Z"/>`;
  }
  const placed = items
    .map(([name, x, y, sc = 1, rot = 0, arg]) => `<g transform="translate(${n(x)},${n(y)}) rotate(${rot}) scale(${sc})">${motif(name, arg)}</g>`)
    .join('');
  return (
    `<defs><radialGradient id="bg${uid}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>` +
    `<radialGradient id="crystal" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#e0e7ff"/><stop offset=".55" stop-color="#8b5cf6"/><stop offset="1" stop-color="#3730a3"/></radialGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#bg${uid})"/>` +
    `<g transform="translate(${n(w / 2)},${n(h * 0.48)})" fill="#fff" opacity=".09">${rays}</g>${dots}` +
    `<g transform="translate(${n((w - 300 * s) / 2)},${n((h - 300 * s) / 2)}) scale(${n(s)})">${placed}</g>`
  );
}
