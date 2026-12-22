// 2-versiya boshlang'ich ma'lumotlari: kengaytirilgan shahardagi yangi uylar va
// Sensey Tower'ning har bir qavatidagi kvartiralar. Natija har doim bir xil (tasodifiy emas).

// Bo'sh qoldiriladigan uchastkalar — foydalanuvchilar o'zlari uy qurishi uchun
export const FREE_PLOTS = [16, 26, 31, 38];

const STYLES = ['modern', 'classic', 'dark', 'mediterranean'];
const NAMES = {
  modern: ['«Nur» zamonaviy villasi', 'Oq kub uy', 'Shisha fasadli villa', '«Oydin» kotteji', 'Panorama uy', 'Minimalist villa'],
  classic: ["«Chinor» g'ishtli uyi", 'Klassik oilaviy uy', "«Bog'bon» kotteji", "Qizil g'ishtli hovli", '«Navro\'z» uyi'],
  dark: ['«Grafit-2» uyi', 'Loft-kottej', '«Tun» zamonaviy uyi', "Qora yog'och uy", '«Onyx» villasi'],
  mediterranean: ['Terrakota villa', "«Zaytun» bog'li uyi", 'Krem rang villa', "«Sohil» uyi", '«Anor» kotteji'],
};
const DISTRICTS = ["Shimoliy bog'lar", 'Yashil vodiy', "Ko'l bo'yi", 'Markaz', 'Archazor'];
const STREETS = ['Bodom', 'Lola', 'Gulzor', 'Archa', 'Yulduz', 'Kamalak', 'Bahor', 'Nilufar'];
const FEATURES = ['Pol isitish', 'Aqlli uy', 'Kamin', "Mevali bog'", 'Quyosh panellari', 'Terrasa', 'Kino xona', 'Sport zal', 'Yerto\'la'];
const AGENTS = [
  { name: 'Dilnoza Karimova', phone: '+998 90 123 45 67' },
  { name: 'Jasur Aliyev', phone: '+998 93 765 43 21' },
  { name: 'Malika Rahimova', phone: '+998 97 222 33 44' },
];

function rnd(seed) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function extraHouses() {
  const out = [];
  const plots = [15, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 32, 33, 34, 35, 36, 37];
  plots.forEach((plot, i) => {
    const r = rnd(plot);
    const style = STYLES[i % 4];
    const floors = r() < 0.6 ? 2 : 1;
    const area = Math.round((floors === 2 ? 190 + r() * 210 : 130 + r() * 120) / 10) * 10;
    const bedrooms = Math.min(6, Math.max(2, Math.round(area / 75)));
    const rent = r() < 0.22;
    const pool = area > 260 || r() < 0.25;
    const garage = area > 300 ? 2 : r() < 0.85 ? 1 : 0;
    const price = rent ? Math.round((area * (10 + r() * 6)) / 100) * 100 : Math.round((area * (1050 + r() * 650)) / 1000) * 1000;
    const feats = [...FEATURES].sort(() => r() - 0.5).slice(0, 3);
    if (pool) feats.unshift('Basseyn');
    out.push({
      title: NAMES[style][Math.floor(r() * NAMES[style].length)],
      description: `${floors} qavatli, ${bedrooms} yotoqxonali ${area} m² uy. ${pool ? 'Hovlida basseyn, ' : ''}${garage ? `${garage} mashinalik garaj, ` : ''}keng hovli va shinam ko'cha.`,
      style,
      dealType: rent ? 'rent' : 'sale',
      status: r() < 0.12 ? 'reserved' : 'available',
      price,
      area,
      landArea: Math.round((900 + r() * 900) / 50) * 50,
      bedrooms,
      bathrooms: Math.max(1, Math.min(4, Math.round(bedrooms * 0.7))),
      floors,
      garage,
      pool,
      yearBuilt: 2015 + Math.floor(r() * 12),
      plot,
      district: DISTRICTS[Math.floor(r() * DISTRICTS.length)],
      address: `${STREETS[Math.floor(r() * STREETS.length)]} ko'chasi, ${plot}-uy`,
      features: feats,
      agent: AGENTS[i % 3],
    });
  });
  return out;
}

