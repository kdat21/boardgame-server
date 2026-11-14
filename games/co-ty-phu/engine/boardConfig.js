// Static board definition and the rule maths shared by the UI and the
// practice-mode engine. The live server stays authoritative: these helpers
// are only used to display prices/rents and to detect near-win states.

export const BOARD_SIZE = 32;
export const SIDE_LENGTH = 8;

export const TILE = {
  START: "start",
  ISLAND: "island",
  CHAMPIONSHIP: "championship",
  TOUR: "tour",
  CITY: "city",
  BEACH: "beach",
  SECRET: "secret",
  TAX: "tax",
};

export const CORNERS = { START: 0, ISLAND: 8, CHAMPIONSHIP: 16, TOUR: 24 };

export const RULES = {
  startingCash: 2000,
  salary: 300,
  bail: 200,
  tourFee: 100,
  taxRate: 0.1,
  islandTurns: 3,
  maxDoubles: 3,
  colorMonopoliesToWin: 3,
  actionSeconds: 20,
  beachBaseRent: 50,
  maxLevel: 4,
  sellRate: 0.7, // what the bank pays, as a share of a property's value
  firstLoopMaxLevel: 2,
  buyMaxLevel: 3,
};

export const ANIM = { stepMs: 190, diceMs: 1300 };

export const CURRENCY = "ƒ";
export const money = (n) =>
  `${CURRENCY}${Math.round(n ?? 0).toLocaleString("en-US")}`;

// Player-facing vocabulary lives here so the theme is editable in one place.
export const LABELS = {
  gameName: "",
  tagline: "",
  building: "Nhà",
  resort: "Khách sạn",
  beach: "Bãi biển",
  secret: "Cơ hội",
  escapeCard: "Thẻ thoát hiểm",
  rent: "phí",
  levels: ["Cắm cờ", "Nhà nhỏ", "Nhà vừa", "Nhà lớn", "Cao ốc"],
};

export const GROUPS = {
  brown: { name: "Vùng cao phía Bắc", color: "#9a3412" },
  pink: { name: "Đồng bằng Bắc Bộ", color: "#db2777" },
  green: { name: "Bắc Trung Bộ", color: "#059669" },
  blue: { name: "Cố đô – Sông Hàn", color: "#0284c7" },
  purple: { name: "Duyên hải miền Trung", color: "#7c3aed" },
  red: { name: "Nam Trung Bộ", color: "#dc2626" },
  gold: { name: "Miền Nam", color: "#ca8a04" },
  navy: { name: "Đại đô thị", color: "#1e3a8a" },
};

export const PLAYER_COLORS = [
  { id: "red", hex: "#ef4444" },
  { id: "blue", hex: "#3b82f6" },
  { id: "green", hex: "#22c55e" },
  { id: "amber", hex: "#f59e0b" },
  { id: "purple", hex: "#a855f7" },
  { id: "teal", hex: "#14b8a6" },
];

