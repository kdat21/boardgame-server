// Pháo Tết card catalogue, deck presets and automatic card counts.
// Pure data and functions: shared by the rules engine, the server and the client.
//
// `play` says when a card can be played:
//   turn   on your own turn, when nothing else is happening
//   now    by anyone, whenever nothing else is happening
//   react  only while a card is waiting to resolve (Nope)
//   watch  only while someone is using Zombie Kitten (Clairvoyance)
//   never  not played from the hand
// `target`: 'other' (another living player) or 'dead' (a dead player).

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export const PLAYER_COLORS = [
  { id: 'red', hex: '#ef4444' },
  { id: 'blue', hex: '#3b82f6' },
  { id: 'green', hex: '#22c55e' },
  { id: 'amber', hex: '#f59e0b' },
  { id: 'purple', hex: '#a855f7' },
  { id: 'teal', hex: '#14b8a6' },
  { id: 'pink', hex: '#ec4899' },
  { id: 'lime', hex: '#84cc16' },
];

export const GROUPS = {
  deadly: { name: 'Exploding', color: '#b91c1c' },
  rescue: { name: 'Rescue', color: '#059669' },
  react: { name: 'Reaction', color: '#be123c' },
  turn: { name: 'Turn', color: '#d97706' },
  peek: { name: 'Future', color: '#0284c7' },
  deck: { name: 'Deck', color: '#4f46e5' },
  steal: { name: 'Steal', color: '#7c3aed' },
  chaos: { name: 'Chaos', color: '#c026d3' },
  spirit: { name: 'Undead', color: '#475569' },
  sacred: { name: 'Playmat', color: '#a16207' },
  food: { name: 'Cat Cards', color: '#9a6b3f' },
};

const FOOD_TEXT = 'Một mình không có tác dụng. Đánh đôi: lấy ngẫu nhiên 1 lá của một người. Bộ ba: gọi tên một lá và lấy nếu họ có.';

