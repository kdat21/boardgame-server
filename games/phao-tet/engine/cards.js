// Pháo Tết card catalogue, deck presets and automatic card counts.
// Pure data and functions: shared by the rules engine, the server and the client.
//
// `play` says when a card can be played:
//   turn   on your own turn, when nothing else is happening
//   now    by anyone, whenever nothing else is happening
//   react  only while a card is waiting to resolve (Không!)
//   watch  only while someone is using Hoàn Hồn (Thiên Lý Nhãn)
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
  deadly: { name: 'Pháo', color: '#b91c1c' },
  rescue: { name: 'Cứu mạng', color: '#059669' },
  react: { name: 'Phản ứng', color: '#be123c' },
  turn: { name: 'Lượt chơi', color: '#d97706' },
  peek: { name: 'Xem bài', color: '#0284c7' },
  deck: { name: 'Chồng bài', color: '#4f46e5' },
  steal: { name: 'Lấy bài', color: '#7c3aed' },
  chaos: { name: 'Hỗn loạn', color: '#c026d3' },
  spirit: { name: 'Tâm linh', color: '#475569' },
  sacred: { name: 'Bàn thờ', color: '#a16207' },
  food: { name: 'Món Tết', color: '#9a6b3f' },
};

const FOOD_TEXT = 'Một mình không có tác dụng. Đánh đôi: lấy ngẫu nhiên 1 lá của một người. Bộ ba: gọi tên một lá và lấy nếu họ có.';