// The board, running the length of Vietnam from north to south.
export const VIETNAM_NORTH_TO_SOUTH_TILES = [
  {
    id: 0,
    name: "Cảng Hải Phòng",
    type: "start",
    subtitle: "Nhận ƒ300",
    landmarkId: "hai_phong_port",
    landmarkName: "Cảng Container Hải Phòng",
    attractionDesc:
      "Cửa ngõ giao thương đường biển lớn nhất miền Bắc với những cần cẩu đỏ khổng lồ.",
  },
  {
    id: 1,
    name: "Hà Giang",
    type: "property",
    group: "brown",
    price: 60,
    landmarkId: "lung_cu_flagpole",
    landmarkName: "Cột Cờ Lũng Cú & Đèo Mã Pí Lèng",
    attractionDesc:
      "Điểm cực Bắc thiêng liêng của Tổ quốc cùng cung đường đèo hùng vĩ bên dòng sông Nho Quế.",
  },
  {
    id: 2,
    name: "Sa Pa",
    type: "property",
    group: "brown",
    price: 80,
    landmarkId: "fansipan_peak",
    landmarkName: "Đỉnh Phan-xi-phăng",
    attractionDesc:
      "Nóc nhà Đông Dương cao 3.143m ẩn hiện trong biển mây và tuyến cáp treo xuyên núi.",
  },
  {
    id: 3,
    name: "Cao Bằng",
    type: "property",
    group: "brown",
    price: 100,
    landmarkId: "nui_thung_cao_bang",
    landmarkName: "Núi Thủng (Núi Mắt Thần)",
    attractionDesc:
      "Ngọn núi độc đáo với lỗ thủng tròn khổng lồ xuyên qua vách đá giữa thảo nguyên xanh mướt vùng non nước Cao Bằng.",
  },
  {
    id: 4,
    name: "Vịnh Hạ Long",
    type: "beach",
    price: 200,
    landmarkId: "ha_long_bay",
    landmarkName: "Hòn Trống Mái & Vịnh Hạ Long",
    attractionDesc:
      "Kỳ quan thiên nhiên thế giới với hàng nghìn đảo đá vôi kỳ vĩ trên làn nước ngọc bích.",
  },
  {
    id: 5,
    name: "Phú Thọ",
    type: "property",
    group: "pink",
    price: 110,
    landmarkId: "hung_kings_temple",
    landmarkName: "Khu Di Tích Lịch Sử Đền Hùng",
    attractionDesc:
      "Vùng đất Tổ linh thiêng trên núi Nghĩa Lĩnh với quần thể đền chùa cổ kính thờ phụng các Vua Hùng dựng nước.",
  },
  {
    id: 6,
    name: "Hưng Yên",
    type: "property",
    group: "pink",
    price: 110,
    landmarkId: "pho_hien_temple",
    landmarkName: "Văn Miếu Xích Đằng & Phố Hiến",
    attractionDesc:
      "Thương cảng cổ sầm uất 'Thứ nhất Kinh Kỳ, thứ nhì Phố Hiến' trứ danh nhãn lồng.",
  },
  {
    id: 7,
    name: "Ninh Bình",
    type: "property",
    group: "pink",
    price: 120,
    landmarkId: "trang_an_boats",
    landmarkName: "Quần Thể Danh Thắng Tràng An",
    attractionDesc:
      "Vịnh Hạ Long trên cạn với hệ thống hang động xuyên thủy và những con đò nan.",
  },
  {
    id: 8,
    name: "Campuchia",
    type: "island",
    subtitle: "Mắc cạn",
    landmarkId: "angkor_border",
    landmarkName: "Cửa Khẩu Quốc Tế",
    attractionDesc:
      "Kẹt lại nơi đất khách — đổ xúc xắc đôi hoặc nộp phí để quay về hành trình.",
  },
  {
    id: 9,
    name: "Tà Xùa",
    type: "property",
    group: "green",
    price: 80,
    landmarkId: "ta_xua_cloud_sea",
    landmarkName: "Sống Lưng Khủng Long & Biển Mây Tà Xùa",
    attractionDesc:
      "Thiên đường săn mây vùng Tây Bắc nổi tiếng với sống núi hẹp uốn lượn như sống lưng khủng long giữa biển mây bồng bềnh.",
  },
  {
    id: 10,
    name: "Vinh",
    type: "property",
    group: "green",
    price: 150,
    landmarkId: "lang_sen_lotus",
    landmarkName: "Làng Sen Quê Bác & Núi Quyết",
    attractionDesc:
      "Vùng đất địa linh nhân kiệt bên dòng sông Lam với những hồ sen thơm ngát.",
  },
  {
    id: 11,
    name: "Phong Nha",
    type: "property",
    group: "green",
    price: 160,
    landmarkId: "son_doong_cave",
    landmarkName: "Hang Sơn Đoòng",
    attractionDesc:
      "Hang động tự nhiên lớn nhất thế giới với hệ sinh thái rừng nguyên sinh và giếng trời kỳ ảo.",
  },
  {
    id: 12,
    name: "Bãi Biển Sầm Sơn",
    type: "beach",
    price: 200,
    landmarkId: "hon_trong_mai_sam_son",
    landmarkName: "Hòn Trống Mái & Bãi Biển Sầm Sơn",
    attractionDesc:
      "Bãi biển sôi động bậc nhất Bắc Trung Bộ nổi tiếng với truyền thuyết Hòn Trống Mái trên núi Trường Lệ.",
  },
  {
    id: 13,
    name: "Cơ hội",
    type: "secret",
    landmarkId: "secret_scroll",
    landmarkName: "Thẻ Cơ Hội",
    attractionDesc:
      "Rút một thẻ bất ngờ để nhận thưởng hoặc thử thách ngẫu nhiên.",
  },
  {
    id: 14,
    name: "Huế",
    type: "property",
    group: "blue",
    price: 180,
    landmarkId: "ngo_mon_hue",
    landmarkName: "Ngọ Môn – Đại Nội Huế",
    attractionDesc:
      "Cố đô trầm mặc bên dòng sông Hương thơ mộng với kiến trúc cung đình triều Nguyễn.",
  },
  {
    id: 15,
    name: "Đà Nẵng",
    type: "property",
    group: "blue",
    price: 200,
    landmarkId: "golden_bridge",
    landmarkName: "Cầu Vàng Bà Nà Hills",
    attractionDesc:
      "Cây cầu đi bộ trên không nổi tiếng thế giới được nâng đỡ bởi đôi bàn tay đá khổng lồ.",
  },
  {
    id: 16,
    name: "Tổ chức SEA Games",
    type: "championship",
    subtitle: "Nhân đôi phí",
    landmarkId: "sea_games_torch",
    landmarkName: "Đài Đuốc SEA Games",
    attractionDesc:
      "Đăng cai đại hội thể thao khu vực giúp nhân đôi giá trị và phí tham quan một địa danh.",
  },
  {
    id: 17,
    name: "Hội An",
    type: "property",
    group: "purple",
    price: 220,
    landmarkId: "chua_cau_hoi_an",
    landmarkName: "Chùa Cầu & Phố Cổ Đèn Lồng",
    attractionDesc:
      "Thương cảng cổ rực rỡ ánh đèn lồng bên dòng sông Hoài cùng biểu tượng Chùa Cầu trăm tuổi.",
  },
  {
    id: 18,
    name: "Quy Nhơn",
    type: "property",
    group: "purple",
    price: 240,
    landmarkId: "eo_gio_quy_nhon",
    landmarkName: "Eo Gió & Tháp Đôi Chămpa",
    attractionDesc:
      "Cung đường ven biển ôm trọn vịnh xanh ngọc bích cùng di sản tháp Chăm cổ kính.",
  },
  {
    id: 19,
    name: "Bãi Biển Kỳ Co",
    type: "beach",
    price: 200,
    landmarkId: "ky_co_pier",
    landmarkName: "Cầu Gỗ & Bãi Biển Kỳ Co",
    attractionDesc:
      "Thiên đường biển đảo với làn nước hai màu trong vắt, bãi cát vàng và cây cầu gỗ vươn ra vịnh.",
  },
  {
    id: 20,
    name: "Cơ hội",
    type: "secret",
    landmarkId: "secret_scroll",
    landmarkName: "Thẻ Cơ Hội",
    attractionDesc:
      "Rút một thẻ bất ngờ để nhận thưởng hoặc thử thách ngẫu nhiên.",
  },
  {
    id: 21,
    name: "Nha Trang",
    type: "property",
    group: "red",
    price: 260,
    landmarkId: "ponagar_tower",
    landmarkName: "Tháp Bà Ponagar",
    attractionDesc:
      "Quần thể đền tháp Chămpa linh thiêng tọa lạc trên đồi Cù Lao nhìn ra vịnh biển Nha Trang.",
  },
  {
    id: 22,
    name: "Đà Lạt",
    type: "property",
    group: "red",
    price: 270,
    landmarkId: "lam_vien_artichoke",
    landmarkName: "Quảng Trường Lâm Viên & Nụ Hoa Atisô",
    attractionDesc:
      "Thành phố ngàn hoa mộng mơ trên cao nguyên Lâm Viên với biểu tượng bông hoa Dã Quỳ và nụ Atisô kính.",
  },
  {
    id: 23,
    name: "Mũi Né",
    type: "property",
    group: "red",
    price: 280,
    landmarkId: "mui_ne_sand_dunes",
    landmarkName: "Đồi Cát Bay & Bàu Trắng",
    attractionDesc:
      "Tiểu sa mạc quyến rũ với những triền cát đỏ, cát trắng đổi hình dáng theo từng cơn gió biển.",
  },
  {
    id: 24,
    name: "Siêu Metro",
    type: "world_tour",
    subtitle: "Đi tới bất kỳ đâu",
    landmarkId: "super_metro_train",
    landmarkName: "Tàu Cao Tốc Bắc – Nam",
    attractionDesc:
      "Khởi hành trên tuyến siêu tốc kết nối xuyên Việt để bay thẳng đến bất kỳ ô nào trên bàn cờ.",
  },
  {
    id: 25,
    name: "Vũng Tàu",
    type: "property",
    group: "gold",
    price: 300,
    landmarkId: "vung_tau_christ_statue",
    landmarkName: "Tượng Chúa Kitô Vua Núi Nhỏ",
    attractionDesc:
      "Bức tượng sừng sững trên đỉnh núi Nhỏ dang rộng vòng tay hướng ra biển Đông.",
  },
  {
    id: 26,
    name: "Cần Thơ",
    type: "property",
    group: "gold",
    price: 310,
    landmarkId: "cai_rang_market",
    landmarkName: "Chợ Nổi Cái Răng",
    attractionDesc:
      "Nét văn hóa sông nước đặc trưng miền Tây với hàng trăm ghe xuồng tấp nập treo cây bẹo.",
  },
  {
    id: 27,
    name: "Bãi Sao Phú Quốc",
    type: "beach",
    price: 200,
    landmarkId: "bai_sao_palm",
    landmarkName: "Cây Dừa Nghiêng Bãi Sao",
    attractionDesc:
      "Bãi cát trắng mịn như kem cùng hàng dừa nghiêng mình soi bóng xuống làn nước xanh ngọc.",
  },
  {
    id: 28,
    name: "Cơ hội",
    type: "secret",
    landmarkId: "secret_scroll",
    landmarkName: "Thẻ Cơ Hội",
    attractionDesc:
      "Rút một thẻ bất ngờ để nhận thưởng hoặc thử thách ngẫu nhiên.",
  },
  {
    id: 29,
    name: "Ông can",
    type: "tax",
    subtitle: "–10% tài sản",
    landmarkId: "traffic_checkpoint",
    landmarkName: "Trạm Kiểm Soát",
    attractionDesc:
      "Kiểm tra giấy tờ đột xuất — nộp phạt 10% tổng tài sản (tiền mặt và bất động sản) để tiếp tục lưu thông.",
  },
  {
    id: 30,
    name: "Hà Nội",
    type: "property",
    group: "navy",
    price: 360,
    landmarkId: "turtle_tower_hanoi",
    landmarkName: "Tháp Rùa & Hồ Hoàn Kiếm",
    attractionDesc:
      "Trái tim ngàn năm văn hiến của Thủ đô với Tháp Rùa cổ kính soi bóng giữa lòng Hồ Gươm.",
  },
  {
    id: 31,
    name: "TP. Hồ Chí Minh",
    type: "property",
    group: "navy",
    price: 400,
    landmarkId: "landmark_81_saigon",
    landmarkName: "Tòa Tháp Landmark 81 & Chợ Bến Thành",
    attractionDesc:
      "Đô thị năng động bậc nhất cả nước nổi bật với tòa tháp cao nhất Việt Nam vươn tầm bầu trời.",
  },
];