// ─── 6-versiya: yangi mahallalar (39–70 uchastkalar) — Chinorli (g'arb) va Yangiobod (sharq) ───
// Bo'sh qoldiriladiganlari — o'yinchilar o'zlari uy qurishi uchun
export const FREE_MAHALLA = [44, 50, 53, 60, 66, 69];
const MAHALLA_NAMES = {
  Chinorli: ['«Chinor soyasi» uyi', "Chinorli hovli", 'Oilaviy kottej', "«Bog'ishamol» villasi", 'Ayvonli uy', '«Sharq» hovlisi', 'Ikki qavatli kottej'],
  Yangiobod: ['«Yangi hayot» villasi', 'Zamonaviy kottej', '«Quyosh» uyi', 'Shisha ayvonli villa', '«Navbahor» uyi', 'Panorama kottej', 'Yorug\' villa'],
};

export function mahallaHouses(info) {
  const out = [];
  for (let plot = 39; plot <= 70; plot++) {
    if (FREE_MAHALLA.includes(plot)) continue;
    const r = rnd(plot * 7 + 11);
    const where = info(plot);
    const west = plot <= 54;
    // Chinorli — an'anaviy (klassik, O'rta yer dengizi), Yangiobod — zamonaviy uslublar ko'proq
    const style = west ? (r() < 0.45 ? 'classic' : r() < 0.6 ? 'mediterranean' : 'modern') : r() < 0.5 ? 'modern' : r() < 0.6 ? 'dark' : 'mediterranean';
    const floors = r() < 0.55 ? 2 : 1;
    const area = Math.round((floors === 2 ? 180 + r() * 200 : 120 + r() * 110) / 10) * 10;
    const bedrooms = Math.min(6, Math.max(2, Math.round(area / 75)));
    const rent = r() < 0.18;
    const pool = area > 270 || r() < 0.22;
    const garage = area > 300 ? 2 : r() < 0.85 ? 1 : 0;
    const price = rent ? Math.round((area * (9 + r() * 6)) / 100) * 100 : Math.round((area * (980 + r() * 620)) / 1000) * 1000;
    const feats = [...FEATURES].sort(() => r() - 0.5).slice(0, 3);
    if (pool) feats.unshift('Basseyn');
    const names = MAHALLA_NAMES[where.mahalla] || MAHALLA_NAMES.Chinorli;
    out.push({
      title: names[Math.floor(r() * names.length)],
      description: `${where.mahalla} mahallasida ${floors} qavatli, ${bedrooms} yotoqxonali ${area} m² uy. ${pool ? 'Hovlida basseyn, ' : ''}${garage ? `${garage} mashinalik garaj, ` : ''}keng 4 qatorli ko'cha va tinch qo'shnilar.`,
      style,
      dealType: rent ? 'rent' : 'sale',
      status: 'available',
      price,
      area,
      landArea: Math.round((900 + r() * 900) / 50) * 50,
      bedrooms,
      bathrooms: Math.max(1, Math.min(4, Math.round(bedrooms * 0.7))),
      floors,
      garage,
      pool,
      yearBuilt: 2016 + Math.floor(r() * 11),
      plot,
      district: where.mahalla,
      address: `${where.street}, ${plot}-uy`,
      features: feats,
      agent: AGENTS[plot % 3],
    });
  }
  return out;
}

// ─── 3-versiya: qishloq (ko'prikning narigi tomoni) va biznes markazi ───
// bo'sh qoldiriladigan uchastkalar (o'yinchilar o'zi quradi); 125–140 — 7-versiyada, 141–148 — 8-, 149–156 — 9-versiyada qo'shilgan qishloq qismi
export const FREE_VILLAGE = [104, 111, 117, 123, 128, 133, 139, 142, 145, 148, 151, 154];
const VILLAGE_NAMES = ["Bog'li qishloq uyi", "«Chinorli» hovli", "Yog'och ayvonli uy", 'Ota-bobolar hovlisi', 'Uzumzorli uy', "Tog' etagidagi uy", "«Bo'stonliq» kotteji", 'Shinam qishloq uyi'];

