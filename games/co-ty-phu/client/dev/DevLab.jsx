// Developer workspace for Cờ Tỷ Phú, at /co-ty-phu/dev.
// It drives the same store the real game renders from, so every animation, tile and
// overlay can be poked at without playing a match. Nothing here talks to a server.
import { useEffect, useState } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import {
  ANIM,
  BOARD_SIZE,
  CORNERS,
  GROUPS,
  LABELS,
  PLAYER_COLORS,
  RULES,
  TILE,
  WIN_REASONS,
  createTiles,
  isProperty,
} from "@games/co-ty-phu-engine";
import { useSession } from "@boardgames/client-core";
import { CHARACTERS, ViewToggle } from "@boardgames/ui";
import { useGameStore } from "../store/gameStore";
import GameStage from "../components/GameStage";
import "../game.css";

const NAMES = ["Bạn", "Bot 1", "Bot 2", "Bot 3"];
const PHASES = ["rolling", "moving", "action_modal", "select_tile", "ended"];
const store = () => useGameStore.getState();
const set = (patch) => useGameStore.setState(patch);
const idOf = (i) => `p${i + 1}`;

function seed(count = 4) {
  store().resetGame();
  const players = Array.from({ length: count }, (_, i) => ({
    id: idOf(i),
    name: NAMES[i],
    color: PLAYER_COLORS[i].hex,
    cash: RULES.startingCash,
    position: 0,
    isBot: i > 0,
    lostIslandTurns: 0,
    worldTourActive: false,
    escapeCards: 0,
    bankrupt: false,
    connected: true,
  }));
  useSession.setState({ myId: "p1" });
  set({
    players,
    tiles: createTiles(),
    currentTurnPlayerId: "p1",
    gamePhase: "rolling",
    dice: [3, 4],
    displayPositions: Object.fromEntries(players.map((p) => [p.id, 0])),
    moving: {},
    flights: [],
    log: [{ id: 1, text: "Dev lab sẵn sàng.", tone: "good" }],
  });
}

const patchPlayer = (id, patch) => store().patchPlayer(id, patch);
const teleport = (id, to) => {
  patchPlayer(id, { position: to });
  set((s) => ({ displayPositions: { ...s.displayPositions, [id]: to } }));
};
const walk = (id, steps) => {
  const from = store().displayPositions[id] ?? 0;
  store().animateMove({ playerId: id, from, to: (from + steps) % BOARD_SIZE });
};

// --- tiny UI kit -----------------------------------------------------------------
const field =
  "rounded bg-sea-950 px-2 py-1 text-xs text-white outline-none ring-1 ring-sea-700 focus:ring-brass";
const btn =
  "rounded-md bg-sea-700 px-2 py-1 text-xs font-semibold hover:bg-sea-600 active:scale-95";
const btnGold =
  "rounded-md bg-brass px-2 py-1 text-xs font-bold text-ink hover:bg-[#f0c874] active:scale-95";

