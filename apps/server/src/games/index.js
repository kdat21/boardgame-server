// Game registry. To add a board game, write a module with the shape below
// and list it here; rooms, seats, reconnection and limits are handled for you.
//
//   export default {
//     id: 'my-game',            // what clients send as `game` in JOIN_ROOM
//     name: 'My Game',
//     maxPlayers: 4,
//     create({ roomId, broadcast, sendTo, timeScale }) {
//       // broadcast(event, payload, { volatile }?) sends to everyone in the room
//       // (volatile: may be dropped for a slow client — for real-time snapshots);
//       // sendTo(playerId, event, payload) sends to one player (hidden information).
//       return {
//         addPlayer({ id, name, color }),   // -> truthy if seated, falsy if refused
//         removePlayer(id),                 // only called before the game starts
//         setConnected(id, connected),      // a seated player dropped or came back
//         handle(playerId, event, payload), // any client event except JOIN_ROOM / LEAVE_ROOM
//         getState(playerId),               // what this (re)joining player may see
//         getPhase(),                       // 'waiting' | 'playing' | 'ended'
//         dispose(),                        // stop timers; the room is being deleted
//       };
//     },
//   };

import coCaNgua from './coCaNgua.js';
import coTyPhu from './coTyPhu.js';
import voDai from './voDai.js';
import phaoTet from './phaoTet.js';

const games = new Map([coTyPhu, phaoTet, coCaNgua, voDai].map((game) => [game.id, game]));

export const getGame = (id) => games.get(id);
export const listGames = () => [...games.values()].map(({ id, name, maxPlayers }) => ({ id, name, maxPlayers }));