export function extraVillage(from = 101, to = 124) {
  const out = [];
  for (let plot = from; plot <= to; plot++) {
    if (FREE_VILLAGE.includes(plot)) continue;
    const r = rnd(plot * 3);
    const style = r() < 0.55 ? 'classic' : 'mediterranean';
    const area = Math.round((80 + r() * 90) / 5) * 5;
    out.push({
      title: VILLAGE_NAMES[Math.floor(r() * VILLAGE_NAMES.length)],
      description: `Ko'prikning narigi tomonidagi tinch qishloqda ${area} m² uy: katta hovli, mevali bog' va toza havo. Boshlang'ich pulga ham olsa bo'ladi.`,
      style,
      dealType: 'sale',
      status: 'available',
      price: Math.round((area * (260 + r() * 160)) / 500) * 500,
      area,
      landArea: Math.round((1200 + r() * 1500) / 50) * 50,
      bedrooms: Math.max(1, Math.min(4, Math.round(area / 45))),
      bathrooms: 1,
      floors: r() < 0.2 ? 2 : 1,
      garage: r() < 0.5 ? 1 : 0,
      pool: false,
      yearBuilt: 1995 + Math.floor(r() * 28),
      plot,
      district: 'Qishloq',
      address: `Qishloq, ${plot - 100}-uy`,
      features: ["Mevali bog'", 'Katta hovli', ...(r() < 0.5 ? ['Issiqxona'] : ['Tandir'])],
      agent: AGENTS[plot % 3],
    });
  }
  return out;
}

export const BUILDINGS = [
  { slot: 1, title: 'Sensey Business Center', levels: 40, price: 14500000 },
  { slot: 2, title: 'Nur Plaza', levels: 26, price: 8200000 },
  { slot: 3, title: 'Oltin Tower', levels: 34, price: 11000000 },
  { slot: 4, title: "Ipak Yo'li Tower", levels: 22, price: 6400000 },
  { slot: 5, title: 'Navo Ofis Markazi', levels: 18, price: 4900000 },
  { slot: 6, title: 'Zenit Tower', levels: 30, price: 9600000 },
  // shahar markazidagi eng baland minora (bog' o'rnida)
  { slot: 7, title: 'Markaz Tower', levels: 56, price: 24000000, center: true },
  // shimoliy maydonda, poyga trassasi oldida — shaharning eng baland binosi
  { slot: 8, title: 'Elyor Tower', levels: 64, price: 30000000, center: true, district: 'Shimoliy maydon', view: 'poyga trassasi va butun shahar' },
];

/** 4-versiya: har bir osmono'par binoning har bir qavati — alohida kvartira (Sensey Tower kabi).
 *  1-qavat — lobbi, eng tepa 2 qavat — penthaus. Hammasi sotuvda: olish uchun ishlash yoki do'stlar bilan pul yig'ish kerak. */