// The tile list uses its own type names; the rest of the app uses TILE.*.
const TYPE_ALIASES = { property: TILE.CITY, world_tour: TILE.TOUR };

export const BOARD = VIETNAM_NORTH_TO_SOUTH_TILES.map(
  ({ id, type, ...rest }) => ({
    ...rest,
    type: TYPE_ALIASES[type] ?? type,
    index: id,
    side: Math.floor(id / SIDE_LENGTH),
  }),
);

export const createTiles = () =>
  BOARD.map((t) => ({
    ...t,
    ownerId: null,
    buildingLevel: 0,
    championshipMultiplier: 1,
    rentScale: 1, // set by Cơ hội cards: 1.2 / 0.85 of the normal rent, per property
    blackout: 0, // > 0: power is out, no rent until the owner has passed the start tile this many more times
  }));

export const isProperty = (t) => t.type === TILE.CITY || t.type === TILE.BEACH;

// --- Layout -----------------------------------------------------------------
// Index 0 sits bottom-right; play runs clockwise (left along the bottom edge).
export function gridPos(index) {
  const side = Math.floor(index / SIDE_LENGTH);
  const k = index % SIDE_LENGTH;
  if (side === 0) return { row: 9, col: 9 - k };
  if (side === 1) return { row: 9 - k, col: 1 };
  if (side === 2) return { row: 1, col: 1 + k };
  return { row: 1 + k, col: 9 };
}

