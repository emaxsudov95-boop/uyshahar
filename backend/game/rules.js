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

/** Bozorga qo'yilgan mulk shu narxdan oshmasa — 5 daqiqa ichida xaridor topiladi (shaharga sotish narxi +35%) */
export function quickLimit(p) {
  return Math.round((citySalePrice(p) * 1.35) / 1000) * 1000;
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
// ─────────────── Haydash simulyatori: yoqilg'i (AZS) ───────────────
export const FUEL_TANK = 60; // bak hajmi, litr
export const FUEL_PRICE = 3; // $ har litr (AI-95)
/** Quyiladigan benzin narxi (butun litrlarda, bakdan ortiq emas) */
export function fuelCost(liters) {
  const l = Math.max(0, Math.min(FUEL_TANK, Math.round(Number(liters) || 0)));
  return l * FUEL_PRICE;
}

// ─────────────── Jamoat transporti: bitta yo'l haqi ($) ───────────────
export const FARES = { bus: 2, metro: 3 };

// Sensey Go taksi: chaqiruv $8 + har 100 m uchun $3 (eng ko'pi bilan $130)
export function taxiFare(meters) {
  const m = Math.min(4000, Math.max(0, Number(meters) || 0));
  return Math.round(8 + m * 0.03);
}

// ─────────────── Hayot simulyatori: Sensey Oshxonadan ovqat ───────────────
// food — to'qlik (%), energy — choydan kuch (%), min — to'q yurish (ish haqi +15%) daqiqalari
export const MEALS = {
  choy: { food: 8, energy: 18, min: 3 },
  somsa: { food: 30, min: 8 },
  lagmon: { food: 50, min: 14 },
  manti: { food: 55, min: 15 },
  osh: { food: 65, min: 20 },
  shashlik: { food: 60, min: 16 },
};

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
  // Sensey Market javonlaridagi qo'shimcha mahsulotlar
  water: { name: 'Mineral suv', emoji: '💧', price: 1, eat: 1 },
  soda: { name: 'Gazli ichimlik', emoji: '🥤', price: 2, eat: 1 },
  yogurt: { name: 'Yogurt', emoji: '🥣', price: 3, eat: 2 },
  chips: { name: 'Chips', emoji: '🥔', price: 3, eat: 2 },
  cookies: { name: 'Pechenye', emoji: '🍪', price: 3, eat: 2 },
  tea: { name: "Ko'k choy", emoji: '🍵', price: 4, eat: 1 },
  canned: { name: 'Konserva', emoji: '🥫', price: 5, eat: 4 },
  // sut mahsulotlari
  kefir: { name: 'Kefir', emoji: '🥛', price: 4, eat: 2 },
  ayran: { name: 'Ayron', emoji: '🥛', price: 2, eat: 1 },
  butter: { name: "Sariyog'", emoji: '🧈', price: 7, cook: true },
  qaymoq: { name: 'Qaymoq', emoji: '🥣', price: 4, eat: 2 },
  tvorog: { name: 'Tvorog', emoji: '🧀', price: 5, eat: 2 },
  // ichimliklar
  cola: { name: 'Kola', emoji: '🥤', price: 2, eat: 1 },
  lemonade: { name: 'Limonad', emoji: '🍋', price: 2, eat: 1 },
  icetea: { name: 'Muzli choy', emoji: '🧋', price: 3, eat: 1 },
  energy: { name: 'Energetik', emoji: '⚡', price: 3, eat: 1 },
  coffee: { name: 'Qahva', emoji: '☕', price: 8, eat: 1 },
  // bakaleya
  sugar: { name: 'Shakar', emoji: '🍬', price: 3, cook: true },
  salt: { name: 'Tuz', emoji: '🧂', price: 1, cook: true },
  grechka: { name: 'Grechka', emoji: '🌾', price: 5, cook: true },
  oats: { name: 'Suli yormasi', emoji: '🥣', price: 4, cook: true },
  cereal: { name: 'Makkajo\'xori bodroqlari', emoji: '🥣', price: 6, eat: 3 },
  // shirinliklar
  candy: { name: 'Konfet', emoji: '🍬', price: 4, eat: 1 },
  wafer: { name: 'Vafli', emoji: '🧇', price: 3, eat: 2 },
  nuts: { name: "Yong'oq", emoji: '🥜', price: 6, eat: 2 },
  cake: { name: 'Tort', emoji: '🎂', price: 12, eat: 5 },
  gum: { name: 'Saqich', emoji: '🫧', price: 1, eat: 1 },
  // konserva va souslar
  ketchup: { name: 'Ketchup', emoji: '🍅', price: 3, cook: true },
  mayo: { name: 'Mayonez', emoji: '🥚', price: 3, cook: true },
  honey: { name: 'Asal', emoji: '🍯', price: 9, eat: 2 },
  jam: { name: 'Murabbo', emoji: '🍓', price: 5, eat: 2 },
  tomatopaste: { name: 'Tomat pastasi', emoji: '🥫', price: 3, cook: true },
  spices: { name: 'Ziravorlar', emoji: '🌶️', price: 2, cook: true },
  // muzlatkich
  sausage: { name: 'Kolbasa', emoji: '🌭', price: 10, eat: 3 },
  fish: { name: 'Baliq', emoji: '🐟', price: 15, cook: true },
  chuchvara: { name: 'Chuchvara', emoji: '🥟', price: 9, cook: true },
  frozenveg: { name: 'Muzlatilgan sabzavot', emoji: '🥦', price: 5, cook: true },
  // meva-sabzavot
  watermelon: { name: 'Tarvuz', emoji: '🍉', price: 6, eat: 4 },
  melon: { name: 'Qovun', emoji: '🍈', price: 5, eat: 4 },
  eggplant: { name: 'Baqlajon', emoji: '🍆', price: 3, cook: true },
  orange: { name: 'Apelsin', emoji: '🍊', price: 3, eat: 2 },
  pepper: { name: "Bulg'or qalampiri", emoji: '🫑', price: 3, cook: true },
  // maishiy kimyo (uy-ro'zg'or buyumlari)
  detergent: { name: 'Kir yuvish kukuni', emoji: '🧺', price: 8, home: true },
  dishsoap: { name: 'Idish yuvish vositasi', emoji: '🧴', price: 3, home: true },
  soap: { name: 'Sovun', emoji: '🧼', price: 2, home: true },
  shampoo: { name: 'Shampun', emoji: '🧴', price: 6, home: true },
  toothpaste: { name: 'Tish pastasi', emoji: '🪥', price: 3, home: true },
  tissue: { name: "Qog'oz sochiq", emoji: '🧻', price: 4, home: true },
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

// Qayiqlar (pirs yonidagi SENSEY BOATS): price — sotib olish (abadiy sizniki), rent — bir marta minish, top — km/soat
export const BOATS = {
  jet: { name: 'Gidrotsikl', emoji: '🛵', price: 9000, rent: 90, top: 78, seats: 1 },
  kater: { name: 'Sensey kater', emoji: '🚤', price: 18000, rent: 150, top: 64, seats: 4 },
  yacht: { name: 'Oq yaxta', emoji: '🛥️', price: 65000, rent: 450, top: 46, seats: 8 },
};

// ─────────────── Ishlar: maosh qoidalari ───────────────
// Sensey Oshxona menyusi: price — mijoz to'laydigan narx, cook — pishish vaqti (s), station — qaysi o'choqda,
// burn — tayyor bo'lgach shuncha soniyada olinmasa kuyib qoladi
export const OSH_MENU = {
  choy: { name: "Ko'k choy", emoji: '🍵', price: 40, cook: 4, station: 'samovar' },
  somsa: { name: 'Tandir somsa', emoji: '🥐', price: 70, cook: 9, station: 'tandir', burn: 14 },
  lagmon: { name: "Lag'mon", emoji: '🍜', price: 140, cook: 10, station: 'plita' },
  manti: { name: 'Manti', emoji: '🥟', price: 150, cook: 11, station: 'qasqon' },
  osh: { name: 'Toshkent oshi', emoji: '🥘', price: 180, cook: 13, station: 'qozon' },
  shashlik: { name: 'Shashlik', emoji: '🍢', price: 200, cook: 9, station: 'mangal', burn: 12 },
};

// Ko'ldagi baliqlar: w — tutilish ehtimoli (og'irligi), price — sotilish narxi
export const FISH = {
  karas: { name: 'Karas', emoji: '🐟', price: 50, w: 38 },
  zogora: { name: "Zog'ora baliq", emoji: '🐟', price: 100, w: 27 },
  laqqa: { name: 'Laqqa baliq', emoji: '🐡', price: 180, w: 15 },
  chortan: { name: "Cho'rtan", emoji: '🐠', price: 260, w: 10 },
  oltin: { name: 'Oltin baliq', emoji: '✨', price: 1000, w: 2 },
  etik: { name: 'Eski etik', emoji: '🥾', price: 0, w: 8 },
};

/** Ish turlari: nomi va ikki ish orasidagi eng qisqa vaqt (ms) — serverga takroriy so'rovlardan himoya */
export const JOBS = {
  taxi: { name: 'Taksi', gap: 12000 },
  courier: { name: 'Kuryer', gap: 12000 },
  delivery: { name: 'Ovqat yetkazish', gap: 12000 },
  clean: { name: "Ko'cha tozalash", gap: 15000 },
  melon: { name: 'Qovun terish', gap: 15000 },
  fish: { name: 'Baliq ovi', gap: 3000 },
  oshxona: { name: 'Sensey Oshxona', gap: 2500 },
  mission: { name: 'Missiya', gap: 20000 },
  football: { name: 'Futbol', gap: 60000 },
  beach: { name: 'Plyaj o\'yini', gap: 25000 },
};

/** GTA uslubidagi missiyalar (shahar va qishloqda): bajarilganda qat'iy mukofot */
export const MISSIONS = {
  chase: { name: 'Qochoq mashina', emoji: '🚨', reward: 2200 },
  vip: { name: 'VIP mehmon', emoji: '🕴', reward: 2000 },
  parcel: { name: 'Maxfiy posilka', emoji: '🎒', reward: 1600 },
  treasure: { name: "Ko'l xazinasi", emoji: '💰', reward: 1800 },
};

/** Futbol: g'alaba uchun mukofot (qiyinlikka qarab), durang - 40%, penaltilar seriyasi - 30%, Jahon chempioni - kubok jamg'armasi */
export const FOOTBALL = { easy: 250, mid: 450, hard: 700, legend: 1000, cup: 6000 };

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const r10 = (v) => Math.round(v / 10) * 10;

/**
 * Bajarilgan ish uchun maosh (to'qlik bonusisiz). p — ish natijasi:
 * taxi/courier/delivery: { distance }, delivery yana { left: 0..1 — vaqtdan qancha qoldi, late }
 * clean: { count, all }, melon: { count }, fish: { fish }, oshxona: { dish, patience: 0..1, burnt }
 */
export function jobReward(job, p = {}) {
  const dist = Math.min(700, Math.max(0, Number(p.distance) || 0));
  if (job === 'taxi') return Math.min(2500, 250 + dist * 4);
  if (job === 'courier') return Math.min(1800, 180 + dist * 3);
  if (job === 'delivery') {
    const base = Math.min(1600, 200 + dist * 3);
    // vaqtida yetkazsa — choychaqa (qancha tez bo'lsa, shuncha ko'p), kechiksa — 40% kam
    return r10(p.late ? base * 0.6 : base * (1 + 0.5 * clamp01(p.left)));
  }
  if (job === 'clean') return int(p.count, 10) * 70 + (p.all ? 200 : 0);
  if (job === 'melon') {
    const n = int(p.count, 12);
    return n * 60 + (n >= 10 ? 300 : 0);
  }
  // kalit faqat ro'yxatdagi o'z kalitlaridan bo'lsin ("constructor" kabi meros nomlar emas)
  if (job === 'fish') return Object.hasOwn(FISH, p.fish) ? FISH[p.fish].price : 0;
  if (job === 'mission') return Object.hasOwn(MISSIONS, p.id) ? MISSIONS[p.id].reward : 0;
  if (job === 'beach') {
    if (p.game === 'volley') return p.win ? 350 : 80;
    if (p.game === 'cans') return Math.min(500, int(p.score, 400) + (p.all ? 100 : 0));
    if (p.game === 'jet') return [600, 400, 250][p.medal] ?? 100;
    if (p.game === 'swim') return [350, 200, 120][int(p.place, 4) - 1] ?? 50;
    return 0;
  }
  if (job === 'football') {
    const k = Object.hasOwn(FOOTBALL, p.diff) && p.diff !== 'cup' ? FOOTBALL[p.diff] : FOOTBALL.easy;
    if (p.champ) return FOOTBALL.cup + k;
    return r10(k * (p.res === 'win' ? 1 : p.res === 'draw' ? 0.4 : 0) * (p.pens ? 0.3 : 1));
  }
  if (job === 'oshxona') {
    const d = Object.hasOwn(OSH_MENU, p.dish) ? OSH_MENU[p.dish] : null;
    if (!d) return 0;
    if (p.burnt) return r10(d.price * 0.5); // kuygan taom — yarim narx, choychaqasiz
    return r10(d.price * (1 + 0.6 * clamp01(p.patience)));
  }
  return 0;
}

export const FED_MAX_MIN = 60; // to'q yurish ko'pi bilan shuncha daqiqa to'planadi
export const FED_BONUS = 0.15; // to'q bo'lsa — ish haqi +15%

/** Taom yoki mahsulot yeyilganda qancha daqiqa to'q yuriladi (yeyilmaydigan bo'lsa — 0) */
export function eatMinutes(id) {
  return RECIPES[id]?.eat || FOODS[id]?.eat || 0;
}