export const CARDS = {
  // --- the essentials ---------------------------------------------------------
  bomb: { name: 'Exploding Kitten', group: 'deadly', play: 'never', text: 'Rút phải là nổ tung — trừ khi bạn có Defuse.' },
  defuse: { name: 'Defuse', group: 'rescue', play: 'never', text: 'Khi rút phải Exploding Kitten: dập tắt nó rồi lén nhét lại vào bất kỳ chỗ nào trong chồng bài.' },
  nope: { name: 'Nope', group: 'react', play: 'react', text: 'Chặn một lá vừa được đánh. Có thể chặn cả một lá Nope khác.' },
  skip: { name: 'Skip', group: 'turn', play: 'turn', text: 'Kết thúc một lượt mà không phải rút bài.' },
  attack: { name: 'Attack 2x', group: 'turn', play: 'turn', text: 'Kết thúc lượt, không rút bài. Người kế tiếp phải đi 2 lượt (cộng dồn nếu bạn đang bị đẩy).' },
  favor: { name: 'Favor', group: 'steal', play: 'turn', target: 'other', text: 'Chọn một người: họ phải tự chọn một lá trên tay đưa cho bạn.' },
  shuffle: { name: 'Shuffle', group: 'deck', play: 'turn', text: 'Xáo chồng bài rút.' },
  see3: { name: 'See the Future 3x', group: 'peek', play: 'turn', text: 'Lén xem 3 lá trên cùng của chồng bài.' },

  // --- Tết food: combo cards ---------------------------------------------------
  banh_chung: { name: 'Tacocat', group: 'food', play: 'never', food: true, text: FOOD_TEXT },
  mut_gung: { name: 'Rainbow-Ralphing Cat', group: 'food', play: 'never', food: true, text: FOOD_TEXT },
  dua_hau: { name: 'Cattermelon', group: 'food', play: 'never', food: true, text: FOOD_TEXT },
  hat_dua: { name: 'Hairy Potato Cat', group: 'food', play: 'never', food: true, text: FOOD_TEXT },
  cu_kieu: { name: 'Beard Cat', group: 'food', play: 'never', food: true, text: FOOD_TEXT },
  feral: { name: 'Feral Cat', group: 'food', play: 'never', food: true, wild: true, text: 'Dùng thay cho bất kỳ lá Cat Card nào khi đánh đôi hoặc bộ ba.' },

  // --- looking at and rearranging the deck ---------------------------------------
  see5: { name: 'See the Future 5x', group: 'peek', play: 'turn', text: 'Lén xem 5 lá trên cùng của chồng bài.' },
  reveal3: { name: 'Reveal the Future 3x', group: 'peek', play: 'turn', text: 'Lật 3 lá trên cùng cho mọi người cùng xem.' },
  alter3: { name: 'Alter the Future 3x', group: 'peek', play: 'turn', text: 'Lén xem 3 lá trên cùng và xếp lại theo ý bạn.' },
  alter3now: { name: 'Alter the Future 3x NOW', group: 'peek', play: 'now', text: 'Lén xem 3 lá trên cùng và xếp lại. Đánh vào bất kỳ lúc nào.' },
  alter5: { name: 'Alter the Future 5x', group: 'peek', play: 'turn', text: 'Lén xem 5 lá trên cùng và xếp lại theo ý bạn.' },
  share3: { name: 'Share the Future 3x', group: 'peek', play: 'turn', text: 'Xem và xếp lại 3 lá trên cùng, rồi cho người kế tiếp xem chúng.' },
  shuffle_now: { name: 'Shuffle NOW', group: 'deck', play: 'now', text: 'Xáo chồng bài rút. Đánh vào bất kỳ lúc nào.' },
  swap: { name: 'Swap Top and Bottom', group: 'deck', play: 'turn', text: 'Đổi chỗ lá trên cùng và lá dưới cùng của chồng bài.' },
  catomic: { name: 'Catomic Bomb', group: 'deck', play: 'turn', text: 'Gom hết Exploding Kitten ra, xáo chồng bài, rồi úp tất cả Exploding Kitten lên trên cùng. Kết thúc lượt.' },
  garbage: { name: 'Garbage Collection', group: 'deck', play: 'turn', text: 'Mọi người, kể cả bạn, chọn một lá trên tay để xáo vào chồng bài.' },
  potluck: { name: 'Potluck', group: 'deck', play: 'turn', text: 'Bắt đầu từ bạn và theo chiều chơi, mỗi người đặt một lá từ tay lên trên cùng chồng bài.' },

  // --- changing how turns and draws work -----------------------------------------
  super_skip: { name: 'Super Skip', group: 'turn', play: 'turn', text: 'Kết thúc mọi lượt bạn đang phải đi, không rút bài.' },
  reverse: { name: 'Reverse', group: 'turn', play: 'turn', text: 'Đảo chiều chơi và kết thúc một lượt mà không rút bài.' },
  targeted_attack: { name: 'Targeted Attack 2x', group: 'turn', play: 'turn', target: 'other', text: 'Kết thúc lượt, không rút. Chọn bất kỳ ai phải đi 2 lượt; cuộc chơi tiếp tục từ người đó.' },
  personal_attack: { name: 'Personal Attack 3x', group: 'turn', play: 'turn', text: 'Bạn tự đi thêm 2 lượt nữa ngay sau lượt này.' },
  draw_bottom: { name: 'Draw From the Bottom', group: 'turn', play: 'turn', text: 'Kết thúc lượt bằng cách rút lá dưới cùng thay vì lá trên cùng.' },
  dig: { name: 'Dig Deeper', group: 'turn', play: 'turn', text: 'Rút và xem một lá: giữ nó, hoặc úp lại lên trên rồi rút lá kế tiếp (bắt buộc giữ). Kết thúc lượt.' },
  raising_heck: { name: 'Raising Heck', group: 'turn', play: 'turn', text: 'Xem lá dưới cùng: giữ nó làm lá rút của lượt này, hoặc đặt nó lên trên cùng. Kết thúc lượt.' },
  bury: { name: 'Bury', group: 'turn', play: 'turn', text: 'Kết thúc lượt: rút lá trên cùng rồi lén nhét nó lại vào chồng bài, như khi dập pháo.' },

  // --- getting at other players --------------------------------------------------
  take: { name: 'I’ll Take That', group: 'steal', play: 'turn', target: 'other', text: 'Đặt trước mặt một người: lá tiếp theo họ rút sẽ về tay bạn — kể cả Exploding Kitten.' },
  mark: { name: 'Mark', group: 'steal', play: 'turn', target: 'other', text: 'Chọn một người: một lá ngẫu nhiên của họ bị lật cho mọi người thấy tới khi được đánh hoặc bị lấy.' },
  curse: { name: 'Curse of the Cat Butt', group: 'steal', play: 'turn', target: 'other', text: 'Chọn một người: bài trên tay họ bị xáo và úp lại; họ phải chơi mù cho tới khi rút bài.' },
  tower: { name: 'Tower of Power', group: 'steal', play: 'turn', text: 'Đặt trước mặt bạn và cất tối đa 3 lá vào trong. Ai lấy bài của bạn phải bốc mù từ két.' },

  // --- dangerous extras ----------------------------------------------------------
  imploding: { name: 'Imploding Kitten', group: 'deadly', play: 'never', text: 'Lần đầu bị rút: lật ngửa và nhét lại, không cần Defuse. Bị rút khi đang ngửa: nổ ngay, không gì cứu được.' },
  barking: { name: 'Barking Kitten', group: 'deadly', play: 'turn', text: 'Ai đang giữ lá Barking Kitten còn lại sẽ nổ (trừ khi có Defuse). Không ai giữ: đặt lá này trước mặt bạn — nó thành mục tiêu khi lá kia được đánh.' },
  streaking: { name: 'Streaking Kitten', group: 'rescue', play: 'never', text: 'Giữ bí mật. Còn bùa trên tay, bạn được giữ một Exploding Kitten mà không nổ. Mất bùa là pháo nổ.' },

  // --- the dead and the living ---------------------------------------------------
  zombie: { name: 'Zombie Kitten', group: 'spirit', play: 'never', text: 'Khi rút phải Exploding Kitten: thay vì nổ, lén nhét pháo lại và hồi sinh một người đã chết.' },
  clairvoyance: { name: 'Clairvoyance', group: 'spirit', play: 'watch', text: 'Đánh khi ai đó dùng Zombie Kitten: bạn được thấy họ nhét Exploding Kitten vào vị trí nào.' },
  attack_dead: { name: 'Attack of the Dead', group: 'spirit', play: 'turn', text: 'Kết thúc lượt, không rút. Người kế tiếp phải đi 3 lượt cho mỗi người đã chết (ít nhất 1).' },
  feed_dead: { name: 'Feed The Dead', group: 'spirit', play: 'now', target: 'dead', text: 'Chọn một người đã chết: mọi người còn sống (trừ bạn) phải cho họ một lá. Đánh vào bất kỳ lúc nào.' },
  grave_robber: { name: 'Grave Robber', group: 'spirit', play: 'turn', text: 'Mỗi người đã chết còn bài trên tay phải chọn một lá xáo vào chồng bài.' },
  clone: { name: 'Clone', group: 'chaos', play: 'turn', text: 'Có tác dụng y như lá đang nằm trên cùng chồng bài bỏ.' },

  // --- the altar -----------------------------------------------------------------
  godcat: { name: 'Godcat', group: 'sacred', play: 'turn', text: 'Dùng như bất kỳ lá nào (trừ Nope). Dùng xong, Godcat lên bàn thờ.' },
  devil: { name: 'Devilcat', group: 'sacred', play: 'never', text: 'Ngồi trên bàn thờ. Ai nhận phải trong Armageddon phải bỏ một Defuse, không thì nổ.' },
  armageddon: { name: 'Armageddon', group: 'sacred', play: 'turn', text: 'Chỉ đánh được khi Godcat đang trên bàn thờ: Godcat và Devilcat được trao cho hai người ngẫu nhiên. Kết thúc lượt.' },
};

