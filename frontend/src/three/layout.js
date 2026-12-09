// Shahar rejasi: katta (GTA uslubidagi) 4 qatorli ko'chalar to'ri, mahallalar, uchastkalar, minoralar va sohil.
//
//          Chinorli mahallasi    |    Navro'z mahallasi     |   Yangiobod mahallasi
//   z=-200 ═════════════════════════════════════════════════════════════════════ Ulug'bek ko'chasi
//          [47|48][39|40] [17|18] [19|20] [21|22] [23|24] [25|26] [55|56][63|64]
//   z=-120 ═════════════════════════════════════════════════════════════════════ Navoiy ko'chasi
//          [49|50][41|42] [27|28] [ 1|2 ] [ 3|4 ] [ 5|6 ] [29|30] [57|58][65|66]
//   z=-40  ═════════════════════════════════════════════════════════════════════ Amir Temur shoh ko'chasi
//          [51|52][43|44] [31|32] [ 7|8 ] [ BOG' ] [9|10] [33|34] [59|60][67|68]
//   z=40   ═════════════════════════════════════════════════════════════════════ Mustaqillik shoh ko'chasi
//          [53|54][45|46] [35|36] [11|12] [13|14] [15|16] [37|38] [61|62][69|70]
//   z=120  ═════════════════════════════════════════════════════════════════════ Sohil ko'chasi
//               sohil bo'yi + Sensey Tower
//   ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ ko'l ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
// Uchastka raqamlari o'zgarmaydi (bazadagi uylar o'z raqami bilan qoladi), faqat joyi yangi to'rga moslashadi.

export const ROAD_W = 18; // 4 qator: har yo'nalishda 2 tadan + o'rtada ajratuvchi chiziq
export const SIDEWALK_W = 4;
export const PLOT_W = 54;
export const PLOT_D = 27;
export const SPACING = PLOT_W + 2 * SIDEWALK_W + ROAD_W; // 80 m — kvartallar orasidagi qadam
/** Yo'l markazidan har bir qator o'rtasigacha (o'ng tomonda: ichki va tashqi qator) */
export const LANES = [2.2, 5.8];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const COLS = range(-4, 4); // kvartal ustunlari: x = c * SPACING
export const ROWS = range(-2, 1); // kvartal qatorlari: z = r * SPACING
export const ROADS_X = range(-4, 5).map((i) => (i - 0.5) * SPACING); // x = const bo'lgan yo'llar (-360 … 360)
export const ROADS_Z = range(-2, 2).map((i) => (i - 0.5) * SPACING); // z = const bo'lgan yo'llar (-200 … 120)
export const EDGE_X = ROADS_X[ROADS_X.length - 1] + ROAD_W / 2; // shahar g'arb/sharq chegarasi
export const EDGE_N = ROADS_Z[0] - ROAD_W / 2; // shimoliy chegara
export const EDGE_S = ROADS_Z[ROADS_Z.length - 1] + ROAD_W / 2; // janubiy chegara (sohil bo'yi boshlanadi)
export const EDGE = EDGE_S;
export const SHORE_Z = EDGE_S + 41;

export const TOWER = { x: 0, z: EDGE_S + 22, w: 24, d: 24, floors: 28, floorH: 3.6, baseH: 7.2 };
/** Sohil bo'yidagi SENSEY RESTAURANT (Sensey Tower'ning g'arbida): eshigi shimolda (ko'cha tomonda),
 *  janubda — ko'lga qaragan terassa; g'arbiy qismida ochiq oshxona */
export const RESTAURANT = { x: -46, z: EDGE_S + 19.5, w: 30, d: 19, terrace: 3.4 };
/** Sohil bo'yidagi avtomoyka: g'arbdan sharqqa o'tadigan tunnel (mashina konveyerda yuradi) */
export const CARWASH = { x: 104, z: EDGE_S + 18.5, len: 20, w: 7.4, h: 4.8 };
/** CITY MALL — sohil bo'yida, eshigi shimolda (ko'cha tomonda): g'arbiy yarmi supermarket, sharqiy yarmi kiyim do'koni.
 *  Sohil bo'yidagi piyodalar yo'lagi (z ≈ EDGE+6 va SHORE_Z−6) bino oldidan va orqasidan o'tadi */
export const MALL = { x: -160, z: EDGE_S + 20.75, w: 78, d: 23.5, h: 8 };
/** SENSEY OSHXONA — milliy taomlar oshxonasi (Sensey Tower va avtomoyka orasida): o'yinchi shu yerda ishlaydi.
 *  Eshigi shimolda (ko'cha tomonda), zal — oldinda, oshxona (qozon, tandir, mangal…) — orqa devor bo'ylab */
