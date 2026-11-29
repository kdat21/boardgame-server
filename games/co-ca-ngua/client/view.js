// What both boards (2D and 3D) need to draw the game from this player's side.
import { useMemo } from 'react';
import { useSession } from '@boardgames/client-core';
import { GRID, SEATING, rotate } from '@games/co-ca-ngua-engine';
import { useNgua } from './store.js';

export const EMPTY_SEAT = '#8a7a66';

/** The piece players race with unless they pick a character in the lobby (bots too). */
export const DEFAULT_PIECE = 'horse';

/** Labels shown for the house rules, in the waiting room and the rules dialog. */
export const RULE_LABELS = {
  exit: { title: 'Xuất chuồng', options: { 6: 'Gieo được 6', '1-6': 'Gieo được 1 hoặc 6' } },
  jump: { title: 'Nhảy qua ngựa khác', options: { false: 'Không được', true: 'Được' } },
  home: { title: 'Lên chuồng', options: { exact: 'Đúng số từng bậc', free: 'Đi theo số gieo' } },
  dice: { title: 'Xúc xắc', options: { 1: '1 viên', 2: '2 viên' } },
  reverse: { title: 'Đi lùi', options: { off: 'Không', capture: 'Chỉ khi đá được', any: 'Tùy ý' } },
  captureOnStart: { title: 'Xuất chuồng đá ngựa ở cửa', options: { true: 'Có', false: 'Không' } },
  mode: { title: 'Kiểu ván', options: { normal: 'Đến khi có người thắng', timed: 'Tính giờ' } },
  minutes: { title: 'Thời gian', options: { 5: '5 phút', 10: '10 phút', 15: '15 phút', 20: '20 phút', 30: '30 phút' } },
};

export const RULE_HINTS = {
  exit: 'Số phải gieo được để đưa một ngựa ra cửa chuồng.',
  jump: 'Mặc định ngựa không được vượt qua bất kỳ ngựa nào đứng chắn đường (kể cả trong chuồng đích).',
  home: 'Đúng số: từ cửa gieo n lên bậc n, sau đó muốn lên bậc k phải gieo đúng k.',
  dice: 'Hai viên: mỗi viên là một nước đi riêng; đổ đôi được gieo thêm; đôi 6 ra được hai ngựa.',
  reverse: 'Ngựa trên đường có thể lùi lại theo số gieo, để đá ngựa đang đuổi phía sau.',
  captureOnStart: 'Ngựa đối thủ đứng ở cửa xuất chuồng của bạn sẽ bị đá khi bạn ra quân.',
  mode: 'Tính giờ: hết giờ thì xếp hạng theo điểm — điểm chuồng (tổng số bậc) trước, rồi điểm đường đi.',
};

/** Quarter turns that put this player's stable in the bottom-left corner. */
export function viewTurns(seat) {
  return seat === null || seat === undefined ? 0 : (((1 - seat) % 4) + 4) % 4;
}

export function useBoardView() {
  const s = useNgua((st) => st.s);
  const myId = useSession((st) => st.myId);
  return useMemo(() => {
    if (!s) return null;
    const me = s.players.find((p) => p.id === myId) ?? null;
    // Before the start, seats are not assigned yet: show where everyone will sit.
    const seats = SEATING[Math.max(1, s.players.length)] ?? SEATING[4];
    const seatOf = (p, i) => p.seat ?? seats[i] ?? null;
    const bySeat = {};
    s.players.forEach((p, i) => (bySeat[seatOf(p, i)] = p));
    const mySeat = me ? seatOf(me, s.players.indexOf(me)) : null;
    const turns = viewTurns(mySeat);
    const myTurn = s.phase === 'playing' && s.currentId === myId;
    return {
      s,
      me,
      myId,
      myTurn,
      bySeat,
      turns,
      color: (seat) => bySeat[seat]?.color ?? EMPTY_SEAT,
      /** A board cell (row, col) as seen from this player's side. */
      view: (cell) => rotate(cell, turns),
      legal: myTurn && s.turn?.stage === 'move' ? s.turn.legal : [],
    };
  }, [s, myId]);
}

export const GRID_SIZE = GRID;