// --- the face of each card -------------------------------------------------------------
// `title` and `emoji` follow the original Exploding Kittens card list; `name` is the
// Vietnamese name used in the log and dialogs and shown in brackets on the card.
// `flavor` is the Pháo Tết line printed on the card.
const ORIGINAL = {
  bomb: ['Exploding Kitten', '💣', 'Tiếng pháo giao thừa, nghe là giật mình.'],
  defuse: ['Defuse', '🛠️', 'Một xô nước mát dập tắt cả năm xui.'],
  nope: ['Nope', '🚫', 'Chưa, chưa được đâu nha!'],
  skip: ['Skip', '⏭️', 'Lẻn đi trước khi ai kịp lì xì.'],
  attack: ['Attack 2x', '⚔️', 'Lân tới nhà, chủ nhà phải ra tiếp hai lần.'],
  favor: ['Favor', '🤝', 'Xin chút lộc đầu năm đi mà.'],
  shuffle: ['Shuffle', '🔀', 'Xáo cả mâm bài như trộn mứt.'],
  see3: ['See the Future 3x', '👁️‍🗨️', 'Xin quẻ đầu năm, xem ba điều sắp tới.'],
  banh_chung: ['Tacocat', '🐱', 'Gói trọn mùa xuân trong lá dong xanh.'],
  mut_gung: ['Rainbow-Ralphing Cat', '🐱', 'Cay cay ngọt ngọt, nhâm nhi ngày Tết.'],
  dua_hau: ['Cattermelon', '🐱', 'Đỏ lòng, đỏ cả năm.'],
  hat_dua: ['Hairy Potato Cat', '🐱', 'Tách tách suốt buổi chiều mùng một.'],
  cu_kieu: ['Beard Cat', '🐱', 'Ăn với bánh chưng là hết ý.'],
  feral: ['Feral Cat', '🐾', 'Năm quả đủ đầy, hợp với món nào cũng được.'],
  see5: ['See the Future 5x', '👁️‍🗨️', 'Ông thầy bói xem hẳn năm lá.'],
  reveal3: ['Reveal the Future 3x', '🔍', 'Loa phường báo tin cho cả xóm.'],
  alter3: ['Alter the Future 3x', '🔮', 'Sắp lại vận may trước khi nó kịp tới.'],
  alter3now: ['Alter the Future 3x NOW', '⚡', 'Đổi vận chớp nhoáng, kịp cả giao thừa.'],
  alter5: ['Alter the Future 5x', '🔮', 'Sắp đặt cả năm lá, trời cũng phải nể.'],
  share3: ['Share the Future 3x', '🤝', 'Có quẻ hay thì chia cho người ngồi cạnh.'],
  shuffle_now: ['Shuffle NOW', '⚡', 'Xáo liền tay, không chờ ai.'],
  swap: ['Swap Top and Bottom', '⥯', 'Đầu năm xuống cuối, cuối năm lên đầu.'],
  catomic: ['Catomic Bomb', '💥', 'Cả dây pháo gom lại, nổ một lần cho đã.'],
  garbage: ['Garbage Collection', '🗑️', 'Quét nhà cuối năm, đuổi sạch xui xẻo.'],
  potluck: ['Potluck', '🍲', 'Mỗi người góp một món, mâm cỗ đầy đặn.'],
  super_skip: ['Super Skip', '⏭️✨', 'Đi một mạch, bao nhiêu lượt cũng bỏ lại sau lưng.'],
  reverse: ['Reverse', '🔄', 'Ngược dòng người, về quê ăn Tết.'],
  targeted_attack: ['Targeted Attack 2x', '🎯⚔️', 'Chỉ đích danh: bác ra múa hai lần nhé!'],
  personal_attack: ['Personal Attack 3x', '🤺', 'Tự gánh cả mâm cỗ, không phiền ai.'],
  draw_bottom: ['Draw From the Bottom', '⬇️', 'Ai bảo lá hay luôn nằm trên cùng?'],
  dig: ['Dig Deeper', '⛏️', 'Đào sâu một chút, may có lộc.'],
  raising_heck: ['Raising Heck', '🔥', 'Ông Công lên trời, quậy tung bếp núc.'],
  bury: ['Bury', '⚰️', 'Chôn lá xui xuống tận đáy.'],
  take: ["I’ll Take That", '🫳', 'Chờ sẵn: lì xì của em là của anh!'],
  mark: ['Mark', '🎯', 'Chấm ngay bao lì xì nặng nhất.'],
  curse: ['Curse of the Cat Butt', '🍑', 'Bịt mắt bắt dê, sờ đâu trúng đó.'],
  tower: ['Tower of Power', '👑', 'Cất lộc trong két, kẻ trộm khó mà bốc trúng.'],
  imploding: ['Imploding Kitten', '🌀', 'Pháo lép: im lìm rồi nổ ngược bất ngờ.'],
  barking: ['Barking Kitten', '🐶', 'Hai quả pháo song sinh chung một ngòi.'],
  streaking: ['Streaking Kitten', '🏃‍♀️', 'Bùa nhỏ trong túi, pháo nổ cũng không sao.'],
  zombie: ['Zombie Kitten', '🧟', 'Pháo nổ rồi nhưng hồn vẫn về ăn Tết.'],
  clairvoyance: ['Clairvoyance', '👁️', 'Thiên lý nhãn: ai giấu pháo ở đâu cũng thấy.'],
  attack_dead: ['Attack of the Dead', '🧟‍♂️', 'Ma đòi lượt: món nợ người đi trước để lại.'],
  feed_dead: ['Feed The Dead', '🍖', 'Mâm cúng cô hồn, ai cũng phải góp phần.'],
  grave_robber: ['Grave Robber', '🪦', 'Đêm giao thừa, đừng đi ngang nghĩa địa.'],
  clone: ['Clone', '👥', 'Nhân đôi cho phúc, nhân đôi cả họa.'],
  godcat: ['Godcat', '😇', 'Thần Tài gõ cửa, muốn gì được nấy.'],
  devil: ['Devilcat', '😈', 'Ông Ba Bị: nhớ cúng, kẻo bị bắt đi.'],
  armageddon: ['Armageddon', '🌋', 'Pháo hoa giao thừa: hồi chuông định mệnh.'],
};
for (const [kind, [title, emoji, flavor]] of Object.entries(ORIGINAL)) Object.assign(CARDS[kind], { title, emoji, flavor });

