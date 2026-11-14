import { useEffect, useState } from 'react';
import { Building2, Coins, Dices, Flag, Home, Hourglass, Sparkles, Swords, Timer, Trophy, Zap } from 'lucide-react';
import {
  GROUPS,
  LABELS,
  RULES,
  TILE,
  WIN_REASONS,
  buyCost,
  buyoutCost,
  maxUpgradeLevel,
  money,
  playerAssets,
  rentFor,
  sellValue,
  upgradeCost,
} from '@games/co-ty-phu-engine';
import { useSession } from '@boardgames/client-core';
import { useGameStore, usePendingAction } from '../store/gameStore';
import { actions } from '../services/socket';
import { Modal, button } from '@boardgames/ui';

const btn = button;

/** The shared modal, timed to this game's decision window. */
function Shell(props) {
  return <Modal totalSeconds={RULES.actionSeconds} {...props} />;
}

function TileCard({ tile }) {
  const isCity = tile.type === TILE.CITY;
  return (
    <div className="mb-4 overflow-hidden rounded-lg bg-parchment text-ink">
      <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white" style={{ background: isCity ? GROUPS[tile.group].color : '#0e7490' }}>
        {isCity ? GROUPS[tile.group].name : LABELS.beach}
      </div>
      <div className="flex items-baseline justify-between px-3 py-2">
        <span className="font-display text-xl font-bold">{tile.name}</span>
        {isCity && <span className="text-xs font-semibold text-stone-600">{LABELS.levels[tile.buildingLevel]}</span>}
      </div>
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-sea-300">{label}</span>
      <span className={`tabular-nums ${strong ? 'font-bold text-brass' : 'font-semibold'}`}>{value}</span>
    </div>
  );
}

/** One selectable level in the buy / upgrade lists. */
function LevelRow({ level, tile, tiles, cost, state, onPick }) {
  // state: built | selected | open | locked | poor
  const base = 'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition';
  const style = {
    built: 'border-emerald-800 bg-emerald-950/50 text-emerald-300',
    selected: 'border-brass bg-brass/15',
    open: 'border-sea-700 hover:border-sea-600',
    locked: 'border-sea-800 opacity-30',
    poor: 'border-sea-700 opacity-40',
  }[state];
  return (
    <button disabled={state === 'built' || state === 'locked' || state === 'poor'} onClick={onPick} className={`${base} ${style}`}>
      <span className="flex w-10 items-center">
        {level === 0 ? <Flag size={16} /> : level === 4 ? <Building2 size={20} className="text-yellow-300" /> : <Home size={12 + level * 3} />}
      </span>
      <span className="flex-1 font-semibold">{LABELS.levels[level]}</span>
      <span className="text-xs text-sea-300">phí {money(rentFor({ ...tile, ownerId: tile.ownerId ?? 'me', buildingLevel: level }, tiles))}</span>
      <span className="w-16 text-right font-bold tabular-nums">
        {state === 'built' ? 'Đã xây' : state === 'locked' ? '—' : money(cost)}
      </span>
    </button>
  );
}