export const OSHXONA = { x: 54, z: EDGE_S + 19.5, w: 24, d: 17 };
/** SENSEY OIL — yoqilg'i quyish shoxobchasi (avtomoykaning sharqida): soyabon w×d, mashinalar g'arb–sharq yo'nalishida kiradi */
export const AZS = { x: 150, z: EDGE_S + 16, w: 22, d: 12 };

const S = SPACING;
// Asl 8 ta kvartal (1–16 uchastkalar) — tartibi o'zgarmasin
const CORE = [];
for (const bz of [-S, 0, S]) for (const bx of [-S, 0, S]) if (!(bx === 0 && bz === 0)) CORE.push({ x: bx, z: bz });
// Ikkinchi halqa (17–38 uchastkalar) — tartibi o'zgarmasin
const EXTRA = [
  ...[-2, -1, 0, 1, 2].map((c) => ({ x: c * S, z: -2 * S })),
  { x: -2 * S, z: -S },
  { x: 2 * S, z: -S },
  { x: -2 * S, z: 0 },
  { x: 2 * S, z: 0 },
  { x: -2 * S, z: S },
  { x: 2 * S, z: S },
];
// Yangi mahallalar (39–70 uchastkalar): g'arbda Chinorli, sharqda Yangiobod
const NEW = [];
for (const c of [-3, -4, 3, 4]) for (const r of ROWS) NEW.push({ x: c * S, z: r * S });
export const BLOCKS = [...CORE, ...EXTRA, ...NEW];
export const PARK = { x: 0, z: 0, size: 54 };