export const KINDS = Object.keys(CARDS);
export const FOOD_KINDS = KINDS.filter((k) => CARDS[k].food && !CARDS[k].wild);
export const isFood = (kind) => Boolean(CARDS[kind]?.food);
/** Kinds Godcat and Clone may imitate. */
export const IMITABLE = KINDS.filter(
  (k) => ['turn', 'now'].includes(CARDS[k].play) && !['godcat', 'clone', 'barking', 'tower', 'take', 'armageddon'].includes(k),
);

// --- presets -------------------------------------------------------------------------
const CORE = ['bomb', 'defuse', 'nope', 'attack', 'skip', 'favor', 'shuffle', 'see3', ...FOOD_KINDS];

export const PRESETS = {
  'co-ban': { name: 'Cơ bản', note: 'Bộ bài gốc — dễ chơi nhất', kinds: CORE },
  'tiec-tet': {
    name: 'Tiệc Tết',
    note: 'Thêm vài lá điều khiển lượt cho bàn đông người',
    kinds: [...CORE, 'alter3', 'draw_bottom', 'feral', 'targeted_attack'],
  },
  'than-tai': {
    name: 'Godcat & Devilcat',
    note: 'Bàn thờ, Armageddon và bói bài công khai',
    kinds: [...CORE, 'feral', 'godcat', 'devil', 'armageddon', 'raising_heck', 'reveal3', 'targeted_attack'],
  },
  'hoi-sinh': {
    name: 'Hồi Sinh',
    note: 'Người chết có thể quay lại',
    kinds: [...CORE, 'zombie', 'clairvoyance', 'attack_dead', 'feed_dead', 'grave_robber', 'clone', 'dig', 'shuffle_now', 'super_skip'],
  },
  'hon-loan': {
    name: 'Hỗn Loạn',
    note: 'Imploding Kitten, Barking Kitten, Tower of Power… nhiều bất ngờ',
    kinds: [
      ...CORE, 'alter3', 'alter3now', 'barking', 'bury', 'catomic', 'draw_bottom', 'feral', 'garbage', 'take', 'imploding',
      'mark', 'personal_attack', 'reverse', 'see5', 'share3', 'streaking', 'super_skip', 'swap', 'targeted_attack',
      'curse', 'potluck', 'tower', 'alter5',
    ],
  },
  'tat-ca': { name: 'Tất cả', note: 'Mọi lá bài — cho người đã quen luật', kinds: KINDS },
};
export const DEFAULT_PRESET = 'co-ban';