// --- Economy ----------------------------------------------------------------
const RENT_FACTORS = [0.1, 0.3, 0.6, 1.0, 1.6];

/** Cost of the single step that reaches `level` (1-3 houses, 4 = hotel). */
export const stepCost = (tile, level) =>
  level >= RULES.maxLevel ? tile.price : Math.round(tile.price * 0.5);

export function upgradeCost(tile, fromLevel, toLevel) {
  let total = 0;
  for (let l = fromLevel + 1; l <= toLevel; l++) total += stepCost(tile, l);
  return total;
}

export const tileValue = (tile) =>
  tile.type === TILE.CITY
    ? tile.price + upgradeCost(tile, 0, tile.buildingLevel || 0)
    : tile.price || 0;

// Level 0 is bare land marked with the owner's flag; 4 is the top level (a skyscraper).
/** Highest level a player may buy straight away: lower during their first trip round the board. */
export const maxBuyLevel = (laps) =>
  (laps || 0) < 1 ? RULES.firstLoopMaxLevel : RULES.buyMaxLevel;
/** Highest level the owner can build up to from `level`: 3, and only from a level-3 house on to the top. */
export const maxUpgradeLevel = (level) =>
  level < RULES.buyMaxLevel ? RULES.buyMaxLevel : RULES.maxLevel;
