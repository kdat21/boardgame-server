import { useEffect, useMemo, useRef } from 'react';
import {
  Anchor,
  AlertTriangle,
  HandCoins,
  Home,
  Hotel,
  Hourglass,
  Palmtree,
  Sparkles,
  Timer,
  TrainFront,
  Trophy,
} from 'lucide-react';
import {
  CORNERS,
  GROUPS,
  LABELS,
  RULES,
  TILE,
  WIN_REASONS,
  championshipFactor,
  gridPos,
  money,
  monopolyProgress,
  rentFor,
} from '@games/co-ty-phu-engine';
import { useSession } from '@boardgames/client-core';
import { useGameStore, usePendingAction } from '../store/gameStore';
import { actions } from '../services/socket';
import { useCountdown } from '@boardgames/ui';
import Dice from './Dice';

const icon = (size) => ({ width: `${size}cqw`, height: `${size}cqw`, flexShrink: 0 });

// The colour strip faces the centre of the board on every side.
const SIDE_LAYOUT = ['flex-col', 'flex-row-reverse', 'flex-col-reverse', 'flex-row'];

const CORNER_ART = {
  [TILE.START]: { Icon: Anchor, bg: '#14532d' },
  [TILE.ISLAND]: { Icon: Hourglass, bg: '#1e3a5f' },
  [TILE.CHAMPIONSHIP]: { Icon: Trophy, bg: '#854d0e' },
  [TILE.TOUR]: { Icon: TrainFront, bg: '#4c1d95' },
};

function Tile({ tile, tiles, owner, selectable, threat, onSelect }) {
  const { row, col } = gridPos(tile.index);
  const vertical = tile.side === 1 || tile.side === 3;
  const hosting = championshipFactor(tile) > 1;
  const setHoveredTile = useGameStore((s) => s.setHoveredTile);

  let content;
  if (CORNER_ART[tile.type]) {
    const { Icon, bg } = CORNER_ART[tile.type];
    content = (
      <div className="flex h-full w-full flex-col items-center justify-center gap-[0.3cqw] text-white" style={{ background: bg }}>
        <Icon style={icon(3)} />
        <div className="px-[0.2cqw] text-center text-[1.15cqw] font-bold leading-[1.1]">{tile.name}</div>
        <div className="text-[0.95cqw] opacity-80">{tile.subtitle}</div>
      </div>
    );
  } else if (tile.type === TILE.SECRET || tile.type === TILE.TAX) {
    const isSecret = tile.type === TILE.SECRET;
    const Icon = isSecret ? Sparkles : HandCoins;
    content = (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-[0.3cqw] ${
          isSecret ? 'bg-[#3b2f1a] text-brass' : 'bg-[#44403c] text-stone-100'
        }`}
      >
        <Icon style={icon(2.4)} />
        <div className="px-[0.2cqw] text-center text-[1.02cqw] font-semibold leading-[1.1]">{tile.name}</div>
        {tile.subtitle && <div className="text-[0.95cqw] opacity-80">{tile.subtitle}</div>}
      </div>
    );
  } else {
    const isCity = tile.type === TILE.CITY;
    const stripColor = isCity ? GROUPS[tile.group].color : '#0e7490';
    content = (
      <div className={`flex h-full w-full ${SIDE_LAYOUT[tile.side]}`}>
        <div
          className={`flex items-center justify-start gap-[0.15cqw] text-white ${
            vertical ? 'w-[24%] flex-col py-[0.4cqw]' : 'h-[26%] px-[0.4cqw]'
          }`}
          style={{ background: stripColor }}
        >
          {!isCity && <Palmtree style={icon(1.5)} />}
          {isCity && tile.buildingLevel === RULES.maxLevel && <Hotel style={icon(1.7)} className="text-yellow-200" />}
          {isCity &&
            tile.buildingLevel < RULES.maxLevel &&
            Array.from({ length: tile.buildingLevel }, (_, i) => <Home key={i} style={icon(1.35)} />)}
          {hosting && <Trophy style={icon(1.4)} className="text-yellow-300" />}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-[0.25cqw] p-[0.25cqw] text-ink">
          <div className="text-center text-[1.08cqw] font-bold leading-[1.1]">{tile.name}</div>
          <div
            className="rounded-full px-[0.5cqw] text-[1.05cqw] font-semibold leading-[1.4]"
            style={owner ? { background: owner.color, color: '#fff' } : { color: '#6b5d43' }}
          >
            {money(owner ? rentFor(tile, tiles) : tile.price)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-disabled={!selectable}
      onClick={() => selectable && onSelect(tile.index)}
      onMouseEnter={() => setHoveredTile(tile.index)}
      onMouseLeave={() => setHoveredTile(null)}
      className={`relative overflow-hidden rounded-[0.5cqw] border border-sea-950/60 bg-parchment transition-transform
        ${selectable ? 'tile-selectable' : ''} ${threat ? 'tile-threat' : ''}`}
      style={{
        gridRow: row,
        gridColumn: col,
        cursor: selectable ? 'pointer' : 'default',
        boxShadow: owner ? `inset 0 0 0 0.38cqw ${owner.color}` : undefined,
        background: owner ? `color-mix(in srgb, ${owner.color} 16%, #f3ead6)` : undefined,
      }}
    >
      {content}
    </button>
  );
}