// ─── Mahallalar va ko'chalar nomlari ───
// har bir mahalla — kvartallar to'plami (chegaralari yo'l markazlari bo'yicha)
export const MAHALLAS = [
  { id: 'markaz', name: 'Markaz', color: '#e8c27a', x1: -1.5 * S, x2: 1.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { id: 'navroz', name: "Navro'z", color: '#7fc8a9', x1: -2.5 * S, x2: 2.5 * S, z1: -2.5 * S, z2: -1.5 * S },
  { id: 'bogishamol', name: "Bog'ishamol", color: '#9fd27a', x1: -2.5 * S, x2: -1.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { id: 'oqtepa', name: 'Oqtepa', color: '#8fb4e8', x1: 1.5 * S, x2: 2.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { id: 'chinorli', name: 'Chinorli', color: '#e89a7f', x1: -4.5 * S, x2: -2.5 * S, z1: -2.5 * S, z2: 1.5 * S },
  { id: 'yangiobod', name: 'Yangiobod', color: '#c79fe8', x1: 2.5 * S, x2: 4.5 * S, z1: -2.5 * S, z2: 1.5 * S },
];
export const STREETS_Z = ["Ulug'bek ko'chasi", "Navoiy ko'chasi", "Amir Temur shoh ko'chasi", "Mustaqillik shoh ko'chasi", "Sohil ko'chasi"];
export const STREETS_X = ["Bobur ko'chasi", "Furqat ko'chasi", "Muqimiy ko'chasi", "Beruniy ko'chasi", "Ibn Sino ko'chasi", "Al-Xorazmiy ko'chasi", "Cho'lpon ko'chasi", "Oybek ko'chasi", "Qodiriy ko'chasi", "Hamza ko'chasi"];

/** Nuqta qaysi mahallada (shahar ichida bo'lmasa — null) */
export function mahallaAt(x, z) {
  const pad = ROAD_W / 2;
  return MAHALLAS.find((m) => x >= m.x1 - pad && x <= m.x2 + pad && z >= m.z1 - pad && z <= m.z2 + pad) || null;
}
/** Nuqta turgan (yoki eng yaqin, trotuar bilan birga) ko'cha nomi */
export function streetAt(x, z) {
  const near = ROAD_W / 2 + SIDEWALK_W + 1;
  if (x < ROADS_X[0] - near || x > ROADS_X[ROADS_X.length - 1] + near || z < ROADS_Z[0] - near || z > ROADS_Z[ROADS_Z.length - 1] + near) return null;
  let best = null;
  ROADS_Z.forEach((zr, i) => {
    const d = Math.abs(z - zr);
    if (d < near && (!best || d < best.d)) best = { d, name: STREETS_Z[i] };
  });
  ROADS_X.forEach((xr, i) => {
    const d = Math.abs(x - xr);
    if (d < near && (!best || d < best.d)) best = { d, name: STREETS_X[i] };
  });
  return best?.name || null;
}
// ─── Ko'l ustidagi ko'prik (narigi viloyatga) va qishloq ───
export const FAR_SHORE = SHORE_Z + 412; // ko'lning narigi qirg'og'i
// Ko'prik ilonsimon: suv ustida chapga-o'ngga to'lqinlanib buriladi, o'rtasi ko'tarilgan va yengil to'lqinli.
// amp — yon tomonga eng katta og'ish, waves — to'liq to'lqinlar soni, arch — o'rtadagi ko'tarilish, hump — kichik to'lqinlar
// Ko'prik shaharning g'arbida: Sohil ko'chasi davomidan boshlanadi.
export const BRIDGE = { x: -(EDGE_X + 95), z1: EDGE_S + 2, z2: FAR_SHORE + 38, w: 16, deck: 4.5, ramp: 38, amp: 30, waves: 2, arch: 6, hump: 1.3 };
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
// qishloq — ko'prikning narigi uchida (tor tuproq yo'llar, 70 m qadam)
const VX = BRIDGE.x,
  VZ = FAR_SHORE + 63;
export const VILLAGE_ROADS_X = [VX - 420, VX - 350, VX - 280, VX - 210, VX - 140, VX - 70, VX];
export const VILLAGE_ROADS_Z = [VZ, VZ + 70, VZ + 140, VZ + 210, VZ + 280];
export const VILLAGE_BLOCKS = [];
for (const z of [VZ + 35, VZ + 105, VZ + 175]) for (const x of [VX - 245, VX - 175, VX - 105, VX - 35]) VILLAGE_BLOCKS.push({ x, z });
// kengaytirilgan qishloq: shimolda 4-qator va g'arbda 5-ustun (eski uchastkalar raqami o'zgarmaydi — 125–140)
for (const x of [VX - 245, VX - 175, VX - 105, VX - 35]) VILLAGE_BLOCKS.push({ x, z: VZ + 245 });
for (const z of [VZ + 35, VZ + 105, VZ + 175, VZ + 245]) VILLAGE_BLOCKS.push({ x: VX - 315, z });
// yana kengaytirildi: g'arbda 6-ustun (141–148)
for (const z of [VZ + 35, VZ + 105, VZ + 175, VZ + 245]) VILLAGE_BLOCKS.push({ x: VX - 385, z });
/** Qishloq dalalari (g'arbda) */
export const FIELDS_X = VX - 515;

// ─── Sohil plyaji: qishloq oldida, ko'l bo'yida (ko'prikdan g'arbda) ───
export const BEACH = { x1: VX - 330, x2: VX - 16, z1: FAR_SHORE - 1, z2: FAR_SHORE + 44 };
/** Suvga kirib boriladigan yog'och pirs (ustida yurish mumkin) */
export const PIER = { x: BEACH.x2 - 100, z1: FAR_SHORE - 42, z2: FAR_SHORE + 2.5, w: 3.2, y: 0.32 };
/** Plyajda suvga kirib borish mumkin bo'lgan chuqurlik (qirg'oqdan shuncha metr) */
export const WADE = 12;
/** Ko'l qirg'og'idagi qum qiyaligi balandligi (FAR_SHORE da 0.015 → suv ostiga) */
export const shoreY = (z) => 0.015 + 0.0701 * (z - FAR_SHORE);

// ─── Qishloq orti: tepaliklar, offroad yo'l va botqoqlar ───
/** Tepalikli hudud (chegarasida yer sathi asta-sekin tekislanadi) */
export const OFFROAD = { x1: VX - 480, x2: VX + 60, z1: VZ + 300, z2: VZ + 680 };
/** Botqoqlar: markaz va radius (offroad yo'l ularning ichidan o'tadi) */
export const SWAMPS = [
  { x: VX - 292, z: VZ + 382, r: 30 },
  { x: VX - 205, z: VZ + 606, r: 26 },
  { x: VX - 66, z: VZ + 468, r: 34 },
  { x: VX - 412, z: VZ + 522, r: 24 },
];
export const SWAMP_LEVEL = -0.2; // botqoq suvi sathi
const SWAMP_BED = -0.78; // botqoq tubi
/** Offroad yo'l (yopiq halqa, nazorat nuqtalari) va qishloqdan unga kiradigan yo'l */
export const TRAIL_LOOP = [
  [-140, 336], [-212, 352], [-292, 382], [-372, 410], [-426, 468], [-412, 522], [-382, 588], [-300, 632],
  [-205, 606], [-128, 634], [-42, 618], [8, 560], [-24, 506], [-66, 468], [-92, 400],
].map(([x, z]) => [VX + x, VZ + z]);
export const TRAIL_SPUR = [
  [VX - 140, VZ + 282],
  [VX - 140, VZ + 336],
];
/** Yaylovlar (hayvonlar yuradigan, atrofi devor bilan o'ralgan joylar); gate — darvoza tomoni */
export const PASTURES = [
  { id: 'cows', x1: VX + 12, x2: VX + 92, z1: VZ + 6, z2: VZ + 92, gate: 'w', barn: 'e' },
  { id: 'horses', x1: VX + 12, x2: VX + 92, z1: VZ + 112, z2: VZ + 210, gate: 'w', barn: 'e' },
  { id: 'sheep', x1: FIELDS_X - 345, x2: FIELDS_X - 245, z1: VZ - 12, z2: VZ + 120, gate: 'e', barn: 'w' },
  { id: 'goats', x1: VX - 475, x2: VX - 410, z1: VZ + 590, z2: VZ + 665, gate: 's', barn: 'n' },
];

const smooth01 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
/** Tepaliklar balandligi (botqoqlar o'yilgan) — offroad hududida, boshqa joyda 0 */
export function terrainH(x, z) {
  const O = OFFROAD;
  if (x <= O.x1 || x >= O.x2 || z <= O.z1 || z >= O.z2) return 0;
  const e = Math.min(x - O.x1, O.x2 - x, z - O.z1, O.z2 - z);
  const raw =
    6.5 * Math.sin(x * 0.019 + 0.7) * Math.sin(z * 0.023 + 1.9) +
    3.2 * Math.sin(x * 0.043 - z * 0.029 + 2.3) +
    1.3 * Math.sin(x * 0.097 + z * 0.081 + 0.4) +
    0.45 * Math.sin(x * 0.21 - z * 0.17) +
    1.5;
  // yumshoq max(0, raw): tepaliklar orasida tekis o'tloqlar
  let h = ((raw + Math.sqrt(raw * raw + 3)) / 2) * smooth01(e / 45);
  for (const s of SWAMPS) {
    const dx = x - s.x,
      dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    const R = s.r * 1.75;
    if (d2 > R * R) continue;
    const d = (Math.sqrt(d2) / s.r) * (1 + 0.13 * Math.sin(Math.atan2(dz, dx) * 3 + s.x));
    const m = 1 - smooth01((d - 0.72) / 0.95);
    h = h * (1 - m) + SWAMP_BED * m;
  }
  return h;
}
/** Offroad yo'lining silliq nuqtalari (yopiq halqa, taxminan step m oraliqda) — Catmull-Rom egri chizig'i */
export function trailPoints(step = 2) {
  const P = TRAIL_LOOP,
    n = P.length,
    out = [];
  const f = (a, b, c, d, t) => {
    const t2 = t * t;
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t2 * t);
  };
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n],
      p1 = P[i],
      p2 = P[(i + 1) % n],
      p3 = P[(i + 2) % n];
    const k = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) out.push([f(p0[0], p1[0], p2[0], p3[0], j / k), f(p0[1], p1[1], p2[1], p3[1], j / k)]);
  }
  return out;
}

