// The figures players can pick in the lobby. Stylised toy-style stand-ins, not likenesses:
// each is recognisable by its outfit, colours and signature prop. The ids are stored on the
// player and sent over the wire, so they must stay stable. Models live in ./three/Figures.jsx.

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

const FIGURES = CHARACTERS.filter((c) => c.id !== "classic");
export const isCharacter = (id) => CHARACTERS.some((c) => c.id === id);

/**
 * The figure to draw for a player. Players who did not pick one (bots, older clients) get a
 * stable pick derived from their id, so everyone sees the same figure for them.
 */
export function resolveVariant(variant, playerId = "") {
  if (isCharacter(variant)) return variant;
  let hash = 0;
  for (const ch of String(playerId))
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return FIGURES[hash % FIGURES.length].id;
}