// Offsets (cqw) so tokens sharing a tile sit side by side instead of stacking.
const TOKEN_OFFSETS = {
  1: [[0, 0]],
  2: [[-1.6, 0], [1.6, 0]],
  3: [[-1.6, -1.4], [1.6, -1.4], [0, 1.4]],
  4: [[-1.6, -1.5], [1.6, -1.5], [-1.6, 1.5], [1.6, 1.5]],
};

// Where a token rests inside its tile (cqw from the tile centre): over the icon
// on corners, and on the far end of the colour strip elsewhere, so it never
// hides the tile's name, price or building icons.
function tokenAnchor(pos) {
  if (pos % 8 === 0) return [0, -2];
  return [[1.9, -3.9], [3.9, 1.9], [1.9, 3.9], [-3.9, 1.9]][Math.floor(pos / 8)];
}

function Tokens({ players, displayPositions, currentTurnPlayerId }) {
  const active = players.filter((p) => !p.bankrupt);
  return active.map((p) => {
    const pos = displayPositions[p.id] ?? p.position;
    const sharing = active.filter((o) => (displayPositions[o.id] ?? o.position) === pos);
    const [ox, oy] = TOKEN_OFFSETS[sharing.length]?.[sharing.indexOf(p)] ?? [0, 0];
    const [ax, ay] = tokenAnchor(pos);
    const dx = ax + ox * 0.8;
    const dy = ay + oy * 0.8;
    const { row, col } = gridPos(pos);
    return (
      <div
        key={p.id}
        className={`pointer-events-none absolute z-10 flex h-[2.7cqw] w-[2.7cqw] items-center justify-center rounded-full border-[0.3cqw] border-white
          text-[1.25cqw] font-bold text-white ${p.id === currentTurnPlayerId ? 'token-active' : 'shadow-md shadow-black/50'}`}
        style={{
          left: `${((col - 0.5) / 9) * 100}%`,
          top: `${((row - 0.5) / 9) * 100}%`,
          background: p.color,
          transform: `translate(-50%, -50%) translate(${dx}cqw, ${dy}cqw)`,
          transition: 'left 180ms linear, top 180ms linear, transform 200ms ease',
        }}
      >
        {p.avatar || p.name[0]?.toUpperCase()}
      </div>
    );
  });
}

function SecretDeck() {
  return (
    <div className="flex flex-col items-center gap-[1cqw]">
      <div className="relative h-[11cqw] w-[8cqw]">
        {[2, 1, 0].map((i) => (
          <div
            key={i}
            className="absolute inset-0 flex items-center justify-center rounded-[0.8cqw] border-[0.2cqw] border-brass-dark bg-[#3b2f1a] text-brass shadow-md"
            style={{ transform: `translate(${i * 0.5}cqw, ${-i * 0.5}cqw) rotate(${i * -3}deg)` }}
          >
            {i === 0 && <Sparkles style={icon(3.4)} />}
          </div>
        ))}
      </div>
      <div className="text-[1.2cqw] font-semibold uppercase tracking-wider text-sea-300">{LABELS.secret}</div>
    </div>
  );
}

export function EventLog({ log, className = 'h-[14cqw]' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log]);
  const tones = { good: 'text-emerald-300', bad: 'text-rose-300', info: 'text-sea-300' };
  return (
    <div
      ref={ref}
      className={`${className} overflow-y-auto rounded-[0.8cqw] bg-sea-950/60 px-[1.2cqw] py-[0.8cqw] text-[1.3cqw] leading-[1.5]`}
    >
      {log.length === 0 && <div className="text-sea-300/60">Chưa có diễn biến nào…</div>}
      {log.slice(-30).map((entry) => (
        <div key={entry.id} className={tones[entry.tone] ?? tones.info}>
          {entry.text}
        </div>
      ))}
    </div>
  );
}

