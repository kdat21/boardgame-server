import { Bot, Plus, X } from 'lucide-react';
import { Lobby as SharedLobby, useSession } from '@boardgames/client-core';
import { characterSelect } from '@boardgames/ui';
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, RULE_CHOICES } from '@games/co-ca-ngua-engine';
import { useNgua } from '../store.js';
import { actions } from '../socket.js';
import { DEFAULT_PIECE, RULE_HINTS, RULE_LABELS } from '../view.js';

// Every character can race; the horse is the default piece.
const characters = characterSelect({ defaultId: DEFAULT_PIECE });

/** The host sets the house rules in the waiting room; everyone else sees them. */
function RulesSettings() {
  const s = useNgua((st) => st.s);
  const myId = useSession((st) => st.myId);
  if (!s) return null;
  const host = s.hostId === myId;
  const keys = Object.keys(RULE_CHOICES).filter((k) => k !== 'minutes' || s.rules.mode === 'timed');
  const bots = s.players.filter((p) => p.isBot);

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <h3 className="font-display text-lg font-bold">Luật chơi</h3>
        {!host && <span className="ml-auto text-xs text-sea-300">Chỉ chủ phòng được chỉnh</span>}
      </div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {keys.map((k) => (
          <div key={k}>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-sea-300" title={RULE_HINTS[k]}>
              {RULE_LABELS[k].title}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RULE_CHOICES[k].map((value) => (
                <button
                  key={String(value)}
                  disabled={!host}
                  onClick={() => actions.configure({ [k]: value })}
                  className={`rounded-lg border px-2.5 py-1 text-sm transition disabled:cursor-default ${
                    s.rules[k] === value ? 'border-brass bg-brass/15 font-bold' : 'border-sea-700 enabled:hover:border-sea-600'
                  }`}
                >
                  {RULE_LABELS[k].options[String(value)]}
                </button>
              ))}
            </div>
            {RULE_HINTS[k] && <p className="mt-1 text-[11px] leading-snug text-sea-300/70">{RULE_HINTS[k]}</p>}
          </div>
        ))}
      </div>

      {host && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sea-700 pt-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-sea-300">Máy chơi cùng</span>
          {bots.map((b) => (
            <span key={b.id} className="flex items-center gap-1 rounded-full bg-sea-950/70 py-1 pl-2.5 pr-1 text-sm">
              <Bot size={13} /> {b.name}
              <button onClick={() => actions.removeBot(b.id)} className="rounded-full p-0.5 hover:bg-sea-800" aria-label={`Bỏ ${b.name}`}>
                <X size={13} />
              </button>
            </span>
          ))}
          <button
            onClick={actions.addBot}
            disabled={s.players.length >= MAX_PLAYERS}
            className="flex items-center gap-1 rounded-full border border-sea-600 px-3 py-1 text-sm font-semibold hover:bg-sea-800 disabled:opacity-40"
          >
            <Plus size={13} /> Thêm máy
          </button>
        </div>
      )}
    </div>
  );
}

export default function Lobby() {
  const s = useNgua((st) => st.s);
  return (
    <SharedLobby
      title="Cờ Cá Ngựa"
      tagline="Đưa cả bốn chú ngựa về chuồng — nhớ đá ngựa đối thủ dọc đường!"
      colors={PLAYER_COLORS}
      {...characters}
      gameId="co-ca-ngua"
      players={s?.players ?? []}
      hostId={s?.hostId}
      minPlayers={MIN_PLAYERS}
      maxPlayers={MAX_PLAYERS}
      maxBots={MAX_PLAYERS - 1}
      onJoin={actions.connect}
      onPractice={actions.startPractice}
      onStart={actions.startGame}
      settings={s ? <RulesSettings /> : null}
    />
  );
}