function BuyModal({ pending, tile, me, tiles }) {
  const isCity = tile.type === TILE.CITY;
  const cap = isCity ? pending.maxLevel ?? RULES.buyMaxLevel : 0;
  const [level, setLevel] = useState(0);
  useEffect(() => setLevel(0), [tile.index]);
  const cost = buyCost(tile, level);
  const owned = (l) => tiles.map((t) => (t.index === tile.index ? { ...t, ownerId: me.id, buildingLevel: l } : t));

  return (
    <Shell title="Đất chưa có chủ — mua không?" icon={Coins} deadline={pending.deadline} onExpire={actions.skip}>
      <TileCard tile={tile} />
      {isCity ? (
        <>
          <p className="mb-2 text-xs text-sea-300">
            Mua đất rồi xây ngay tới cấp bạn chọn.
            {cap < RULES.buyMaxLevel && ` Vòng đầu tiên chỉ được mua tới ${LABELS.levels[cap]}.`}
          </p>
          <div className="space-y-1.5">
            {[0, 1, 2, 3].map((l) => (
              <LevelRow
                key={l}
                level={l}
                tile={{ ...tile, ownerId: me.id }}
                tiles={owned(l)}
                cost={buyCost(tile, l)}
                state={l > cap ? 'locked' : me.cash < buyCost(tile, l) ? 'poor' : l === level ? 'selected' : 'open'}
                onPick={() => setLevel(l)}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <Row label="Giá mua" value={money(tile.price)} strong />
          <p className="mt-2 text-xs text-sea-300">Bãi biển không xây nhà được — phí nhân đôi theo mỗi bãi biển bạn sở hữu.</p>
        </>
      )}
      <Row label="Tiền mặt còn lại" value={money(me.cash - cost)} />
      <div className="mt-4 flex gap-3">
        <button className={btn.ghost} onClick={actions.skip}>Bỏ qua</button>
        <button className={btn.primary} disabled={me.cash < cost} onClick={() => actions.buy(tile.index, level)}>
          Mua với giá {money(cost)}
        </button>
      </div>
    </Shell>
  );
}

function UpgradeModal({ pending, tile, me, tiles }) {
  const current = tile.buildingLevel;
  const cap = pending.maxLevel ?? maxUpgradeLevel(current);
  const [target, setTarget] = useState(current + 1);
  useEffect(() => setTarget(current + 1), [tile.index, current]);
  const cost = upgradeCost(tile, current, target);

  return (
    <Shell title="Đất của bạn — xây thêm?" icon={Home} deadline={pending.deadline} onExpire={actions.skip}>
      <TileCard tile={tile} />
      <div className="space-y-1.5">
        {[1, 2, 3, 4].map((level) => {
          const built = level <= current;
          const levelCost = upgradeCost(tile, current, level);
          const state = built
            ? 'built'
            : level > cap
              ? 'locked'
              : me.cash < levelCost
                ? 'poor'
                : level <= target
                  ? 'selected'
                  : 'open';
          return (
            <LevelRow
              key={level}
              level={level}
              tile={tile}
              tiles={tiles}
              cost={levelCost}
              state={state}
              onPick={() => setTarget(level)}
            />
          );
        })}
      </div>
      <p className="mt-2 text-xs text-sea-300">
        {current < RULES.buyMaxLevel ? `Mỗi lần chỉ xây tối đa tới ${LABELS.levels[RULES.buyMaxLevel]}; ` : ''}
        {LABELS.levels[RULES.maxLevel]} chỉ xây được từ {LABELS.levels[RULES.buyMaxLevel]}. Ô đã lên {LABELS.levels[RULES.maxLevel]} thì
        không ai mua lại hay phá được — chỉ chủ đất tự bán cho ngân hàng.
      </p>
      <div className="mt-4 flex gap-3">
        <button className={btn.ghost} onClick={actions.skip}>Để sau</button>
        <button className={btn.primary} disabled={me.cash < cost || target > cap} onClick={() => actions.upgrade(tile.index, target)}>
          Xây với giá {money(cost)}
        </button>
      </div>
    </Shell>
  );
}

/** Not enough cash for the rent: sell land to the bank until the debt is covered. */
function SellModal({ pending, me, tiles }) {
  const debt = pending.debt ?? 0;
  const short = Math.max(0, debt - me.cash);
  const mine = tiles
    .filter((t) => t.ownerId === me.id)
    .sort((a, b) => sellValue(a) - sellValue(b));
  return (
    <Shell title="Không đủ tiền trả phí — bán tài sản" icon={Coins} deadline={pending.deadline} onExpire={actions.skip}>
      <Row label="Phí phải trả" value={money(debt)} strong />
      <Row label="Tiền mặt" value={money(me.cash)} />
      <Row label="Còn thiếu" value={money(short)} />
      <p className="my-2 text-xs text-sea-300">
        Ngân hàng mua lại với {Math.round(RULES.sellRate * 100)}% giá trị. Hết giờ thì bán từ ô rẻ nhất, ô {LABELS.levels[RULES.maxLevel]} bán sau cùng.
      </p>
      <div className="max-h-64 space-y-1.5 overflow-y-auto">
        {mine.map((t) => (
          <button
            key={t.index}
            onClick={() => actions.sell(t.index)}
            className="flex w-full items-center gap-3 rounded-lg border border-sea-700 px-3 py-2 text-left text-sm hover:border-brass"
          >
            <span className="flex-1 font-semibold">{t.name}</span>
            <span className="text-xs text-sea-300">{t.type === TILE.CITY ? LABELS.levels[t.buildingLevel] : LABELS.beach}</span>
            <span className="w-20 text-right font-bold tabular-nums text-brass">+{money(sellValue(t))}</span>
          </button>
        ))}
      </div>
    </Shell>
  );
}

function BuyoutModal({ pending, tile, me, owner, tiles }) {
  const cost = buyoutCost(tile);
  return (
    <Shell title="Mua lại đất đối thủ" icon={Swords} deadline={pending.deadline} onExpire={actions.skip}>
      <TileCard tile={tile} />
      <p className="mb-2 text-sm text-sea-300">
        Bạn đã trả <b className="text-rose-300">{money(pending.rentPaid ?? rentFor(tile, tiles))}</b> phí cho{' '}
        <b style={{ color: owner?.color }}>{owner?.name ?? 'chủ đất'}</b>. Bạn có thể mua lại ô này với giá gấp đôi giá trị.
      </p>
      <Row label="Giá mua lại (2× giá trị)" value={money(cost)} strong />
      <Row label="Tiền mặt còn lại" value={money(me.cash - cost)} />
      <div className="mt-4 flex gap-3">
        <button className={btn.ghost} onClick={actions.skip}>Thôi</button>
        <button className={btn.primary} disabled={me.cash < cost} onClick={() => actions.buyout(tile.index)}>
          Mua lại với giá {money(cost)}
        </button>
      </div>
    </Shell>
  );
}

function IslandModal({ pending, me }) {
  const options = [
    { key: 'roll', Icon: Dices, title: 'Đổ xúc xắc tìm đôi', note: 'Ra đôi thì đi tiếp, không thì ở lại.', enabled: true },
    { key: 'card', Icon: Zap, title: `Dùng ${LABELS.escapeCard}`, note: `Bạn đang có ${me.escapeCards || 0} thẻ.`, enabled: me.escapeCards > 0 },
    { key: 'pay', Icon: Coins, title: `Trả ${money(RULES.bail)} để rời đi`, note: 'Rời đi ngay và đổ xúc xắc như thường.', enabled: me.cash >= RULES.bail },
  ];
  return (
    <Shell title="Mắc cạn ở Campuchia" icon={Hourglass} deadline={pending.deadline} onExpire={() => actions.escapeIsland('roll')}>
      <p className="mb-3 text-sm text-sea-300">
        Còn {me.lostIslandTurns} lượt nữa bạn sẽ tự được rời đi.
      </p>
      <div className="space-y-2">
        {options.map(({ key, Icon, title, note, enabled }) => (
          <button
            key={key}
            disabled={!enabled}
            onClick={() => actions.escapeIsland(key)}
            className="flex w-full items-center gap-3 rounded-lg border border-sea-700 px-3 py-2.5 text-left transition hover:border-brass hover:bg-brass/10 disabled:opacity-40 disabled:hover:border-sea-700 disabled:hover:bg-transparent"
          >
            <Icon size={20} className="text-brass" />
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="block text-xs text-sea-300">{note}</span>
            </span>
          </button>
        ))}
      </div>
    </Shell>
  );
}

function SecretModal({ pending, actor, mine }) {
  const card = pending.card ?? {};
  const tone = { good: 'text-emerald-700', bad: 'text-rose-700' }[card.tone] ?? 'text-ink';
  return (
    <Shell title={LABELS.secret} icon={Sparkles} deadline={pending.deadline} onExpire={mine ? actions.skip : undefined}>
      <div key={card.id ?? card.title} className="card-reveal mx-auto w-60 rounded-xl border-4 border-brass-dark bg-parchment p-5 text-center text-ink shadow-xl">
        <Sparkles size={34} className="mx-auto mb-2 text-brass-dark" />
        <div className={`font-display text-xl font-bold ${tone}`}>{card.title ?? 'Thẻ bí ẩn'}</div>
        <p className="mt-2 text-sm leading-snug">{card.text ?? card.description}</p>
      </div>
      <div className="mt-4 flex">
        {mine ? (
          <button className={btn.primary} onClick={actions.skip}>Đồng ý</button>
        ) : (
          <p className="w-full text-center text-sm text-sea-300">{actor?.name ?? 'Người chơi khác'} vừa rút thẻ…</p>
        )}
      </div>
    </Shell>
  );
}

export default function ActionModals() {
  const pending = usePendingAction();
  const phase = useGameStore((s) => s.gamePhase);
  const players = useGameStore((s) => s.players);
  const tiles = useGameStore((s) => s.tiles);
  const myId = useSession((s) => s.myId);

  if (!pending || phase !== 'action_modal') return null;
  const me = players.find((p) => p.id === myId);
  const actor = players.find((p) => p.id === pending.playerId);
  const mine = pending.playerId === myId;

  // Secret cards are revealed to the whole table; everything else is private to the actor.
  if (pending.type === 'secret') return <SecretModal pending={pending} actor={actor} mine={mine} />;
  if (!mine || !me) return null;

  const tile = tiles[pending.tileIndex ?? me.position];
  const props = { pending, tile, me, tiles };
  switch (pending.type) {
    case 'buy':
      return <BuyModal {...props} />;
    case 'upgrade':
      return <UpgradeModal {...props} />;
    case 'buyout':
      return <BuyoutModal {...props} owner={players.find((p) => p.id === tile.ownerId)} />;
    case 'sell':
      return <SellModal {...props} />;
    case 'island':
      return <IslandModal pending={pending} me={me} />;
    default:
      return null;
  }
}

export function WinScreen() {
  const winner = useGameStore((s) => s.winner);
  const players = useGameStore((s) => s.players);
  const tiles = useGameStore((s) => s.tiles);
  const myId = useSession((s) => s.myId);
  if (!winner) return null;

  const champion = players.find((p) => p.id === winner.winnerId);
  const standings = players
    .map((p) => ({ ...p, assets: p.totalAssets ?? playerAssets(p, tiles) }))
    .sort((a, b) => (a.id === winner.winnerId ? -1 : b.id === winner.winnerId ? 1 : b.assets - a.assets));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="pop-in w-full max-w-md rounded-2xl border-2 border-brass bg-sea-900 p-7 text-center shadow-2xl">
        <Trophy size={56} className="mx-auto text-brass" />
        <h2 className="mt-3 font-display text-3xl font-bold" style={{ color: champion?.color }}>
          {champion?.id === myId ? 'Bạn thắng!' : `${champion?.name ?? 'Ai đó'} thắng!`}
        </h2>
        <p className="mt-1 text-brass">{WIN_REASONS[winner.reason] ?? winner.reason ?? 'Trò chơi kết thúc'}</p>

        <div className="mt-5 space-y-1.5 text-left">
          {standings.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 rounded-lg bg-sea-950/70 px-3 py-2 text-sm">
              <span className="w-4 font-bold text-sea-300">{i + 1}</span>
              <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
              <span className="flex-1 font-semibold">{p.name}</span>
              <span className="tabular-nums text-sea-300">{p.bankrupt ? 'Phá sản' : money(p.assets)}</span>
            </div>
          ))}
        </div>

        <button className={`${btn.primary} mt-6 w-full`} onClick={actions.leave}>
          Về sảnh chờ
        </button>
      </div>
    </div>
  );
}
