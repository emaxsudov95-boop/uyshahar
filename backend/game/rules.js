// O'yin iqtisodining sof qoidalari (bazaga bog'liq emas) — server ham, brauzer ham shu fayldan foydalanadi,
// shuning uchun interfeysda ko'rsatilgan narx server hisoblagan narx bilan bir xil bo'ladi.

export const START_BALANCE = 100000;
export const HOLD_MINUTES = 10; // shaharga sotishdan oldin egalik qilish kerak bo'lgan vaqt
const RATES = { modern: 900, classic: 750, dark: 950, mediterranean: 820 };

/** Uy qurish narxi (uslub, maydon, qavat, basseyn, garaj; qishloqda arzonroq) */
export function buildCost({ style, area, floors, pool, garage, plot }) {
  const rate = RATES[style] || 850;
  let cost = Number(area) * rate;
  if (Number(floors) === 2) cost *= 1.1;
  if (pool) cost += 25000;
  cost += (Number(garage) || 0) * 8000;
  if (Number(plot) >= 101) cost *= 0.6;
  return Math.round(cost / 100) * 100;
}

/** Shaharga darhol sotilganda to'lanadigan narx: o'zi qurgan uy +40%, sotib olingan +12% */
export function citySalePrice(p) {
  // o'zi qurgan (hali hech kimga sotilmagan) uy — bozorga qo'yilgan bo'lsa ham bonus saqlanadi
  if (p.buildCost && p.paidPrice === p.buildCost) return Math.round((p.buildCost * 1.4) / 100) * 100;
  return Math.round(((p.paidPrice || p.price) * 1.12) / 100) * 100;
}

/** Shaharga sotishgacha qolgan daqiqalar (0 — sotsa bo'ladi) */
export function holdLeft(p, now = Date.now()) {
  if (!p.boughtAt) return 0;
  const m = (now - new Date(p.boughtAt).getTime()) / 60000;
  return Math.max(0, HOLD_MINUTES - m);
}
