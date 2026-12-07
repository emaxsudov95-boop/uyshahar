// Shahar rejasining server uchun qisqa nusxasi (frontend/src/three/layout.js bilan bir xil bo'lsin):
// uchastka raqami → kvartal → mahalla va eng yaqin ko'cha nomi.

const S = 80; // kvartallar qadami
const CORE = [];
for (const bz of [-S, 0, S]) for (const bx of [-S, 0, S]) if (!(bx === 0 && bz === 0)) CORE.push({ x: bx, z: bz });
const EXTRA = [
  ...[-2, -1, 0, 1, 2].map((c) => ({ x: c * S, z: -2 * S })),
  { x: -2 * S, z: -S },
  { x: 2 * S, z: -S },
  { x: -2 * S, z: 0 },
  { x: 2 * S, z: 0 },
  { x: -2 * S, z: S },
  { x: 2 * S, z: S },
];
const NEW = [];
for (const c of [-3, -4, 3, 4]) for (const r of [-2, -1, 0, 1]) NEW.push({ x: c * S, z: r * S });
const BLOCKS = [...CORE, ...EXTRA, ...NEW];

export const CITY_PLOT_COUNT = BLOCKS.length * 2; // 70

const MAHALLAS = [
  { name: 'Markaz', x1: -1.5 * S, x2: 1.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { name: "Navro'z", x1: -2.5 * S, x2: 2.5 * S, z1: -2.5 * S, z2: -1.5 * S },
  { name: "Bog'ishamol", x1: -2.5 * S, x2: -1.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { name: 'Oqtepa', x1: 1.5 * S, x2: 2.5 * S, z1: -1.5 * S, z2: 1.5 * S },
  { name: 'Chinorli', x1: -4.5 * S, x2: -2.5 * S, z1: -2.5 * S, z2: 1.5 * S },
  { name: 'Yangiobod', x1: 2.5 * S, x2: 4.5 * S, z1: -2.5 * S, z2: 1.5 * S },
];
const ROADS_X = Array.from({ length: 10 }, (_, i) => (i - 4.5) * S);
const ROADS_Z = Array.from({ length: 5 }, (_, i) => (i - 2.5) * S);
const STREETS_Z = ["Ulug'bek ko'chasi", "Navoiy ko'chasi", "Amir Temur shoh ko'chasi", "Mustaqillik shoh ko'chasi", "Sohil ko'chasi"];
const STREETS_X = ["Bobur ko'chasi", "Furqat ko'chasi", "Muqimiy ko'chasi", "Beruniy ko'chasi", "Ibn Sino ko'chasi", "Al-Xorazmiy ko'chasi", "Cho'lpon ko'chasi", "Oybek ko'chasi", "Qodiriy ko'chasi", "Hamza ko'chasi"];

/** Shahar uchastkasi haqida: { x, z, mahalla, street } yoki null */
export function plotInfo(plot) {
  if (!(plot >= 1 && plot <= CITY_PLOT_COUNT)) return null;
  const b = BLOCKS[Math.floor((plot - 1) / 2)];
  const north = plot % 2 === 1; // toq raqamli uchastka kvartalning shimoliy yarmida, old tomoni shimolga qaragan
  const z = b.z + (north ? -13.5 : 13.5);
  const m = MAHALLAS.find((q) => b.x >= q.x1 && b.x <= q.x2 && b.z >= q.z1 && b.z <= q.z2);
  // uyning old tomoni qaragan ko'cha
  const zi = ROADS_Z.findIndex((r) => Math.abs(r - (b.z + (north ? -S / 2 : S / 2))) < 1);
  return { x: b.x, z, mahalla: m?.name || 'Markaz', street: STREETS_Z[zi] || STREETS_X[ROADS_X.findIndex((r) => r > b.x)] || '' };
}
