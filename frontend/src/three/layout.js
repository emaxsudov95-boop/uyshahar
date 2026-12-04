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

// rot — uchastka "old" tomoni (+z lokal) qayoqqa qaraydi
export const PLOTS = BLOCKS.flatMap((b, i) => [
  { id: i * 2 + 1, x: b.x, z: b.z - PLOT_D / 2, rot: Math.PI, block: i },
  { id: i * 2 + 2, x: b.x, z: b.z + PLOT_D / 2, rot: 0, block: i },
]);
export const PLOT_COUNT = PLOTS.length;

export function plotById(id) {
  return PLOTS.find((p) => p.id === id);
}

/** Tower kvartirasi qavatining balandligi */
export function towerFloorY(floor) {
  return TOWER.baseH + (floor - 1) * TOWER.floorH;
}

// Piyodalar yo'laklari: har bir kvartal atrofida trotuar markazi bo'ylab
export function sidewalkLoops() {
  const loops = [];
  for (const b of [...BLOCKS, PARK]) {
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