export const CARDS = {
  // --- the essentials ---------------------------------------------------------
  bomb: { name: 'Pháo Nổ', group: 'deadly', icon: 'Bomb', play: 'never', text: 'Rút phải là nổ tung — trừ khi bạn có Xô Nước.' },
  defuse: { name: 'Xô Nước', group: 'rescue', icon: 'Droplets', play: 'never', text: 'Khi rút phải Pháo Nổ: dập tắt nó rồi lén nhét lại vào bất kỳ chỗ nào trong chồng bài.' },
  nope: { name: 'Không!', group: 'react', icon: 'Ban', play: 'react', text: 'Chặn một lá vừa được đánh. Có thể chặn cả một lá Không! khác.' },
  skip: { name: 'Né', group: 'turn', icon: 'SkipForward', play: 'turn', text: 'Kết thúc một lượt mà không phải rút bài.' },
  attack: { name: 'Đẩy Lượt', group: 'turn', icon: 'Swords', play: 'turn', text: 'Kết thúc lượt, không rút bài. Người kế tiếp phải đi 2 lượt (cộng dồn nếu bạn đang bị đẩy).' },
  favor: { name: 'Xin Lộc', group: 'steal', icon: 'Gift', play: 'turn', target: 'other', text: 'Chọn một người: họ phải tự chọn một lá trên tay đưa cho bạn.' },
  shuffle: { name: 'Xáo Bài', group: 'deck', icon: 'Shuffle', play: 'turn', text: 'Xáo chồng bài rút.' },
  see3: { name: 'Xem Quẻ', group: 'peek', icon: 'Eye', play: 'turn', text: 'Lén xem 3 lá trên cùng của chồng bài.' },

  // --- Tết food: combo cards ---------------------------------------------------
  banh_chung: { name: 'Bánh Chưng', group: 'food', icon: 'Box', play: 'never', food: true, text: FOOD_TEXT },
  mut_gung: { name: 'Mứt Gừng', group: 'food', icon: 'Candy', play: 'never', food: true, text: FOOD_TEXT },
  dua_hau: { name: 'Dưa Hấu', group: 'food', icon: 'Citrus', play: 'never', food: true, text: FOOD_TEXT },
  hat_dua: { name: 'Hạt Dưa', group: 'food', icon: 'Nut', play: 'never', food: true, text: FOOD_TEXT },
  cu_kieu: { name: 'Củ Kiệu', group: 'food', icon: 'Carrot', play: 'never', food: true, text: FOOD_TEXT },
  feral: { name: 'Mâm Ngũ Quả', group: 'food', icon: 'Cherry', play: 'never', food: true, wild: true, text: 'Dùng thay cho bất kỳ lá Món Tết nào khi đánh đôi hoặc bộ ba.' },

  // --- looking at and rearranging the deck ---------------------------------------
  see5: { name: 'Xem Quẻ Lớn', group: 'peek', icon: 'Telescope', play: 'turn', text: 'Lén xem 5 lá trên cùng của chồng bài.' },
  reveal3: { name: 'Bói Công Khai', group: 'peek', icon: 'Megaphone', play: 'turn', text: 'Lật 3 lá trên cùng cho mọi người cùng xem.' },
  alter3: { name: 'Sắp Đặt', group: 'peek', icon: 'Wand2', play: 'turn', text: 'Lén xem 3 lá trên cùng và xếp lại theo ý bạn.' },
  alter3now: { name: 'Sắp Đặt Gấp', group: 'peek', icon: 'WandSparkles', play: 'now', text: 'Lén xem 3 lá trên cùng và xếp lại. Đánh vào bất kỳ lúc nào.' },
  alter5: { name: 'Sắp Đặt Lớn', group: 'peek', icon: 'Wand2', play: 'turn', text: 'Lén xem 5 lá trên cùng và xếp lại theo ý bạn.' },
  share3: { name: 'Chia Quẻ', group: 'peek', icon: 'Share2', play: 'turn', text: 'Xem và xếp lại 3 lá trên cùng, rồi cho người kế tiếp xem chúng.' },
  shuffle_now: { name: 'Xáo Gấp', group: 'deck', icon: 'Shuffle', play: 'now', text: 'Xáo chồng bài rút. Đánh vào bất kỳ lúc nào.' },
  swap: { name: 'Đảo Đầu Đuôi', group: 'deck', icon: 'ArrowDownUp', play: 'turn', text: 'Đổi chỗ lá trên cùng và lá dưới cùng của chồng bài.' },
  catomic: { name: 'Pháo Dồn', group: 'deck', icon: 'Flame', play: 'turn', text: 'Gom hết Pháo Nổ ra, xáo chồng bài, rồi úp tất cả Pháo Nổ lên trên cùng. Kết thúc lượt.' },
  garbage: { name: 'Dọn Nhà', group: 'deck', icon: 'Trash2', play: 'turn', text: 'Mọi người, kể cả bạn, chọn một lá trên tay để xáo vào chồng bài.' },
  potluck: { name: 'Góp Gạo', group: 'deck', icon: 'CookingPot', play: 'turn', text: 'Bắt đầu từ bạn và theo chiều chơi, mỗi người đặt một lá từ tay lên trên cùng chồng bài.' },

  // --- changing how turns and draws work -----------------------------------------
  super_skip: { name: 'Né Hết', group: 'turn', icon: 'ChevronsRight', play: 'turn', text: 'Kết thúc mọi lượt bạn đang phải đi, không rút bài.' },
  reverse: { name: 'Đổi Chiều', group: 'turn', icon: 'RefreshCcw', play: 'turn', text: 'Đảo chiều chơi và kết thúc một lượt mà không rút bài.' },
  targeted_attack: { name: 'Chỉ Mặt', group: 'turn', icon: 'Crosshair', play: 'turn', target: 'other', text: 'Kết thúc lượt, không rút. Chọn bất kỳ ai phải đi 2 lượt; cuộc chơi tiếp tục từ người đó.' },
  personal_attack: { name: 'Gánh Vác', group: 'turn', icon: 'Dumbbell', play: 'turn', text: 'Bạn tự đi thêm 2 lượt nữa ngay sau lượt này.' },
  draw_bottom: { name: 'Rút Đáy', group: 'turn', icon: 'ArrowDownToLine', play: 'turn', text: 'Kết thúc lượt bằng cách rút lá dưới cùng thay vì lá trên cùng.' },
  dig: { name: 'Đào Sâu', group: 'turn', icon: 'Pickaxe', play: 'turn', text: 'Rút và xem một lá: giữ nó, hoặc úp lại lên trên rồi rút lá kế tiếp (bắt buộc giữ). Kết thúc lượt.' },
  raising_heck: { name: 'Lật Ngược', group: 'turn', icon: 'ArrowUpFromLine', play: 'turn', text: 'Xem lá dưới cùng: giữ nó làm lá rút của lượt này, hoặc đặt nó lên trên cùng. Kết thúc lượt.' },
  bury: { name: 'Chôn Bài', group: 'turn', icon: 'Layers', play: 'turn', text: 'Kết thúc lượt: rút lá trên cùng rồi lén nhét nó lại vào chồng bài, như khi dập pháo.' },

  // --- getting at other players --------------------------------------------------
  take: { name: 'Hớt Tay Trên', group: 'steal', icon: 'Hand', play: 'turn', target: 'other', text: 'Đặt trước mặt một người: lá tiếp theo họ rút sẽ về tay bạn — kể cả Pháo Nổ.' },
  mark: { name: 'Đánh Dấu', group: 'steal', icon: 'Tag', play: 'turn', target: 'other', text: 'Chọn một người: một lá ngẫu nhiên của họ bị lật cho mọi người thấy tới khi được đánh hoặc bị lấy.' },
  curse: { name: 'Bịt Mắt', group: 'steal', icon: 'EyeOff', play: 'turn', target: 'other', text: 'Chọn một người: bài trên tay họ bị xáo và úp lại; họ phải chơi mù cho tới khi rút bài.' },
  tower: { name: 'Két Sắt', group: 'steal', icon: 'Vault', play: 'turn', text: 'Đặt trước mặt bạn và cất tối đa 3 lá vào trong. Ai lấy bài của bạn phải bốc mù từ két.' },

  // --- dangerous extras ----------------------------------------------------------
  imploding: { name: 'Pháo Lép', group: 'deadly', icon: 'CircleDashed', play: 'never', text: 'Lần đầu bị rút: lật ngửa và nhét lại, không cần Xô Nước. Bị rút khi đang ngửa: nổ ngay, không gì cứu được.' },
  barking: { name: 'Pháo Song Sinh', group: 'deadly', icon: 'Link2', play: 'turn', text: 'Ai đang giữ lá Song Sinh còn lại sẽ nổ (trừ khi có Xô Nước). Không ai giữ: đặt lá này trước mặt bạn — nó thành mục tiêu khi lá kia được đánh.' },
  streaking: { name: 'Bùa Hộ Mệnh', group: 'rescue', icon: 'Shield', play: 'never', text: 'Giữ bí mật. Còn bùa trên tay, bạn được giữ một Pháo Nổ mà không nổ. Mất bùa là pháo nổ.' },

  // --- the dead and the living ---------------------------------------------------
  zombie: { name: 'Hoàn Hồn', group: 'spirit', icon: 'Ghost', play: 'never', text: 'Khi rút phải Pháo Nổ: thay vì nổ, lén nhét pháo lại và hồi sinh một người đã chết.' },
  clairvoyance: { name: 'Thiên Lý Nhãn', group: 'spirit', icon: 'ScanEye', play: 'watch', text: 'Đánh khi ai đó dùng Hoàn Hồn: bạn được thấy họ nhét Pháo Nổ vào vị trí nào.' },
  attack_dead: { name: 'Ma Đòi Lượt', group: 'spirit', icon: 'Skull', play: 'turn', text: 'Kết thúc lượt, không rút. Người kế tiếp phải đi 3 lượt cho mỗi người đã chết (ít nhất 1).' },
  feed_dead: { name: 'Cúng Cô Hồn', group: 'spirit', icon: 'HandHeart', play: 'now', target: 'dead', text: 'Chọn một người đã chết: mọi người còn sống (trừ bạn) phải cho họ một lá. Đánh vào bất kỳ lúc nào.' },
  grave_robber: { name: 'Trộm Mộ', group: 'spirit', icon: 'Shovel', play: 'turn', text: 'Mỗi người đã chết còn bài trên tay phải chọn một lá xáo vào chồng bài.' },
  clone: { name: 'Nhân Bản', group: 'chaos', icon: 'Copy', play: 'turn', text: 'Có tác dụng y như lá đang nằm trên cùng chồng bài bỏ.' },

  // --- the altar -----------------------------------------------------------------
  godcat: { name: 'Thần Tài', group: 'sacred', icon: 'Sparkles', play: 'turn', text: 'Dùng như bất kỳ lá nào (trừ Không!). Dùng xong, Thần Tài lên bàn thờ.' },
  devil: { name: 'Ông Ba Bị', group: 'sacred', icon: 'Skull', play: 'never', text: 'Ngồi trên bàn thờ. Ai nhận phải trong Giao Thừa phải bỏ một Xô Nước, không thì nổ.' },
  armageddon: { name: 'Giao Thừa', group: 'sacred', icon: 'PartyPopper', play: 'turn', text: 'Chỉ đánh được khi Thần Tài đang trên bàn thờ: Thần Tài và Ông Ba Bị được trao cho hai người ngẫu nhiên. Kết thúc lượt.' },
};

export const KINDS = Object.keys(CARDS);
export const FOOD_KINDS = KINDS.filter((k) => CARDS[k].food && !CARDS[k].wild);
export const isFood = (kind) => Boolean(CARDS[kind]?.food);
/** Kinds Thần Tài and Nhân Bản may imitate. */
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
    name: 'Thần Tài & Ông Ba Bị',
    note: 'Bàn thờ, Giao Thừa và bói bài công khai',
    kinds: [...CORE, 'feral', 'godcat', 'devil', 'armageddon', 'raising_heck', 'reveal3', 'targeted_attack'],
  },
  'hoi-sinh': {
    name: 'Hồi Sinh',
    note: 'Người chết có thể quay lại',
    kinds: [...CORE, 'zombie', 'clairvoyance', 'attack_dead', 'feed_dead', 'grave_robber', 'clone', 'dig', 'shuffle_now', 'super_skip'],
  },
  'hon-loan': {
    name: 'Hỗn Loạn',
    note: 'Pháo Lép, Song Sinh, Két Sắt… nhiều bất ngờ',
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
 * (Pháo Lép counts as one); every player is dealt a Xô Nước and a few more go in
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
