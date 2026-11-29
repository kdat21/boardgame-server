// Games this site offers. `id` is both the URL path (/<id>) and the id the
// server knows the game by. Each game's code is downloaded only when opened.
export const games = [
  {
    id: 'co-ty-phu',
    name: 'Cờ Tỷ Phú',
    tagline: 'Hành trình xuyên Việt',
    players: '2–4 người',
    load: () => import('@games/co-ty-phu-client'),
  },
  {
    id: 'phao-tet',
    name: 'Exploding Kittens',
    tagline: 'Kittens, explosions, laser beams and sometimes goats',
    players: '2–8 người',
    load: () => import('@games/phao-tet-client'),
  },
  {
    id: 'co-ca-ngua',
    name: 'Cờ Cá Ngựa',
    tagline: 'Đua ngựa về chuồng, đá ngựa đối thủ',
    players: '2–4 người',
    load: () => import('@games/co-ca-ngua-client'),
  },
  {
    id: 'vo-dai',
    name: 'Võ Đài Hỗn Chiến',
    tagline: 'Đấm, đá, hất văng đối thủ khỏi võ đài · cần bàn phím',
    players: '2–4 người',
    load: () => import('@games/vo-dai-client'),
  },
];
