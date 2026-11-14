import { useState } from 'react';
import { Star, Bot, Check, Loader2, LogOut, Play, Users, Wifi, WifiOff } from 'lucide-react';
import { session, useSession } from './session.js';

// Join screen and waiting room shared by every game. The game supplies its
// name, token colours and current roster; this component owns the form.

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('boardgames:lobby')) ?? {};
  } catch {
    return {};
  }
})();

// When the game server serves this page, it is also the socket address. Under
// `vite dev` the server runs separately on its own port.
const defaultServerUrl = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:3001`
  : window.location.origin;

const inputClass =
  'w-full rounded-lg border border-sea-700 bg-sea-950 px-3 py-2 text-white outline-none placeholder:text-sea-300/50 focus:border-brass';

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-sea-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sea-300/70">{hint}</span>}
    </label>
  );
}

function WaitingRoom({ players, hostId, minPlayers, maxPlayers, onStart, onLeave, settings }) {
  const roomId = useSession((s) => s.roomId);
  const myId = useSession((s) => s.myId);
  const mode = useSession((s) => s.mode);
  const canStart = players.length >= minPlayers && (!hostId || hostId === myId);

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Users size={20} className="text-brass" />
          {mode === 'practice' ? 'Bàn chơi thử' : `Phòng ${roomId || '—'}`}
        </h2>
        <span className="text-sm text-sea-300">{players.length}/{maxPlayers} người chơi</span>
      </div>

      <div className="space-y-2">
        {players.map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-lg bg-sea-950/70 px-3 py-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/80 font-bold"
              style={{ background: p.color }}
            >
              {p.avatar || p.name[0]?.toUpperCase()}
            </span>
            <span className="flex-1 font-semibold">{p.name}</span>
            {p.isBot && <Bot size={16} className="text-sea-300" />}
            {p.id === myId && <span className="rounded bg-white/15 px-1.5 text-xs font-bold">BẠN</span>}
            {p.id === hostId && <span className="text-xs text-brass">Chủ phòng</span>}
          </div>
        ))}
        {players.length < minPlayers && <p className="py-2 text-center text-sm text-sea-300">Đang chờ người chơi khác vào phòng…</p>}
      </div>

      {settings && <div className="mt-5 border-t border-sea-700 pt-5">{settings}</div>}

      <div className="mt-5 flex gap-3">
        <button
          onClick={onLeave}
          className="flex items-center justify-center gap-2 rounded-lg border border-sea-600 px-4 py-2.5 font-semibold text-sea-300 hover:bg-sea-800 hover:text-white"
        >
          <LogOut size={16} /> Rời phòng
        </button>
        <button
          onClick={onStart}
          disabled={!canStart}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brass px-4 py-2.5 font-bold text-ink hover:bg-[#f0c874] disabled:cursor-not-allowed disabled:bg-sea-700 disabled:text-sea-300"
        >
          <Play size={16} /> {canStart ? 'Bắt đầu' : hostId && hostId !== myId ? 'Chờ chủ phòng' : `Cần ít nhất ${minPlayers} người`}
        </button>
      </div>
    </>
  );
}

/**
 * @param title, tagline   shown above the form
 * @param colors           [{ id, hex }] token colours to choose from
 * @param players, hostId  the room's roster once joined (from the game's state)
 * @param onJoin           ({ url, roomId, name, color }) => void
 * @param onPractice       optional ({ name, color, bots }) => void; omit to hide solo play
 * @param onStart          host pressed start
 * @param settings         optional game-specific options shown in the waiting room
 */
export default function Lobby({
  title,
  tagline,
  colors,
  players = [],
  hostId = null,
  minPlayers = 2,
  maxPlayers = 4,
  maxBots = 3,
  onJoin,
  onPractice,
  onStart,
  onLeave = session.leave,
  settings = null,
}) {
  const connection = useSession((s) => s.connection);
  const connectionError = useSession((s) => s.connectionError);
  const hasPlayers = players.length > 0;

  const [name, setName] = useState(saved.name ?? '');
  const [color, setColor] = useState(colors.some((c) => c.hex === saved.color) ? saved.color : colors[0].hex);
  const [url, setUrl] = useState(saved.url ?? defaultServerUrl);
  const [roomId, setRoomId] = useState(saved.roomId ?? '');
  const [bots, setBots] = useState(2);

  const busy = connection === 'connecting' || connection === 'reconnecting';
  const inRoom = connection !== 'idle' && hasPlayers;
  const ready = name.trim().length > 0;

  const remember = () => {
    try {
      localStorage.setItem('boardgames:lobby', JSON.stringify({ name, color, url, roomId }));
    } catch {
      /* storage unavailable — nothing to remember */
    }
  };

  const join = (e) => {
    e.preventDefault();
    if (!ready || !url.trim() || !roomId.trim()) return;
    remember();
    onJoin({ url, roomId: roomId.trim(), name: name.trim(), color });
  };

  const practice = () => {
    if (!ready) return;
    remember();
    onPractice({ name: name.trim(), color, bots });
  };

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto p-6">
      <div className={`w-full ${inRoom && settings ? 'max-w-4xl' : 'max-w-md'}`}>
        <div className="mb-6 text-center">
          <Star size={44} className="mx-auto fill-brass text-brass" />
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sea-300">{tagline}</p>
        </div>

        <div className="rounded-2xl border border-sea-700 bg-sea-900/90 p-6 shadow-2xl">
          {inRoom ? (
            <WaitingRoom {...{ players, hostId, minPlayers, maxPlayers, onStart, onLeave, settings }} />
          ) : (
            <form onSubmit={join} className="space-y-4">
              <Field label="Tên hiển thị">
                <input className={inputClass} value={name} maxLength={16} placeholder="Tên của bạn…" onChange={(e) => setName(e.target.value)} autoFocus />
              </Field>

              <Field label="Màu quân cờ">
                <div className="flex gap-2.5">
                  {colors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={c.id}
                      aria-pressed={color === c.hex}
                      onClick={() => setColor(c.hex)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                        color === c.hex ? 'scale-110 border-white' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      style={{ background: c.hex }}
                    >
                      {color === c.hex && <Check size={18} strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              </Field>

              <div className="grid grid-cols-[1fr_7rem] gap-3">
                <Field label="Địa chỉ máy chủ">
                  <input className={inputClass} value={url} placeholder="http://host:port" onChange={(e) => setUrl(e.target.value)} />
                </Field>
                <Field label="Phòng">
                  <input className={inputClass} value={roomId} maxLength={12} placeholder="MÃ" onChange={(e) => setRoomId(e.target.value)} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-sea-300/70">
                http(s):// kết nối bằng Socket.IO, ws(s):// bằng WebSocket thuần.
              </p>

              {busy && (
                <div className="flex items-center gap-2 rounded-lg bg-sea-950/70 px-3 py-2 text-sm text-sea-300">
                  <Loader2 size={16} className="animate-spin" />
                  {connection === 'connecting' ? 'Đang kết nối…' : 'Không tới được máy chủ — đang thử lại…'}
                  <button type="button" onClick={onLeave} className="ml-auto font-semibold text-white hover:underline">
                    Hủy
                  </button>
                </div>
              )}
              {connection === 'connected' && !hasPlayers && (
                <div className="flex items-center gap-2 rounded-lg bg-sea-950/70 px-3 py-2 text-sm text-sea-300">
                  <Wifi size={16} className="text-emerald-400" /> Đã kết nối — đang vào phòng…
                  <button type="button" onClick={onLeave} className="ml-auto font-semibold text-white hover:underline">
                    Hủy
                  </button>
                </div>
              )}
              {connection === 'error' && (
                <div className="flex items-center gap-2 rounded-lg bg-rose-950/70 px-3 py-2 text-sm text-rose-200">
                  <WifiOff size={16} className="shrink-0" /> {connectionError ?? 'Không kết nối được. Hãy kiểm tra địa chỉ rồi thử lại.'}
                </div>
              )}

              <button
                type="submit"
                disabled={!ready || !url.trim() || !roomId.trim() || busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brass px-4 py-2.5 font-bold text-ink hover:bg-[#f0c874] disabled:cursor-not-allowed disabled:bg-sea-700 disabled:text-sea-300"
              >
                <Wifi size={16} /> Vào phòng
              </button>

              {onPractice && (
                <>
                  <div className="flex items-center gap-3 text-xs text-sea-300/70">
                    <span className="h-px flex-1 bg-sea-700" /> hoặc chơi một mình <span className="h-px flex-1 bg-sea-700" />
                  </div>

                  <div className="flex gap-3">
                    <select
                      value={bots}
                      onChange={(e) => setBots(Number(e.target.value))}
                      aria-label="Số máy đối thủ"
                      className="rounded-lg border border-sea-700 bg-sea-950 px-3 py-2 text-white"
                    >
                      {Array.from({ length: maxBots }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n} máy
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={practice}
                      disabled={!ready}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-sea-600 px-4 py-2.5 font-semibold hover:bg-sea-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Bot size={16} /> Chơi thử với máy
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
