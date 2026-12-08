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

// ─────────────── Yo'l harakati jarimalari ───────────────
export const SPEED_LIMIT = 80; // km/soat — shahar ko'chalaridagi radarlar
export const FINE_NAMES = { speed: 'Tezlikni oshirish', redlight: "Qizil chiroqdan o'tish", crash: 'Mashinani urib ketish' };

/** Jarima summasi: tezlik — limitdan oshgan har km/soat uchun, qizil chiroq — qat'iy, urilish — zarba kuchiga qarab */
export function fineAmount(kind, { speed = 0, limit = SPEED_LIMIT } = {}) {
  const v = Math.max(0, Math.min(400, Number(speed) || 0));
  if (kind === 'speed') return Math.min(3000, 150 + Math.max(0, Math.round(v - (Number(limit) || SPEED_LIMIT))) * 12);
  if (kind === 'redlight') return 500;
  if (kind === 'crash') return Math.min(2500, 300 + Math.round(v) * 6);
  return 0;
}

// ─────────────── Avtomoyka va avtoservis ───────────────
/** Xizmat narxi: wash — yuvish, repair — ta'mirlash (shikastga qarab), full — ikkalasi (10% chegirma) */
export function serviceCost(kind, dmg = 0) {
  const d = Math.max(0, Math.min(100, Number(dmg) || 0));
  const wash = 60;
  const repair = d < 1 ? 0 : Math.max(150, Math.round((d * 9) / 10) * 10);
  if (kind === 'wash') return wash;
  if (kind === 'repair') return repair;
  if (kind === 'full') return Math.round(((wash + repair) * 0.9) / 10) * 10;
  return 0;
}

// ─────────────── City Mall: oziq-ovqat va kiyimlar ───────────────
// cook — pishirish uchun masalliq, eat — shundoq yeyiladi (to'q yurish daqiqalari)
export const FOODS = {
  rice: { name: 'Guruch', emoji: '🍚', price: 8, cook: true },
  carrot: { name: 'Sabzi', emoji: '🥕', price: 3, cook: true },
  onion: { name: 'Piyoz', emoji: '🧅', price: 2, cook: true },
  meat: { name: "Mol go'shti", emoji: '🥩', price: 25, cook: true },
  chicken: { name: 'Tovuq', emoji: '🍗', price: 18, cook: true },
  egg: { name: 'Tuxum', emoji: '🥚', price: 4, cook: true },
  potato: { name: 'Kartoshka', emoji: '🥔', price: 4, cook: true },
  tomato: { name: 'Pomidor', emoji: '🍅', price: 3, cook: true },
  cucumber: { name: 'Bodring', emoji: '🥒', price: 3, cook: true },
  flour: { name: 'Un', emoji: '🌾', price: 5, cook: true },
  milk: { name: 'Sut', emoji: '🥛', price: 5, cook: true, eat: 2 },
  oil: { name: "O'simlik yog'i", emoji: '🫗', price: 6, cook: true },
  pasta: { name: 'Makaron', emoji: '🍝', price: 6, cook: true },
  cheese: { name: 'Pishloq', emoji: '🧀', price: 9, cook: true, eat: 2 },
  bread: { name: 'Non', emoji: '🍞', price: 3, eat: 3 },
  apple: { name: 'Olma', emoji: '🍎', price: 2, eat: 2 },
  banana: { name: 'Banan', emoji: '🍌', price: 3, eat: 2 },
  juice: { name: 'Sharbat', emoji: '🧃', price: 5, eat: 2 },
  chocolate: { name: 'Shokolad', emoji: '🍫', price: 4, eat: 2 },
  icecream: { name: 'Muzqaymoq', emoji: '🍦', price: 6, eat: 3 },
};

// Uyda pishiriladigan taomlar: masalliqlar → tayyor taom (eat — to'q yurish daqiqalari)
export const RECIPES = {
  plov: { name: 'Osh', emoji: '🥘', needs: { rice: 1, carrot: 2, onion: 1, meat: 1, oil: 1 }, eat: 25, time: 6 },
  shorva: { name: "Sho'rva", emoji: '🍲', needs: { meat: 1, potato: 2, carrot: 1, onion: 1 }, eat: 18, time: 5 },
  omelette: { name: 'Quymoq tuxum', emoji: '🍳', needs: { egg: 3, oil: 1 }, eat: 8, time: 3 },
  salad: { name: 'Achchiq-chuchuk', emoji: '🥗', needs: { tomato: 2, cucumber: 1, onion: 1 }, eat: 6, time: 2 },
  pasta_dish: { name: 'Pishloqli makaron', emoji: '🍝', needs: { pasta: 1, cheese: 1, tomato: 1 }, eat: 12, time: 4 },
  chicken_fries: { name: 'Tovuq va kartoshka fri', emoji: '🍟', needs: { chicken: 1, potato: 2, oil: 1 }, eat: 15, time: 5 },
  pancakes: { name: 'Quymoq', emoji: '🥞', needs: { flour: 1, egg: 2, milk: 1 }, eat: 10, time: 4 },
};

// Kiyimlar: har biri o'yinchi modelini (avatar) o'zgartiradi
export const CLOTHES = {
  office_m: { name: 'Ofis kostyumi', emoji: '🤵', price: 1200, avatar: 1 },
  casual_m: { name: 'Kundalik kiyim', emoji: '👕', price: 450, avatar: 3 },
  street_m: { name: "Ko'cha uslubi", emoji: '🧥', price: 650, avatar: 5 },
  smart_m: { name: 'Klassik ko\'ylak', emoji: '👔', price: 800, avatar: 7 },
  sport_m: { name: 'Sport kiyim', emoji: '🏃', price: 550, avatar: 9 },
  office_f: { name: 'Ofis libosi', emoji: '👩‍💼', price: 1200, avatar: 0 },
  casual_f: { name: 'Yengil kiyim', emoji: '👚', price: 450, avatar: 2 },
  dress_f: { name: "Ko'ylak (libos)", emoji: '👗', price: 900, avatar: 4 },
  street_f: { name: 'Kurtka va jinsi', emoji: '🧥', price: 650, avatar: 6 },
  sport_f: { name: 'Sport kostyum', emoji: '🏃‍♀️', price: 550, avatar: 8 },
};

export const FED_MAX_MIN = 60; // to'q yurish ko'pi bilan shuncha daqiqa to'planadi
export const FED_BONUS = 0.15; // to'q bo'lsa — ish haqi +15%

/** Taom yoki mahsulot yeyilganda qancha daqiqa to'q yuriladi (yeyilmaydigan bo'lsa — 0) */
export function eatMinutes(id) {
  return RECIPES[id]?.eat || FOODS[id]?.eat || 0;
}
