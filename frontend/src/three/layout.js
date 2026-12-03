// Shaharcha rejasi: yo'llar to'ri, kvartallar, uchastkalar, minora va sohil.
//
//            z = -105  ── yo'l ──
//   [1|2]   [3|4]   [5|6]        har bir kvartalda 2 ta uchastka (shimoliy va janubiy)
//            z = -35   ── yo'l ──
//   [7|8]   [ BOG' ]  [9|10]
//            z = 35    ── yo'l ──
//  [11|12] [13|14] [15|16]
//            z = 105   ── yo'l ──
//        sohil bo'yi + Sensey Tower
//   ~~~~~~~~~~~~ ko'l ~~~~~~~~~~~~~      uzoqda — shahar siluetlari

export const ROAD_W = 10;
export const SIDEWALK_W = 3;
export const ROADS = [-105, -35, 35, 105];
export const EDGE = 110; // shahar chegarasi (tashqi yo'l cheti)
export const SHORE_Z = 150;
export const PLOT_W = 54;
export const PLOT_D = 27;

export const TOWER = { x: 0, z: 132, w: 24, d: 24, floors: 28, floorH: 3.6, baseH: 7.2 };

export const BLOCKS = [];
for (const bz of [-70, 0, 70]) for (const bx of [-70, 0, 70]) if (!(bx === 0 && bz === 0)) BLOCKS.push({ x: bx, z: bz });
export const PARK = { x: 0, z: 0, size: 54 };

// rot — uchastka "old" tomoni (+z lokal) qayoqqa qaraydi
export const PLOTS = BLOCKS.flatMap((b, i) => [
  { id: i * 2 + 1, x: b.x, z: b.z - PLOT_D / 2, rot: Math.PI, block: i },
  { id: i * 2 + 2, x: b.x, z: b.z + PLOT_D / 2, rot: 0, block: i },
]);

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
    R(-105, -105, 105, 105, true),
    R(-105, -105, 105, 105, false),
    R(-35, -35, 35, 35, true),
    R(-35, -35, 35, 35, false),
    R(-105, -35, 35, 105, true),
    R(-35, -105, 105, 35, false),
  ];
}
