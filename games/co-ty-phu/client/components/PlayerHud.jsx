import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Bot, Coins, Gem, Hourglass, Skull, TrainFront, WifiOff, Zap } from 'lucide-react';
import { GROUPS, LABELS, RULES, money, monopolyProgress, playerAssets } from '@games/co-ty-phu-engine';
import { useSession } from '@boardgames/client-core';
import { useGameStore } from '../store/gameStore';

function Badge({ icon: Icon, children, className }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${className}`}>
      <Icon size={12} />
      {children}
    </span>
  );
}

function Meter({ label, value, total, danger }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-16 shrink-0 text-sea-300">{label}</span>
      <div className="flex flex-1 gap-0.5">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i < value ? (danger ? 'bg-rose-400' : 'bg-brass') : 'bg-sea-700'}`}
          />
        ))}
      </div>
      <span className={`w-7 text-right tabular-nums ${danger ? 'font-bold text-rose-300' : 'text-sea-300'}`}>
        {value}/{total}
      </span>
    </div>
  );
}

export default function PlayerHud({ player }) {
  const tiles = useGameStore((s) => s.tiles);
  const myId = useSession((s) => s.myId);
  const [open, setOpen] = useState(false);
  const isTurn = useGameStore((s) => s.currentTurnPlayerId === player.id);

  const progress = useMemo(() => monopolyProgress(player.id, tiles), [player.id, tiles]);
  const assets = player.totalAssets ?? playerAssets(player, tiles);
  const isMe = player.id === myId;
  const showDetail = isMe && open;
  const nearTypes = new Set(progress.near.map((n) => n.type));

  return (
    <div
      className={`rounded-xl border bg-sea-900/90 p-3 transition ${player.bankrupt ? 'opacity-45 grayscale' : ''}`}
      style={{
        borderColor: isTurn ? player.color : '#5c1f28',
        boxShadow: isTurn ? `0 0 0 2px ${player.color}, 0 0 24px -4px ${player.color}` : undefined,
      }}
    >
      <div className="flex items-center gap-2.5">
        <div
          data-avatar={player.id}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/80 text-lg font-bold text-white"
          style={{ background: player.color }}
        >
          {player.avatar || player.name[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-display text-[15px] font-bold">{player.name}</span>
            {player.id === myId && <span className="rounded bg-white/15 px-1 text-[10px] font-bold">BẠN</span>}
            {player.isBot && <Bot size={13} className="shrink-0 text-sea-300" />}
          </div>
          <div className="text-[11px] text-sea-300">{isTurn ? 'Đang đi' : 'Đang chờ'}</div>
        </div>
        {!showDetail && (
          <div className="text-right text-[10px] uppercase text-sea-300">
            Tiền mặt
            <div className="text-[14px] font-bold normal-case tabular-nums text-brass">{money(player.cash)}</div>
          </div>
        )}
        {isMe && (
          <button
            onClick={() => setOpen((o) => !o)}
            title={open ? 'Thu gọn' : 'Xem chi tiết'}
            aria-label={open ? 'Thu gọn' : 'Xem chi tiết'}
            className="rounded-full p-1 text-sea-300 hover:bg-white/10"
          >
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        )}
      </div>

      {showDetail && (<>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-sea-950/70 px-2 py-1.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-sea-300">
            <Coins size={11} /> Tiền mặt
          </div>
          <div className="text-[15px] font-bold tabular-nums text-brass">{money(player.cash)}</div>
        </div>
        <div className="rounded-lg bg-sea-950/70 px-2 py-1.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-sea-300">
            <Gem size={11} /> Tài sản
          </div>
          <div className="text-[15px] font-bold tabular-nums">{money(assets)}</div>
        </div>
      </div>

      <div className="mt-2.5 space-y-1">
        <Meter
          label="Nhóm màu"
          value={Math.min(progress.completeColors, RULES.colorMonopoliesToWin)}
          total={RULES.colorMonopoliesToWin}
          danger={nearTypes.has('color')}
        />
        <Meter label="Cạnh" value={progress.bestLine.owned} total={progress.bestLine.total} danger={nearTypes.has('line')} />
        <Meter label="Bãi biển" value={progress.beaches} total={progress.beachTotal} danger={nearTypes.has('beach')} />
      </div>

      <div className="mt-2 flex gap-1" aria-label="Số ô sở hữu theo nhóm màu">
        {progress.groups.map((g) => (
          <div
            key={g.id}
            title={`${GROUPS[g.id].name}: ${g.owned}/${g.total}`}
            className="flex h-4 flex-1 items-center justify-center rounded text-[9px] font-bold text-white"
            style={{
              background: GROUPS[g.id].color,
              opacity: g.owned ? 1 : 0.25,
              outline: g.owned === g.total ? '2px solid #fde68a' : undefined,
            }}
          >
            {g.owned > 0 && `${g.owned}/${g.total}`}
          </div>
        ))}
      </div>

      <div className="mt-2 flex min-h-[20px] flex-wrap gap-1">
        {player.bankrupt && <Badge icon={Skull} className="bg-stone-700 text-stone-200">Phá sản</Badge>}
        {player.connected === false && !player.bankrupt && (
          <Badge icon={WifiOff} className="bg-stone-700 text-stone-200">Mất kết nối — máy đi thay</Badge>
        )}
        {progress.near.length > 0 && (
          <Badge icon={AlertTriangle} className="alarm bg-rose-600 text-white">Còn 1 ô là thắng</Badge>
        )}
        {player.lostIslandTurns > 0 && (
          <Badge icon={Hourglass} className="bg-sky-900 text-sky-200">
            Campuchia: còn {player.lostIslandTurns} lượt
          </Badge>
        )}
        {player.worldTourActive && <Badge icon={TrainFront} className="bg-violet-800 text-violet-100">Sẵn sàng đi Siêu Metro</Badge>}
        {player.rentMod && (
          <Badge icon={Coins} className={player.rentMod.mult > 1 ? 'bg-rose-900 text-rose-200' : 'bg-emerald-900 text-emerald-200'}>
            Lần trả phí tới: {player.rentMod.mult > 1 ? '×2' : '×½'}
          </Badge>
        )}
        {player.escapeCards > 0 && (
          <Badge icon={Zap} className="bg-emerald-900 text-emerald-200">
            {LABELS.escapeCard} ×{player.escapeCards}
          </Badge>
        )}
      </div>
      </>)}
    </div>
  );
}