export function TurnBanner({ current, isMine, phase, pending, secondsLeft }) {
  if (!current) return null;
  const { hint, action } = turnHint({ current, isMine, phase, pending });
  return (
    <div
      className="flex items-center gap-[1.2cqw] rounded-[0.9cqw] px-[1.4cqw] py-[0.9cqw]"
      style={{ background: `color-mix(in srgb, ${current.color} 30%, #2a0b10)`, borderLeft: `0.6cqw solid ${current.color}` }}
    >
      <div className="min-w-0 flex-1">
        <div className="font-display text-[2cqw] font-bold leading-tight">{isMine ? 'Lượt của bạn' : `Lượt của ${current.name}`}</div>
        <div className="text-[1.35cqw] text-white/85">{hint}</div>
      </div>
      {phase === 'select_tile' && (
        <div className="flex items-center gap-[0.4cqw] text-[1.5cqw] font-bold tabular-nums text-brass">
          <Timer style={icon(1.7)} />
          {secondsLeft} giây
        </div>
      )}
      {action && (
        <button
          onClick={action.run}
          className="rounded-full border border-white/40 px-[1.3cqw] py-[0.5cqw] text-[1.3cqw] font-semibold hover:bg-white/10"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

/** What the turn banner says and the optional button it offers. */
export function turnHint({ current, isMine, phase, pending }) {
  const who = isMine ? 'Bạn' : current.name;
  let hint;
  let action = null;

  if (phase === 'select_tile' && pending?.type === 'championship') {
    hint = isMine ? 'Chọn một thành phố của bạn để tổ chức SEA Games — phí nhân đôi.' : `${who} đang chọn nơi tổ chức SEA Games…`;
    if (isMine) action = { label: 'Bỏ qua', run: actions.skip };
  } else if (phase === 'select_tile' && (pending?.type === 'blackout' || pending?.type === 'degrade')) {
    const cut = pending.type === 'blackout';
    hint = isMine
      ? cut
        ? 'Chọn nhà của đối thủ để cắt điện (không chọn được Cao ốc).'
        : 'Chọn nhà của đối thủ để hạ một cấp (không chọn được Cao ốc).'
      : cut
        ? `${who} đang chọn ô để cắt điện…`
        : `${who} đang chọn ô để làm xuống cấp…`;
    if (isMine) action = { label: 'Bỏ qua', run: actions.skip };
  } else if (phase === 'select_tile') {
    hint = isMine
      ? `Siêu Metro: chọn một ô bất kỳ để đi tới (vé ${money(RULES.tourFee)}).`
      : `${who} đang chọn điểm đến…`;
    if (isMine) action = { label: 'Đổ xúc xắc', run: actions.skip };
  } else if (phase === 'rolling') hint = isMine ? 'Tới lượt bạn — hãy đổ xúc xắc.' : `${who} chuẩn bị đổ xúc xắc…`;
  else if (phase === 'moving') hint = `${who} đang di chuyển…`;
  else if (phase === 'action_modal') hint = isMine ? 'Bạn hãy quyết định.' : `${who} đang quyết định…`;
  else if (phase === 'ended') hint = 'Trò chơi kết thúc.';

  return { hint, action };
}

/** Board state and selection logic shared by the 2D and 3D views. */
export function useBoardState() {
  const tiles = useGameStore((s) => s.tiles);
  const players = useGameStore((s) => s.players);
  const myId = useSession((s) => s.myId);
  const currentTurnPlayerId = useGameStore((s) => s.currentTurnPlayerId);
  const phase = useGameStore((s) => s.gamePhase);
  const dice = useGameStore((s) => s.dice);
  const rollNonce = useGameStore((s) => s.rollNonce);
  const doublesCount = useGameStore((s) => s.doublesCount);
  const displayPositions = useGameStore((s) => s.displayPositions);
  const log = useGameStore((s) => s.log);
  const pending = usePendingAction();

  const current = players.find((p) => p.id === currentTurnPlayerId);
  const isMine = currentTurnPlayerId === myId;
  const selecting = phase === 'select_tile' && pending?.playerId === myId ? pending.type : null;
  const myPosition = players.find((p) => p.id === myId)?.position;

  const secondsLeft = useCountdown(pending?.deadline, phase === 'select_tile', () => {
    if (selecting) actions.skip();
  });

  // Every "one tile from instant victory" situation on the board.
  const threats = useMemo(
    () =>
      players
        .filter((p) => !p.bankrupt)
        .flatMap((p) => monopolyProgress(p.id, tiles).near.map((n) => ({ ...n, player: p }))),
    [players, tiles],
  );
  const threatTiles = useMemo(() => new Set(threats.map((t) => t.tileIndex)), [threats]);

  const canSelect = (tile) => {
    if (selecting === 'championship') return tile.type === TILE.CITY && tile.ownerId === myId;
    // Blackout / downgrade cards: an opponent's house below the top level.
    if (selecting === 'blackout' || selecting === 'degrade') {
      return (
        tile.type === TILE.CITY &&
        !!tile.ownerId &&
        tile.ownerId !== myId &&
        tile.buildingLevel < RULES.maxLevel &&
        (selecting === 'degrade' ? tile.buildingLevel >= 1 : !(tile.blackout > 0))
      );
    }
    if (selecting === 'world_tour') return tile.index !== myPosition && tile.index !== CORNERS.TOUR;
    return false;
  };
  const onSelect = (index) =>
    selecting === 'championship'
      ? actions.hostChampionship(index)
      : selecting === 'blackout' || selecting === 'degrade'
        ? actions.secretTarget(index)
        : actions.worldTour(index);

  return {
    tiles, players, myId, currentTurnPlayerId, phase, dice, rollNonce, doublesCount, displayPositions,
    log, pending, current, isMine, secondsLeft, threats, threatTiles, canSelect, onSelect,
  };
}

export function ThreatAlerts({ threats, tiles, myId }) {
  return threats.slice(0, 3).map((t, i) => (
    <div
      key={i}
      className="alarm flex items-center gap-[0.7cqw] rounded-[0.6cqw] bg-rose-950/80 px-[1cqw] py-[0.4cqw] text-[1.3cqw] font-semibold text-rose-200"
    >
      <AlertTriangle style={icon(1.6)} />
      <span className="truncate">
        {t.player.id === myId ? 'Bạn' : t.player.name} chỉ còn 1 ô nữa là thắng: {WIN_REASONS[t.type]} — cần{' '}
        {tiles[t.tileIndex].name}
      </span>
    </div>
  ));
}

export default function Board() {
  const {
    tiles, players, myId, currentTurnPlayerId, phase, dice, rollNonce, doublesCount, displayPositions,
    log, pending, current, isMine, secondsLeft, threats, threatTiles, canSelect, onSelect,
  } = useBoardState();

  return (
    <div
      className="board relative grid gap-[0.25cqw] rounded-[1cqw] bg-sea-950 p-[0.4cqw] shadow-2xl shadow-black/60"
      style={{ gridTemplate: 'repeat(9, minmax(0, 1fr)) / repeat(9, minmax(0, 1fr))' }}
    >
      {tiles.map((tile) => (
        <Tile
          key={tile.index}
          tile={tile}
          tiles={tiles}
          owner={players.find((p) => p.id === tile.ownerId)}
          selectable={canSelect(tile)}
          threat={threatTiles.has(tile.index)}
          onSelect={onSelect}
        />
      ))}

      <div
        className="flex min-h-0 flex-col gap-[1.2cqw] rounded-[0.8cqw] bg-gradient-to-br from-sea-800 to-sea-900 p-[1.8cqw]"
        style={{ gridArea: '2 / 2 / 9 / 9' }}
      >
        <TurnBanner current={current} isMine={isMine} phase={phase} pending={pending} secondsLeft={secondsLeft} />

        <div className="flex min-h-[3.4cqw] flex-col gap-[0.4cqw]">
          <ThreatAlerts threats={threats} tiles={tiles} myId={myId} />
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center gap-[7cqw]">
          <SecretDeck />
          <Dice
            dice={dice}
            rollNonce={rollNonce}
            doublesCount={doublesCount}
            canRoll={isMine && phase === 'rolling'}
            onRoll={actions.rollDice}
          />
        </div>

        <EventLog log={log} />
      </div>

      <Tokens players={players} displayPositions={displayPositions} currentTurnPlayerId={currentTurnPlayerId} />
    </div>
  );
}
