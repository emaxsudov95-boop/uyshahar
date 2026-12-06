// Shaharcha rejasi: yo'llar to'ri, kvartallar, uchastkalar, minora va sohil.
//
//   z=-175 ───────────────────────────────────────── yo'l
//          [17|18] [19|20] [21|22] [23|24] [25|26]     yangi shimoliy qator
//   z=-105 ─────────────────────────────────────────
//          [27|28] [ 1|2 ] [ 3|4 ] [ 5|6 ] [29|30]
//   z=-35  ─────────────────────────────────────────
//          [31|32] [ 7|8 ] [ BOG' ] [9|10] [33|34]
//   z=35   ─────────────────────────────────────────
//          [35|36] [11|12] [13|14] [15|16] [37|38]
//   z=105  ─────────────────────────────────────────
//               sohil bo'yi + Sensey Tower
//   ~~~~~~~~~~~~~~~~~~~ ko'l ~~~~~~~~~~~~~~~~~~~~
// Eski 1–16 uchastkalar o'z joyida qoladi (bazadagi uylar ko'chmaydi).

export const ROAD_W = 10;
export const SIDEWALK_W = 3;
export const ROADS_X = [-175, -105, -35, 35, 105, 175]; // x = const bo'lgan yo'llar
export const ROADS_Z = [-175, -105, -35, 35, 105]; // z = const bo'lgan yo'llar
export const EDGE_X = 180; // shahar g'arb/sharq chegarasi
export const EDGE_N = -180; // shimoliy chegara
export const EDGE_S = 110; // janubiy chegara (sohil bo'yi boshlanadi)
export const EDGE = EDGE_S;
export const SHORE_Z = 150;
export const PLOT_W = 54;
export const PLOT_D = 27;

export const TOWER = { x: 0, z: 132, w: 24, d: 24, floors: 28, floorH: 3.6, baseH: 7.2 };

// Asl 8 ta kvartal (1–16 uchastkalar) — tartibi o'zgarmasin
const CORE = [];
for (const bz of [-70, 0, 70]) for (const bx of [-70, 0, 70]) if (!(bx === 0 && bz === 0)) CORE.push({ x: bx, z: bz });
// Yangi kvartallar (17–38 uchastkalar)
const EXTRA = [
  ...[-140, -70, 0, 70, 140].map((x) => ({ x, z: -140 })),
  { x: -140, z: -70 },
  { x: 140, z: -70 },
  { x: -140, z: 0 },
  { x: 140, z: 0 },
  { x: -140, z: 70 },
  { x: 140, z: 70 },
];
export const BLOCKS = [...CORE, ...EXTRA];
export const PARK = { x: 0, z: 0, size: 54 };

// ─── Ko'l ustidagi ko'prik (narigi viloyatga) va qishloq ───
export const FAR_SHORE = 562; // ko'lning narigi qirg'og'i
// Ko'prik ilonsimon: suv ustida chapga-o'ngga to'lqinlanib buriladi, o'rtasi ko'tarilgan va yengil to'lqinli.
// amp — yon tomonga eng katta og'ish, waves — to'liq to'lqinlar soni, arch — o'rtadagi ko'tarilish, hump — kichik to'lqinlar
export const BRIDGE = { x: -275, z1: 112, z2: 600, w: 16, deck: 4.5, ramp: 38, amp: 30, waves: 2, arch: 6, hump: 1.3 };
const bridgeU = (z) => (z - (BRIDGE.z1 + BRIDGE.ramp)) / (BRIDGE.z2 - BRIDGE.z1 - 2 * BRIDGE.ramp);
/** Ko'prik o'q chizig'ining x koordinatasi (qiyaliklarda — to'g'ri) */
export function bridgeX(z) {
  const u = bridgeU(z);
  if (u <= 0 || u >= 1) return BRIDGE.x;
  return BRIDGE.x + BRIDGE.amp * Math.sin(2 * Math.PI * BRIDGE.waves * u) * Math.sin(Math.PI * u);
}
/** Ko'prik yo'lining balandligi z nuqtada */
export function bridgeDeck(z) {
  const B = BRIDGE;
  if (z < B.z1 || z > B.z2) return 0;
  if (z < B.z1 + B.ramp) return ((z - B.z1) / B.ramp) * B.deck;
  if (z > B.z2 - B.ramp) return ((B.z2 - z) / B.ramp) * B.deck;
  const u = bridgeU(z);
  return B.deck + B.arch * Math.sin(Math.PI * u) + B.hump * Math.sin(6 * Math.PI * u);
}
export const VILLAGE_ROADS_X = [-555, -485, -415, -345, -275];
export const VILLAGE_ROADS_Z = [625, 695, 765, 835];
export const VILLAGE_BLOCKS = [];
for (const z of [660, 730, 800]) for (const x of [-520, -450, -380, -310]) VILLAGE_BLOCKS.push({ x, z });

// ─── Biznes markazi (shaharning sharqi): sotib olinadigan osmono'par binolar ───
export const BUSINESS = [
  { slot: 1, x: 240, z: -130, w: 30, d: 30, floors: 40, tint: 0x9fb4c8 },
  { slot: 2, x: 312, z: -130, w: 26, d: 26, floors: 26, tint: 0xc8b89f },
  { slot: 3, x: 240, z: -40, w: 28, d: 28, floors: 34, tint: 0xd8c08a },
  { slot: 4, x: 312, z: -40, w: 24, d: 24, floors: 22, tint: 0xa7c4b5 },
  { slot: 5, x: 240, z: 50, w: 26, d: 26, floors: 18, tint: 0xb8b8c8 },
  { slot: 6, x: 312, z: 50, w: 28, d: 28, floors: 30, tint: 0x8fa3b8 },
].map((b) => ({ ...b, floorH: 3.6, baseH: 7.2 }));
export const BUSINESS_AREA = { x1: 186, x2: 350, z1: -178, z2: 92 };