/** Botqoq suvining shu nuqtadagi chuqurligi (0 — quruq yer) */
export function swampDepth(x, z) {
  const h = terrainH(x, z);
  return h < SWAMP_LEVEL ? SWAMP_LEVEL - h : 0;
}

// ─── Biznes markazi (shaharning sharqi): sotib olinadigan osmono'par binolar ───
const BX = EDGE_X + 61; // birinchi qator binolar
export const BUSINESS = [
  { slot: 1, x: BX, z: -150, w: 30, d: 30, floors: 40, tint: 0x9fb4c8 },
  { slot: 2, x: BX + 72, z: -150, w: 26, d: 26, floors: 26, tint: 0xc8b89f },
  { slot: 3, x: BX, z: -45, w: 28, d: 28, floors: 34, tint: 0xd8c08a },
  { slot: 4, x: BX + 72, z: -45, w: 24, d: 24, floors: 22, tint: 0xa7c4b5 },
  { slot: 5, x: BX, z: 60, w: 26, d: 26, floors: 18, tint: 0xb8b8c8 },
  { slot: 6, x: BX + 72, z: 60, w: 28, d: 28, floors: 30, tint: 0x8fa3b8 },
].map((b) => ({ ...b, floorH: 3.6, baseH: 7.2 }));
export const BUSINESS_AREA = { x1: EDGE_X + 7, x2: BX + 110, z1: EDGE_N + 4, z2: EDGE_S - 14 };