function Section({ title, children, open = false }) {
  return (
    <details
      open={open}
      className="rounded-lg border border-sea-700 bg-sea-900/80"
    >
      <summary className="cursor-pointer select-none px-3 py-2 text-sm font-bold text-brass">
        {title}
      </summary>
      <div className="space-y-2 border-t border-sea-700 p-3">{children}</div>
    </details>
  );
}
const Row = ({ children, label }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {label && (
      <span className="w-16 shrink-0 text-[11px] text-sea-300">{label}</span>
    )}
    {children}
  </div>
);
const Select = ({ value, onChange, options }) => (
  <select
    className={field}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

// --- sections --------------------------------------------------------------------
function TileSection({ players, tiles }) {
  const hovered = useGameStore((s) => s.hoveredTile);
  const [sel, setSel] = useState(1);
  useEffect(() => {
    if (hovered != null) setSel(hovered);
  }, [hovered]);
  // Keep the diorama's spotlight on the tile picked here.
  useEffect(() => {
    set({ selectedTile: sel });
  }, [sel]);
  const tile = tiles[sel];
  const patch = (p) => store().patchTile(sel, p);
  const city = tile.type === TILE.CITY;
  const owners = [
    { value: "", label: "Không ai" },
    ...players.map((p) => ({ value: p.id, label: p.name })),
  ];
  const [bulkLevel, setBulkLevel] = useState(2);

  const showcase = () =>
    store().setTiles((t) =>
      isProperty(t)
        ? {
            ...t,
            ownerId: players[t.index % players.length].id,
            buildingLevel: t.type === TILE.CITY ? t.index % 5 : 0,
          }
        : t,
    );

  return (
    <Section title="Ô đất" open>
      <Row label="Chọn ô">
        <Select
          value={sel}
          onChange={(v) => setSel(Number(v))}
          options={tiles.map((t) => ({
            value: t.index,
            label: `${t.index} · ${t.name}`,
          }))}
        />
      </Row>
      <div className="text-[11px] text-sea-300">
        {tile.type}
        {tile.group && ` · ${GROUPS[tile.group]?.name}`} · landmark:{" "}
        {tile.landmarkId}. (Click một ô trên bàn để chọn.)
      </div>
      {isProperty(tile) && (
        <Row label="Chủ sở hữu">
          <Select
            value={tile.ownerId ?? ""}
            onChange={(v) =>
              patch({
                ownerId: v || null,
                buildingLevel: v ? tile.buildingLevel : 0,
              })
            }
            options={owners}
          />
        </Row>
      )}
      {city && (
        <Row label="Cấp">
          {[0, 1, 2, 3, 4].map((l) => (
            <button
              key={l}
              className={tile.buildingLevel === l ? btnGold : btn}
              onClick={() =>
                patch({
                  buildingLevel: l,
                  ownerId: tile.ownerId ?? players[0].id,
                })
              }
            >
              {LABELS.levels[l]}
            </button>
          ))}
        </Row>
      )}
      {city && (
        <Row label="SEA Games">
          <button
            className={btn}
            onClick={() =>
              store().setTiles((t) => ({
                ...t,
                championshipMultiplier:
                  t.index === sel && t.championshipMultiplier !== 2 ? 2 : 1,
              }))
            }
          >
            Bật / tắt ×2 (HostMarker)
          </button>
        </Row>
      )}
      {isProperty(tile) && (
        <Row label="Hiệu ứng">
          <button className={btn} onClick={() => patch({ blackout: tile.blackout > 0 ? 0 : 3 })}>
            {tile.blackout > 0 ? "Có điện lại" : "Mất điện ×3"}
          </button>
          <button className={btn} onClick={() => patch({ rentScale: 1.2 })}>Phí 120%</button>
          <button className={btn} onClick={() => patch({ rentScale: 0.85 })}>Phí 85%</button>
          <button className={btn} onClick={() => patch({ rentScale: 1 })}>Phí 100%</button>
        </Row>
      )}
      <hr className="border-sea-700" />
      <Row label="Hàng loạt">
        <button className={btn} onClick={showcase}>
          Mọi cấp, nhiều chủ
        </button>
        <button
          className={btn}
          onClick={() =>
            store().setTiles((t) => ({
              ...t,
              ownerId: null,
              buildingLevel: 0,
              championshipMultiplier: 1,
            }))
          }
        >
          Xoá hết
        </button>
      </Row>
      <Row label="Cho Bạn tất cả">
        <Select
          value={bulkLevel}
          onChange={(v) => setBulkLevel(Number(v))}
          options={[0, 1, 2, 3, 4].map((l) => ({
            value: l,
            label: `cấp ${l}`,
          }))}
        />
        <button
          className={btn}
          onClick={() =>
            store().setTiles((t) =>
              isProperty(t)
                ? {
                    ...t,
                    ownerId: "p1",
                    buildingLevel: t.type === TILE.CITY ? bulkLevel : 0,
                  }
                : t,
            )
          }
        >
          Áp dụng
        </button>
      </Row>
      <Row label="Gần thắng">
        <button className={btn} onClick={() => nearWin("color")}>
          3 nhóm màu −1
        </button>
        <button className={btn} onClick={() => nearWin("beach")}>
          Bãi biển −1
        </button>
        <button className={btn} onClick={() => nearWin("line")}>
          Cạnh bàn −1
        </button>
      </Row>
    </Section>
  );
}

function nearWin(kind) {
  const tiles = store().tiles;
  let owned;
  if (kind === "color") {
    const ids = Object.keys(GROUPS).slice(0, 3);
    owned = ids.flatMap((g) =>
      tiles.filter((t) => t.group === g).map((t) => t.index),
    );
  } else if (kind === "beach")
    owned = tiles.filter((t) => t.type === TILE.BEACH).map((t) => t.index);
  else
    owned = tiles
      .filter((t) => isProperty(t) && t.index > 8 && t.index < 16)
      .map((t) => t.index);
  const missing = owned[owned.length - 1];
  store().setTiles((t) =>
    owned.includes(t.index) && t.index !== missing
      ? { ...t, ownerId: "p1" }
      : t.index === missing
        ? { ...t, ownerId: null, buildingLevel: 0 }
        : t,
  );
}

function PlayerSection({ players, tiles }) {
  const turn = useGameStore((s) => s.currentTurnPlayerId);
  const positions = useGameStore((s) => s.displayPositions);
  const [steps, setSteps] = useState(5);
  return (
    <Section title="Người chơi & quân cờ" open>
      <Row label="Số bước">
        <input
          type="number"
          min={1}
          max={31}
          className={`${field} w-16`}
          value={steps}
          onChange={(e) => setSteps(Number(e.target.value))}
        />
        <button
          className={btn}
          onClick={() =>
            players.forEach((p, i) =>
              setTimeout(() => walk(p.id, steps), i * 100),
            )
          }
        >
          Cả nhóm đi
        </button>
        <button
          className={btn}
          onClick={() => players.forEach((p) => teleport(p.id, 1))}
        >
          Dồn vào ô 1
        </button>
        <button
          className={btn}
          onClick={() => players.forEach((p) => teleport(p.id, 0))}
        >
          Về xuất phát
        </button>
      </Row>
      {players.map((p) => (
        <div
          key={p.id}
          className="space-y-1.5 rounded-md bg-sea-950/60 p-2"
          style={{ borderLeft: `4px solid ${p.color}` }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>
              {p.name} · ô {positions[p.id] ?? p.position}
            </span>
            <button
              className={turn === p.id ? btnGold : btn}
              onClick={() => set({ currentTurnPlayerId: p.id })}
            >
              Lượt
            </button>
          </div>
          <Row>
            <button className={btn} onClick={() => walk(p.id, 1)}>
              +1
            </button>
            <button className={btn} onClick={() => walk(p.id, steps)}>
              +{steps}
            </button>
            <button className={btn} onClick={() => walk(p.id, BOARD_SIZE)}>
              1 vòng
            </button>
            <Select
              value={positions[p.id] ?? p.position}
              onChange={(v) => teleport(p.id, Number(v))}
              options={tiles.map((t) => ({
                value: t.index,
                label: `→ ${t.index} ${t.name}`,
              }))}
            />
          </Row>
          <Row label="Nhân vật">
            <Select
              value={p.variant ?? ""}
              onChange={(v) => patchPlayer(p.id, { variant: v || null })}
              options={[
                { value: "", label: "Tự động" },
                ...CHARACTERS.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </Row>
          <Row>
            <input
              type="number"
              className={`${field} w-20`}
              value={p.cash}
              onChange={(e) =>
                patchPlayer(p.id, { cash: Number(e.target.value) })
              }
            />
            <button
              className={btn}
              onClick={() => patchPlayer(p.id, { bankrupt: !p.bankrupt })}
            >
              {p.bankrupt ? "Hồi sinh" : "Phá sản"}
            </button>
            <button
              className={btn}
              onClick={() =>
                patchPlayer(p.id, {
                  lostIslandTurns: p.lostIslandTurns ? 0 : RULES.islandTurns,
                })
              }
            >
              Campuchia
            </button>
            <button
              className={btn}
              onClick={() =>
                patchPlayer(p.id, { worldTourActive: !p.worldTourActive })
              }
            >
              Metro
            </button>
            <button
              className={btn}
              onClick={() =>
                patchPlayer(p.id, { escapeCards: (p.escapeCards + 1) % 3 })
              }
            >
              Thẻ thoát {p.escapeCards}
            </button>
            <button
              className={btn}
              onClick={() =>
                patchPlayer(p.id, { connected: p.connected === false })
              }
            >
              {p.connected === false ? "Nối lại" : "Mất kết nối"}
            </button>
          </Row>
        </div>
      ))}
    </Section>
  );
}

function FlowSection({ players }) {
  const ends = [
    { value: "bank", label: "Ngân hàng" },
    ...players.map((p) => ({ value: p.id, label: p.name })),
  ];
  const [from, setFrom] = useState("p1");
  const [to, setTo] = useState("bank");
  const [amount, setAmount] = useState(200);
  const fire = (f, t, a = amount) =>
    store().addFlight({ from: f, to: t, amount: a });
  return (
    <Section title="Dòng tiền (hiệu ứng)">
      <Row label="Từ">
        <Select value={from} onChange={setFrom} options={ends} />
      </Row>
      <Row label="Đến">
        <Select value={to} onChange={setTo} options={ends} />
      </Row>
      <Row label="Số tiền">
        <input
          type="number"
          className={`${field} w-20`}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
        <button className={btnGold} onClick={() => fire(from, to)}>
          Bắn
        </button>
      </Row>
      <Row label="Nhanh">
        <button className={btn} onClick={() => fire("p1", "bank", 200)}>
          Bạn → NH
        </button>
        <button className={btn} onClick={() => fire("bank", "p1", 300)}>
          NH → Bạn
        </button>
        <button className={btn} onClick={() => fire("p1", "p2", 120)}>
          Bạn → Bot 1
        </button>
        <button className={btn} onClick={() => fire("p3", "p1", 90)}>
          Bot 2 → Bạn
        </button>
      </Row>
    </Section>
  );
}

function DiceSection({ players }) {
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const faces = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: n }));
  const roll = (x, y, thenWalk) => {
    store().showRoll([x, y]);
    set({ gamePhase: "moving" });
    if (thenWalk) {
      const id = store().currentTurnPlayerId;
      setTimeout(() => walk(id, x + y), ANIM.diceMs);
    }
  };
  return (
    <Section title="Xúc xắc">
      <Row label="Mặt">
        <Select value={a} onChange={(v) => setA(Number(v))} options={faces} />
        <Select value={b} onChange={(v) => setB(Number(v))} options={faces} />
        <button className={btnGold} onClick={() => roll(a, b, false)}>
          Đổ
        </button>
        <button className={btn} onClick={() => roll(a, b, true)}>
          Đổ + đi
        </button>
      </Row>
      <Row>
        <button
          className={btn}
          onClick={() =>
            roll(
              1 + Math.floor(Math.random() * 6),
              1 + Math.floor(Math.random() * 6),
              true,
            )
          }
        >
          Ngẫu nhiên + đi
        </button>
        <button
          className={btn}
          onClick={() => {
            roll(4, 4, false);
            set({ doublesCount: 1 });
          }}
        >
          Đôi 4-4
        </button>
      </Row>
    </Section>
  );
}

function PhaseSection({ players }) {
  const phase = useGameStore((s) => s.gamePhase);
  const turn = useGameStore((s) => s.currentTurnPlayerId);
  const tiles = useGameStore((s) => s.tiles);
  const first = (type) =>
    tiles.find((t) => t.type === type && !t.ownerId) ??
    tiles.find((t) => t.type === type);

  const stage = (fn) => {
    set({ currentTurnPlayerId: "p1", pendingAction: null });
    fn();
  };
  const onTile = (t, extra = {}) => {
    teleport("p1", t.index);
    set({ gamePhase: "action_modal", ...extra });
  };
  const city = () =>
    tiles.find((t) => t.type === TILE.CITY && t.index > 8 && t.index < 16);

  return (
    <Section title="Pha chơi & hộp thoại" open>
      <Row label="Pha">
        <Select
          value={phase}
          onChange={(v) => set({ gamePhase: v, pendingAction: null })}
          options={PHASES.map((p) => ({ value: p, label: p }))}
        />
        <Select
          value={turn ?? ""}
          onChange={(v) => set({ currentTurnPlayerId: v })}
          options={players.map((p) => ({
            value: p.id,
            label: `Lượt ${p.name}`,
          }))}
        />
      </Row>
      <Row label="Hộp thoại">
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().patchTile(t.index, { ownerId: null, buildingLevel: 0 });
              onTile(t);
            })
          }
        >
          Mua đất
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().patchTile(t.index, { ownerId: null, buildingLevel: 0 });
              onTile(t, { pendingAction: { type: 'buy', playerId: 'p1', tileIndex: t.index, maxLevel: 2, deadline: Date.now() + 20000 } });
            })
          }
        >
          Mua (vòng đầu)
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().setTiles((x) => (x.index >= t.index && x.index <= t.index + 2 && x.type === TILE.CITY ? { ...x, ownerId: 'p1', buildingLevel: 4 } : x));
              patchPlayer('p1', { cash: 100 });
              onTile(t, { pendingAction: { type: 'sell', playerId: 'p1', tileIndex: t.index, debt: 900, creditorId: 'p2', deadline: Date.now() + 20000 } });
            })
          }
        >
          Bán tài sản
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().patchTile(t.index, { ownerId: "p1", buildingLevel: 1 });
              onTile(t);
            })
          }
        >
          Xây thêm
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().patchTile(t.index, { ownerId: "p2", buildingLevel: 2 });
              onTile(t);
            })
          }
        >
          Mua lại
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              patchPlayer("p1", { lostIslandTurns: 2, escapeCards: 1 });
              onTile(first(TILE.ISLAND));
            })
          }
        >
          Campuchia
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() =>
              onTile(first(TILE.SECRET), {
                pendingAction: {
                  type: "secret",
                  playerId: "p1",
                  card: {
                    title: "Trúng số độc đắc",
                    text: "Nhận ƒ200 từ ngân hàng.",
                    tone: "good",
                  },
                },
              }),
            )
          }
        >
          Cơ hội
        </button>
      </Row>
      <Row label="Chọn ô">
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              const t = city();
              store().patchTile(t.index, { ownerId: "p1", buildingLevel: 2 });
              teleport("p1", CORNERS.CHAMPIONSHIP);
              set({ gamePhase: "select_tile" });
            })
          }
        >
          SEA Games
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              teleport("p1", CORNERS.TOUR);
              set({ gamePhase: "select_tile" });
            })
          }
        >
          Siêu Metro
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              store().setTiles((x) => (x.index >= 5 && x.index <= 7 && x.type === TILE.CITY ? { ...x, ownerId: "p2", buildingLevel: x.index - 4 } : x));
              teleport("p1", 3);
              set({ gamePhase: "select_tile", pendingAction: { type: "blackout", playerId: "p1", tileIndex: 3, deadline: Date.now() + 20000 } });
            })
          }
        >
          Cắt điện
        </button>
        <button
          className={btn}
          onClick={() =>
            stage(() => {
              store().setTiles((x) => (x.index >= 5 && x.index <= 7 && x.type === TILE.CITY ? { ...x, ownerId: "p2", buildingLevel: x.index - 4 } : x));
              teleport("p1", 3);
              set({ gamePhase: "select_tile", pendingAction: { type: "degrade", playerId: "p1", tileIndex: 3, deadline: Date.now() + 20000 } });
            })
          }
        >
          Xuống cấp
        </button>
      </Row>
      <Row label="Kết thúc">
        <button
          className={btn}
          onClick={() => {
            store().setWinner({
              winnerId: "p1",
              reason: Object.keys(WIN_REASONS)[0],
            });
          }}
        >
          Màn thắng
        </button>
      </Row>
    </Section>
  );
}