/** Price of a city bought directly at `level`. */
export const buyCost = (tile, level = 0) =>
  tile.price + upgradeCost(tile, 0, level);
/** What the bank pays when the owner sells the tile. */
export const sellValue = (tile) => Math.round(tileValue(tile) * RULES.sellRate);

export const buyoutCost = (tile) => tileValue(tile) * 2;

export function championshipFactor(tile) {
  const m = tile.championshipMultiplier;
  if (m === true) return 2;
  return Number(m) > 1 ? Number(m) : 1;
}

export const ownsGroup = (tiles, group, ownerId) =>
  tiles.every((t) => t.group !== group || t.ownerId === ownerId);

export function rentFor(tile, tiles) {
  if (!tile.ownerId || tile.blackout > 0) return 0;
  let rent;
  if (tile.type === TILE.BEACH) {
    const owned = tiles.filter(
      (t) => t.type === TILE.BEACH && t.ownerId === tile.ownerId,
    ).length;
    rent = RULES.beachBaseRent * 2 ** Math.max(0, owned - 1);
  } else if (tile.type === TILE.CITY) {
    const base = tile.price * RENT_FACTORS[tile.buildingLevel || 0];
    const groupBonus = ownsGroup(tiles, tile.group, tile.ownerId) ? 2 : 1;
    rent = Math.round(base * groupBonus * championshipFactor(tile));
  } else return 0;
  // Card-driven rent changes are rounded to the nearest ten.
  const scale = tile.rentScale ?? 1;
  return scale === 1 ? rent : Math.round((rent * scale) / 10) * 10;
}

export const playerAssets = (player, tiles) =>
  (player.cash || 0) +
  tiles
    .filter((t) => t.ownerId === player.id)
    .reduce((sum, t) => sum + tileValue(t), 0);

// --- Instant-victory tracking -----------------------------------------------
export const WIN_REASONS = {
  color: "Độc quyền 3 nhóm màu",
  line: "Độc quyền trọn một cạnh bàn cờ",
  beach: "Độc quyền cả 4 bãi biển",
  last_standing: "Người chơi cuối cùng trụ lại",
};

/**
 * Where a player stands on the three instant-win conditions.
 * `near` lists conditions that are exactly one tile from completion, with the
 * tile index that would finish them.
 */
export function monopolyProgress(playerId, tiles) {
  const mine = (t) => t.ownerId === playerId;

  const groups = Object.keys(GROUPS).map((id) => {
    const members = tiles.filter((t) => t.group === id);
    const missing = members.filter((t) => !mine(t)).map((t) => t.index);
    return {
      id,
      total: members.length,
      owned: members.length - missing.length,
      missing,
    };
  });
  const completeColors = groups.filter((g) => g.missing.length === 0).length;

  const lines = [0, 1, 2, 3].map((side) => {
    const members = tiles.filter((t) => t.side === side && isProperty(t));
    const missing = members.filter((t) => !mine(t)).map((t) => t.index);
    return {
      side,
      total: members.length,
      owned: members.length - missing.length,
      missing,
    };
  });
  const bestLine = lines.reduce((a, b) => (b.owned > a.owned ? b : a));

  const beachTiles = tiles.filter((t) => t.type === TILE.BEACH);
  const beachMissing = beachTiles.filter((t) => !mine(t)).map((t) => t.index);

  let won = null;
  if (completeColors >= RULES.colorMonopoliesToWin) won = "color";
  else if (lines.some((l) => l.missing.length === 0)) won = "line";
  else if (beachMissing.length === 0) won = "beach";

  const near = [];
  if (!won) {
    if (completeColors === RULES.colorMonopoliesToWin - 1) {
      groups
        .filter((g) => g.missing.length === 1)
        .forEach((g) => near.push({ type: "color", tileIndex: g.missing[0] }));
    }
    lines
      .filter((l) => l.missing.length === 1)
      .forEach((l) => near.push({ type: "line", tileIndex: l.missing[0] }));
    if (beachMissing.length === 1)
      near.push({ type: "beach", tileIndex: beachMissing[0] });
  }

  return {
    groups,
    completeColors,
    lines,
    bestLine,
    beaches: beachTiles.length - beachMissing.length,
    beachTotal: beachTiles.length,
    near,
    won,
  };
}
