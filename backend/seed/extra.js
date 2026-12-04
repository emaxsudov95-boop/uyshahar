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
