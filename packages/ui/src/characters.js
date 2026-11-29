// The figures players can pick in the lobby. Stylised toy-style stand-ins, not likenesses:
// each is recognisable by its outfit, colours and signature prop. The ids are stored on the
// player and sent over the wire, so they must stay stable. Models live in ./three/Figures.jsx.
//
// Two kinds:
//   person  a character figure, offered in every game's character select
//   piece   a board-game piece (e.g. the horse), painted in the player's colour; offered
//           only by games that ask for it (see characterChoices / characterSelect)

export const CHARACTERS = [
  // { id: "classic", name: "Quân cờ" },
  { id: "messi", name: "Messi" },
  { id: "ronaldo", name: "Ronaldo" },
  { id: "naruto", name: "Naruto" },
  { id: "sasuke", name: "Sasuke" },
  { id: "sakura", name: "Sakura" },
  { id: "doraemon", name: "Doraemon" },
  { id: "nobita", name: "Nobita" },
  { id: "xuka", name: "Xuka" },
  { id: "trump", name: "Donald Trump" },
  { id: "vuong", name: "Phạm Nhật Vượng" },
  { id: "ironman", name: "Iron Man" },
  { id: "captain", name: "Captain America" },
  { id: "thor", name: "Thor" },
  { id: "batman", name: "Batman" },
  { id: "superman", name: "Superman" },
  { id: "wonderwoman", name: "Wonder Woman" },
  { id: "jensen", name: "Jensen Huang" },
  { id: "kratos", name: "Kratos" },
  { id: "spiderman", name: "Spider-Man" },
];

/** Board-game pieces a game can offer alongside the characters. */
export const PIECES = [{ id: "horse", name: "Ngựa", tag: "Quân cờ", kind: "piece" }];

const ALL = [...CHARACTERS, ...PIECES];
export const isCharacter = (id) => ALL.some((c) => c.id === id);
export const isPiece = (id) => PIECES.some((c) => c.id === id);

/**
 * The list a game's lobby offers: every character, plus the pieces it names,
 * with `defaultId` first. A piece given as `defaultId` is included automatically.
 */
export function characterChoices({ defaultId = CHARACTERS[0].id, pieces = [] } = {}) {
  const wanted = new Set([...pieces, defaultId]);
  const list = [...PIECES.filter((p) => wanted.has(p.id)), ...CHARACTERS];
  const first = list.find((c) => c.id === defaultId);
  return first ? [first, ...list.filter((c) => c !== first)] : list;
}

/**
 * The figure to draw for a player. Players who did not pick one (bots, older clients) get
 * `fallback` when the game gives one; otherwise a stable pick derived from their id, so
 * everyone sees the same figure for them.
 */
export function resolveVariant(variant, playerId = "", fallback = null) {
  if (isCharacter(variant)) return variant;
  if (fallback) return fallback;
  let hash = 0;
  for (const ch of String(playerId))
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CHARACTERS[hash % CHARACTERS.length].id;
}