// ─── Shahar markazi: bog' o'rtasidagi eng baland minora ───
export const CENTER_TOWER = { slot: 7, x: 0, z: 0, w: 24, d: 24, floors: 56, tint: 0xe6d2a8, floorH: 3.6, baseH: 7.2, spire: true, place: 'Shahar markazi' };
// ─── Elyor Tower: shaharning shimolida, poyga trassasi oldida — eng baland bino.
//     Sensey Tower — Markaz Tower — Elyor Tower bir chiziqda turadi. Eshigi shahar tomonga (janubga) qaragan.
export const ELYOR_TOWER = { slot: 8, x: 0, z: EDGE_N - 34, w: 26, d: 26, floors: 64, tint: 0xa9c8e6, floorH: 3.6, baseH: 7.2, spire: true, rot: Math.PI, place: 'Shimoliy maydon' };
/** Qavatma-qavat sotiladigan barcha osmono'par binolar (Sensey Tower'dan tashqari) */
export const SKYSCRAPERS = [...BUSINESS, CENTER_TOWER, ELYOR_TOWER];
/** Shahardan poyga trassasiga boradigan yo'l (Elyor Tower yonidan o'tadi) */
export const RACE_ROAD_X = ROADS_X[5];
/** slot bo'yicha bino (yo'q/0 — Sensey Tower) */
export function towerOf(slot) {
  return (slot && SKYSCRAPERS.find((s) => s.slot === slot)) || TOWER;
}

// ─── Poyga trassasi (shahar shimolida) ───
export const RACE = { cx: 0, cz: EDGE_N - 115, half: 100, r: 45, w: 14 };

/** Yurish/haydash mumkin bo'lgan dunyo chegarasi */
export const WORLD = { x1: FIELDS_X - 380, x2: BUSINESS_AREA.x2 + 260, z1: RACE.cz - 470, z2: OFFROAD.z2 + 40 };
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

/** Yer sathi balandligi (ko'prik ustida ko'tariladi, qishloq ortida — tepaliklar va botqoqlar) */
export function groundY(x, z) {
  if (z > OFFROAD.z1) return terrainH(x, z);
  // plyaj: pirs ustida — taxta balandligi, suv bo'yida — qum qiyaligi
  if (z < FAR_SHORE + 2.5 && x > BEACH.x1 && x < BEACH.x2) {
    if (Math.abs(x - PIER.x) < PIER.w / 2 && z > PIER.z1) return PIER.y;
    if (z < FAR_SHORE && z > FAR_SHORE - WADE - 2) return shoreY(z);
  }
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
// (qishloqda trotuar yo'q — 2.2 m plitka yo'lak; chiziq uchastkadan 1.5 m da)
export function sidewalkLoops() {
  const loops = [];
  for (const b of [...BLOCKS, PARK, ...VILLAGE_BLOCKS]) {
    const o = PLOT_W / 2 + (b.z > FAR_SHORE ? 1.5 : SIDEWALK_W / 2);
    loops.push([
      [b.x - o, b.z - o],
      [b.x + o, b.z - o],
      [b.x + o, b.z + o],
      [b.x - o, b.z + o],
    ]);
  }
  return loops;
}

// Avtomobillar uchun halqa marshrutlar (o'ng tomonlama harakat, har yo'nalishda 2 qator):
// [x1, z1, x2, z2] — yo'l to'ridagi indekslar, n — shu halqadagi mashinalar soni
export function carLoops() {
  const X = ROADS_X,
    Z = ROADS_Z;
  const last = X.length - 1;
  const rects = [
    [0, 0, last, 4, 5], // butun shahar atrofi
    [2, 0, last - 2, 4, 4], // ikkinchi halqa
    [3, 1, last - 3, 4, 3], // markaz
    [4, 2, last - 4, 3, 2], // bog' atrofi
    [0, 2, last, 3, 5], // Amir Temur — Mustaqillik shoh ko'chalari
    [1, 0, last - 1, 1, 4], // Ulug'bek — Navoiy
    [0, 1, 2, 3, 2], // Chinorli
    [last - 2, 1, last, 3, 2], // Yangiobod
    [1, 0, 3, 4, 3],
    [last - 3, 0, last - 1, 4, 3],
    [4, 0, last - 4, 4, 2],
    [0, 3, 4, 4, 2], // Sohil ko'chasi (g'arb)
    [last - 4, 3, last, 4, 2], // Sohil ko'chasi (sharq)
  ];
  const loops = [];
  rects.forEach(([a, b, c, d, n], i) => {
    for (const cw of [true, false]) loops.push({ x1: X[a], z1: Z[b], x2: X[c], z2: Z[d], cw, lane: (i + (cw ? 0 : 1)) % 2, n });
  });
  return loops;
}
