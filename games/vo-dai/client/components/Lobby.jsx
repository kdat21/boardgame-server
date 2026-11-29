import { Bot, Plus, X } from 'lucide-react';
import { Lobby as SharedLobby, useSession } from '@boardgames/client-core';
import { characterSelect } from '@boardgames/ui';
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, SETTING_CHOICES, STAGES, STYLES, STYLE_IDS } from '@games/vo-dai-engine';
import { useVoDai } from '../store.js';
import { actions } from '../net.js';
import { CONTROLS } from '../input.js';

// Every character (and the horse) can fight; the figure is cosmetic, the style is what counts.
const characters = characterSelect({ pieces: ['horse'] });

const LABELS = {
  mode: { title: 'Kiểu trận', options: { stock: 'Đấu mạng', timed: 'Đấu giờ' } },
  stocks: { title: 'Số mạng', options: { 1: '1', 2: '2', 3: '3', 5: '5' } },
  minutes: { title: 'Thời gian', options: { 2: '2 phút', 3: '3 phút', 5: '5 phút' } },
  stage: { title: 'Võ đài', options: { random: 'Ngẫu nhiên', ...Object.fromEntries(Object.entries(STAGES).map(([id, st]) => [id, st.name])) } },
  botLevel: { title: 'Độ khó máy', options: { easy: 'Dễ', normal: 'Vừa', hard: 'Khó' } },
  items: { title: 'Vật phẩm (bánh chưng, rượu sâm)', options: { true: 'Có', false: 'Không' } },
};

const clamp5 = (n) => Math.max(1, Math.min(5, Math.round(n)));

/** Bars out of 5 for the style cards, from the style's numbers. */
function stats(s) {
  return [
    ['Tốc độ', clamp5(((s.walk - 5) / 5) * 4 + 1)],
    ['Sức mạnh', clamp5(((s.power - 0.85) / 0.25) * 4 + 1)],
    ['Độ nặng', clamp5(((s.weight - 0.88) / 0.24) * 4 + 1)],
    ['Tầm đánh', clamp5(((s.reach ?? 1) - 1) * 10 + 2)],
  ];
}

function StylePicker({ mine }) {
  return (
    <div>
      <h3 className="mb-2 font-display text-lg font-bold">Lối đánh của bạn</h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {STYLE_IDS.map((id) => {
          const s = STYLES[id];
          const on = mine?.style === id;
          return (
            <button
              key={id}
              onClick={() => actions.setStyle(id)}
              aria-pressed={on}
              className={`flex flex-col rounded-xl border p-3 text-left transition ${on ? 'border-brass bg-brass/15' : 'border-sea-700 hover:border-sea-600'}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg font-bold">{s.name}</span>
                <span className="text-[10px] uppercase tracking-wide text-sea-300">Nhảy {s.jumps} lần</span>
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-sea-300">{s.blurb}</div>
              <div className="mt-2 space-y-1">
                {stats(s).map(([label, n]) => (
                  <div key={label} className="flex items-center gap-2 text-[10px] uppercase tracking-wide text-sea-300">
                    <span className="w-16 shrink-0 whitespace-nowrap">{label}</span>
                    <span className="flex gap-0.5">
                      {Array.from({ length: 5 }, (_, i) => (
                        <span key={i} className={`h-1.5 w-3 rounded-sm ${i < n ? 'bg-brass' : 'bg-sea-700'}`} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
              <Move keys="K" name={s.specialName} text={s.specialBlurb} />
              <Move keys="W + K" name={s.ultName} text={s.ultBlurb} ult />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One move on a style card: the keys, its name and what it does. */
function Move({ keys, name, text, ult = false }) {
  return (
    <div className={`mt-2 rounded-lg px-2 py-1.5 ${ult ? 'bg-brass/10' : 'bg-black/25'}`}>
      <div className={`text-[10px] font-bold uppercase tracking-wide ${ult ? 'text-brass' : 'text-white/90'}`}>
        <kbd className="vd-kbd mr-1 !min-w-0 !px-1 !py-0 !text-[10px]">{keys}</kbd> {name}
      </div>
      <div className="mt-0.5 text-[11px] leading-snug text-sea-300">{text}</div>
    </div>
  );
}

function MatchSettings({ host, s }) {
  const keys = Object.keys(SETTING_CHOICES).filter((k) => (k !== 'stocks' || s.settings.mode === 'stock') && (k !== 'minutes' || s.settings.mode === 'timed'));
  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <h3 className="font-display text-lg font-bold">Trận đấu</h3>
        {!host && <span className="ml-auto text-xs text-sea-300">Chỉ chủ phòng được chỉnh</span>}
      </div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {keys.map((k) => (
          <div key={k}>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-sea-300">{LABELS[k].title}</div>
            <div className="flex flex-wrap gap-1.5">
              {SETTING_CHOICES[k].map((value) => (
                <button
                  key={String(value)}
                  disabled={!host}
                  onClick={() => actions.configure({ [k]: value })}
                  className={`rounded-lg border px-2.5 py-1 text-sm transition disabled:cursor-default ${
                    s.settings[k] === value ? 'border-brass bg-brass/15 font-bold' : 'border-sea-700 enabled:hover:border-sea-600'
                  }`}
                >
                  {LABELS[k].options[String(value)]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RoomSettings() {
  const s = useVoDai((st) => st.s);
  const myId = useSession((st) => st.myId);
  if (!s) return null;
  const host = s.hostId === myId;
  const mine = s.players.find((p) => p.id === myId);
  return (
    <div className="space-y-5">
      <StylePicker mine={mine} />
      <div className="flex flex-wrap gap-2 text-sm">
        {s.players.map((p) => (
          <span key={p.id} className="flex items-center gap-1.5 rounded-full bg-sea-950/70 py-1 pl-2 pr-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            {p.isBot && <Bot size={13} />}
            {p.name} · <b>{STYLES[p.style]?.name}</b>
            {host && p.isBot && (
              <button onClick={() => actions.removeBot(p.id)} className="rounded-full p-0.5 hover:bg-sea-800" aria-label={`Bỏ ${p.name}`}>
                <X size={13} />
              </button>
            )}
          </span>
        ))}
        {host && (
          <button
            onClick={actions.addBot}
            disabled={s.players.length >= MAX_PLAYERS}
            className="flex items-center gap-1 rounded-full border border-sea-600 px-3 py-1 font-semibold hover:bg-sea-800 disabled:opacity-40"
          >
            <Plus size={13} /> Thêm máy
          </button>
        )}
      </div>
      <MatchSettings host={host} s={s} />
      <div className="rounded-xl bg-sea-950/60 p-3 text-xs leading-relaxed text-sea-300">
        <b className="text-white">Phím:</b> {CONTROLS.map(([what, a]) => `${a} ${what.toLowerCase()}`).join(' · ')}
      </div>
    </div>
  );
}

export default function Lobby() {
  const s = useVoDai((st) => st.s);
  return (
    <SharedLobby
      title="Võ Đài Hỗn Chiến"
      tagline="Đấm, đá, hất văng đối thủ ra khỏi võ đài. Người cuối cùng trụ lại là nhà vô địch!"
      colors={PLAYER_COLORS}
      {...characters}
      gameId="vo-dai"
      players={s?.players ?? []}
      hostId={s?.hostId}
      minPlayers={MIN_PLAYERS}
      maxPlayers={MAX_PLAYERS}
      maxBots={MAX_PLAYERS - 1}
      onJoin={actions.connect}
      onPractice={actions.startPractice}
      onStart={actions.startGame}
      settings={s ? <RoomSettings /> : null}
    />
  );
}