function LogSection() {
  return (
    <Section title="Nhật ký">
      <Row>
        <button
          className={btn}
          onClick={() => store().pushLog("Dòng thông tin.", "info")}
        >
          Info
        </button>
        <button
          className={btn}
          onClick={() => store().pushLog("Chuyện tốt.", "good")}
        >
          Good
        </button>
        <button
          className={btn}
          onClick={() => store().pushLog("Chuyện xấu.", "bad")}
        >
          Bad
        </button>
        <button
          className={btn}
          onClick={() =>
            Array.from({ length: 30 }, (_, i) =>
              store().pushLog(
                `Dòng thử nghiệm #${i + 1}`,
                ["info", "good", "bad"][i % 3],
              ),
            )
          }
        >
          ×30
        </button>
      </Row>
    </Section>
  );
}

export default function DevLab() {
  const players = useGameStore((s) => s.players);
  const tiles = useGameStore((s) => s.tiles);
  const [count, setCount] = useState(4);

  useEffect(() => {
    document.title = `${LABELS.gameName} · Dev lab`;
    seed(4);
    // /co-ty-phu/dev?demo starts with every property owned at mixed levels and a tile selected.
    if (new URLSearchParams(window.location.search).has("demo")) {
      const owners = store().players;
      store().setTiles((t) =>
        isProperty(t)
          ? { ...t, ownerId: owners[t.index % owners.length].id, buildingLevel: t.type === TILE.CITY ? t.index % 5 : 0 }
          : t,
      );
      set({ selectedTile: 15 });
    }
    return () => store().resetGame();
  }, []);

  if (!players.length) return null;
  return (
    <div className="game-root flex h-full overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-3 px-4">
          <a
            href="/co-ty-phu"
            className="text-sea-300 hover:text-white"
            title="Về trò chơi"
          >
            <ArrowLeft size={18} />
          </a>
          <span className="font-display text-lg font-bold">
            {LABELS.gameName}
          </span>
          <span className="rounded bg-brass px-1.5 py-0.5 text-[10px] font-bold text-ink">
            DEV LAB
          </span>
          <span className="ml-auto" />
          <ViewToggle />
        </header>
        <GameStage />
      </div>

      <aside className="w-[22rem] shrink-0 space-y-2 overflow-y-auto border-l border-sea-700 bg-sea-950/90 p-3">
        <Row label="Reset">
          <Select
            value={count}
            onChange={(v) => setCount(Number(v))}
            options={[2, 3, 4].map((n) => ({ value: n, label: `${n} người` }))}
          />
          <button className={btnGold} onClick={() => seed(count)}>
            <RotateCcw size={12} className="mr-1 inline" />
            Khởi tạo lại
          </button>
        </Row>
        <TileSection players={players} tiles={tiles} />
        <PlayerSection players={players} tiles={tiles} />
        <PhaseSection players={players} />
        <DiceSection players={players} />
        <FlowSection players={players} />
        <LogSection />
      </aside>
    </div>
  );
}