// ─── Shahar markazi: bog' o'rtasidagi eng baland minora ───
export const CENTER_TOWER = { slot: 7, x: 0, z: 0, w: 24, d: 24, floors: 56, tint: 0xe6d2a8, floorH: 3.6, baseH: 7.2, spire: true, place: 'Shahar markazi' };
// ─── Elyor Tower: shaharning shimolida, poyga trassasi oldida — eng baland bino.
//     Sensey Tower — Markaz Tower — Elyor Tower bir chiziqda turadi. Eshigi shahar tomonga (janubga) qaragan.
export const ELYOR_TOWER = { slot: 8, x: 0, z: -214, w: 26, d: 26, floors: 64, tint: 0xa9c8e6, floorH: 3.6, baseH: 7.2, spire: true, rot: Math.PI, place: 'Shimoliy maydon' };
/** Qavatma-qavat sotiladigan barcha osmono'par binolar (Sensey Tower'dan tashqari) */
export const SKYSCRAPERS = [...BUSINESS, CENTER_TOWER, ELYOR_TOWER];
/** Shahardan poyga trassasiga boradigan yo'l (Elyor Tower yonidan o'tadi) */
export const RACE_ROAD_X = 35;
/** slot bo'yicha bino (yo'q/0 — Sensey Tower) */
export function towerOf(slot) {
  return (slot && SKYSCRAPERS.find((s) => s.slot === slot)) || TOWER;
}

// ─── Poyga trassasi (shahar shimolida) ───
export const RACE = { cx: 0, cz: -295, half: 100, r: 45, w: 14 };
/** Trassa markaziy chizig'i bo'yicha nazorat nuqtalari (1 aylana, start/finish — pastki to'g'ri yo'lda) */
export function raceCheckpoints() {
  const { cx, cz, half, r } = RACE;
  const pts = [];
  pts.push([cx + half * 0.5, cz + r], [cx + half, cz + r]);
  for (let k = 1; k <= 3; k++) {
    const a = Math.PI / 2 - (k * Math.PI) / 4; // o'ng yarim aylana
    pts.push([cx + half + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  pts.push([cx + half * 0.3, cz - r], [cx - half * 0.5, cz - r], [cx - half, cz - r]);
  for (let k = 1; k <= 3; k++) {
    const a = -Math.PI / 2 - (k * Math.PI) / 4; // chap yarim aylana
    pts.push([cx - half + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  pts.push([cx, cz + r]); // finish
  return pts.map(([x, z]) => ({ x, z }));
}

/** Yer sathi balandligi (ko'prik ustida ko'tariladi) */
export function groundY(x, z) {
  const B = BRIDGE;
  if (z < B.z1 || z > B.z2 || Math.abs(x - bridgeX(z)) > B.w / 2 + 0.5) return 0;
  return bridgeDeck(z);
}

// rot — uchastka "old" tomoni (+z lokal) qayoqqa qaraydi
const plotsOf = (blocks, base) =>
  blocks.flatMap((b, i) => [
    { id: base + i * 2 + 1, x: b.x, z: b.z - PLOT_D / 2, rot: Math.PI, block: i },
    { id: base + i * 2 + 2, x: b.x, z: b.z + PLOT_D / 2, rot: 0, block: i },
  ]);
export const CITY_PLOTS = plotsOf(BLOCKS, 0);
export const VILLAGE_PLOTS = plotsOf(VILLAGE_BLOCKS, 100).map((p) => ({ ...p, village: true }));
export const PLOTS = [...CITY_PLOTS, ...VILLAGE_PLOTS];
export const PLOT_COUNT = CITY_PLOTS.length;

export function plotById(id) {
  return PLOTS.find((p) => p.id === id);
}

/** Minora kvartirasi qavatining balandligi (spec — qaysi bino, standart: Sensey Tower) */
export function towerFloorY(floor, spec = TOWER) {
  return spec.baseH + (floor - 1) * spec.floorH;
}

// Piyodalar yo'laklari: har bir kvartal atrofida trotuar markazi bo'ylab
export function sidewalkLoops() {
  const loops = [];
  for (const b of [...BLOCKS, PARK, ...VILLAGE_BLOCKS]) {
    const o = PLOT_W / 2 + SIDEWALK_W / 2;
    loops.push([
      [b.x - o, b.z - o],
      [b.x + o, b.z - o],
      [b.x + o, b.z + o],
      [b.x - o, b.z + o],
    ]);
  }
  return loops;
}

// Avtomobillar uchun halqa marshrutlar (o'ng tomonlama harakat)
export function carLoops() {
  const R = (x1, z1, x2, z2, cw) => ({ x1, z1, x2, z2, cw });
  return [
    R(-175, -175, 175, 105, true),
    R(-175, -175, 175, 105, false),
    R(-105, -105, 105, 105, true),
    R(-105, -105, 105, 105, false),
    R(-35, -35, 35, 35, true),
    R(-35, -35, 35, 35, false),
    R(-175, -35, 35, 105, true),
    R(-35, -175, 175, 35, false),
    R(-105, -175, 105, -35, true),
    R(35, -105, 175, 105, false),
  ];
}