// --- automatic counts ------------------------------------------------------------------
// Relative weight of each scalable kind at 5 players. The deck grows with the
// number of players and is shared out between whatever kinds are selected.
const WEIGHT = {
  nope: 5, attack: 4, skip: 4, favor: 4, shuffle: 4, see3: 5,
  banh_chung: 4, mut_gung: 4, dua_hau: 4, hat_dua: 4, cu_kieu: 4, feral: 4,
  alter3: 3, alter3now: 2, alter5: 1, share3: 2, see5: 1, reveal3: 2,
  shuffle_now: 2, swap: 2, garbage: 1, potluck: 1,
  super_skip: 2, reverse: 3, targeted_attack: 3, personal_attack: 2, draw_bottom: 3, dig: 2, raising_heck: 2, bury: 2,
  take: 2, mark: 2, curse: 1,
  zombie: 3, clairvoyance: 2, attack_dead: 2, feed_dead: 2, grave_robber: 2, clone: 2,
};
const FIXED = { barking: 2, godcat: 1, devil: 1, armageddon: 2, imploding: 1, streaking: 1, tower: 1, catomic: 1 };
const MINIMUM = { banh_chung: 3, mut_gung: 3, dua_hau: 3, hat_dua: 3, cu_kieu: 3, zombie: 2 };
/** Kinds whose count is always computed, never set by hand. */
export const LOCKED = ['bomb', 'defuse', 'devil'];
export const MAX_COUNT = 20;