export function extraTowerUnits(slots = BUILDINGS.map((b) => b.slot)) {
  const out = [];
  for (const b of BUILDINGS.filter((x) => slots.includes(x.slot))) {
    for (let floor = 2; floor <= b.levels; floor++) {
      const r = rnd(b.slot * 500 + floor);
      const pent = floor > b.levels - 2;
      const rooms = pent ? 5 : 1 + ((floor + b.slot) % 4);
      const area = pent ? Math.round(300 + r() * 60) : Math.round(60 + rooms * 32 + r() * 30);
      const rate = (b.center ? 1800 : 1600) + floor * (b.center ? 40 : 38);
      const price = Math.round((area * rate * (pent ? 1.5 : 1)) / 1000) * 1000;
      out.push({
        title: `${b.title} — ${floor}-qavat${pent ? ', penthaus' : `, ${rooms + 1} xonali`}`,
        description: pent
          ? `${b.title}ning ${floor}-qavatidagi penthaus: ${area} m², 360° shahar manzarasi, shaxsiy lift va terrasa.`
          : `${b.title}, ${floor}-qavat: ${rooms + 1} xonali ${area} m² kvartira, panorama oynalar, ${b.view || (b.center ? 'shahar markazi va bog' : 'biznes markaz')} manzarasi.`,
        kind: 'apartment',
        style: 'tower',
        dealType: 'sale',
        status: 'available',
        price,
        area,
        bedrooms: Math.min(6, rooms),
        bathrooms: rooms > 2 ? 2 : 1,
        floors: 1,
        garage: rooms > 2 ? 2 : 1,
        pool: false,
        yearBuilt: 2026,
        towerFloor: floor,
        slot: b.slot,
        levels: b.levels,
        district: b.district || (b.center ? 'Shahar markazi' : 'Biznes markaz'),
        address: `${b.title}, ${floor}-qavat`,
        features: ['Panorama', 'Konsyerj', 'Avtoturargoh', ...(pent ? ['Penthaus', 'Terrasa'] : []), ...(floor > 20 ? ['Baland qavat'] : [])],
        accent: '#bfa580',
        agent: AGENTS[(floor + b.slot) % 3],
      });
    }
  }
  return out;
}

// (3-versiyadagi "butun bino" mulklari; 4-versiyadan beri qavatma-qavat kvartiralar ishlatiladi)
export function extraBuildings() {
  return BUILDINGS.filter((b) => !b.center).map((b) => ({
    title: b.title,
    description: `Biznes markazidagi ${b.levels} qavatli butun bino: ofislar, savdo maydonlari va tepada penthaus. Do'stlar bilan pul yig'ib sotib oling!`,
    kind: 'building',
    style: 'tower',
    dealType: 'sale',
    status: 'available',
    price: b.price,
    area: b.levels * 620,
    bedrooms: 4,
    bathrooms: 4,
    floors: 1,
    garage: 2,
    pool: false,
    yearBuilt: 2026,
    slot: b.slot,
    levels: b.levels,
    district: 'Biznes markaz',
    address: `Biznes markaz, ${b.slot}-bino`,
    features: ['Butun bino', 'Ofislar', 'Penthaus', 'Avtoturargoh'],
    accent: '#bfa580',
    agent: AGENTS[b.slot % 3],
  }));
}

export function extraApartments(existingFloors = []) {
  const out = [];
  for (let floor = 2; floor <= 28; floor++) {
    if (existingFloors.includes(floor)) continue;
    const r = rnd(1000 + floor);
    const rooms = 1 + (floor % 4);
    const area = Math.round(55 + rooms * 30 + r() * 25);
    const rent = r() < 0.3;
    const price = rent ? Math.round((area * (16 + floor * 0.4)) / 100) * 100 : Math.round((area * (1500 + floor * 45)) / 1000) * 1000;
    out.push({
      title: `Sensey Tower — ${floor}-qavat, ${rooms + 1} xonali`,
      description: `${floor}-qavatdagi ${rooms + 1} xonali kvartira: ${area} m², ko'l va shahar manzarasi, panorama oynalar. Binoda konsyerj, fitnes markaz va yer osti avtoturargohi.`,
      kind: 'apartment',
      style: 'tower',
      dealType: rent ? 'rent' : 'sale',
      status: r() < 0.15 ? 'reserved' : 'available',
      price,
      area,
      bedrooms: Math.min(6, rooms),
      bathrooms: rooms > 2 ? 2 : 1,
      floors: 1,
      garage: rooms > 2 ? 2 : 1,
      pool: false,
      yearBuilt: 2026,
      towerFloor: floor,
      district: "Sohil bo'yi",
      address: `Sensey Tower, ${floor}-qavat`,
      features: ['Panorama', 'Konsyerj', 'Avtoturargoh', ...(floor > 20 ? ["Ko'l manzarasi"] : [])],
      accent: '#bfa580',
      agent: AGENTS[floor % 3],
    });
  }
  return out;
}
