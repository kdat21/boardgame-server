import { Suspense, lazy } from 'react';
import { characterChoices } from './characters.js';

// three.js is only downloaded once a lobby actually shows a preview.
const CharacterPreview = lazy(() => import('./three/Figures.jsx').then((m) => ({ default: m.CharacterPreview })));

function renderPreview(props) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <CharacterPreview {...props} />
    </Suspense>
  );
}

/**
 * Everything the shared lobby needs for a character select, in one call:
 *
 *   <Lobby {...characterSelect({ defaultId: 'horse' })} … />
 *
 * @param defaultId  what a new player starts on (a character or a piece id)
 * @param pieces     extra board-game pieces to offer (see PIECES in ./characters.js)
 * Returns { variants, defaultVariant, renderPreview } for @boardgames/client-core's Lobby.
 * Players' picks arrive in JOIN_ROOM as `variant`; draw them with <Figure> from
 * @boardgames/ui/three and resolveVariant(variant, playerId, defaultId) for anyone who didn't pick.
 */
export function characterSelect({ defaultId, pieces } = {}) {
  const variants = characterChoices({ defaultId, pieces });
  return { variants, defaultVariant: variants[0].id, renderPreview };
}