/** Always-present kinds and the kinds other kinds cannot work without. */
export function normalizeSelection(kinds) {
  const set = new Set(kinds.filter((k) => CARDS[k]));
  set.add('bomb');
  set.add('defuse');
  if (set.has('armageddon')) set.add('godcat');
  if (set.has('godcat')) set.add('devil');
  if (!set.has('godcat')) set.delete('devil');
  return KINDS.filter((k) => set.has(k));
}

/**
 * Card counts for `players` players. Bombs are always players − 1 deadly cards
 * (Imploding Kitten counts as one); every player is dealt a Defuse and a few more go in
 * the deck. `overrides` holds the host's manual changes.
 */
export function deckCounts(selected, players, overrides = {}) {
  const kinds = normalizeSelection(selected);
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, players));
  const counts = {};

  const scalable = kinds.filter((k) => WEIGHT[k]);
  const totalWeight = scalable.reduce((sum, k) => sum + WEIGHT[k], 0);
  const wanted = totalWeight * Math.min(Math.max(n / 5, 0.6), 1.8);
  const perWeight = totalWeight ? Math.min(wanted, 14 + 9 * n) / totalWeight : 0;

  for (const k of kinds) {
    if (WEIGHT[k]) counts[k] = Math.max(MINIMUM[k] ?? 1, Math.round(WEIGHT[k] * perWeight));
    else if (FIXED[k]) counts[k] = FIXED[k];
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (counts[k] !== undefined && !LOCKED.includes(k) && Number.isFinite(Number(v))) {
      counts[k] = Math.max(0, Math.min(MAX_COUNT, Math.round(Number(v))));
    }
  }
  counts.bomb = Math.max(1, n - 1 - (counts.imploding ? 1 : 0));
  counts.defuse = n + (n <= 4 ? 2 : n <= 6 ? 3 : 4);
  return counts;
}

export const totalCards = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
