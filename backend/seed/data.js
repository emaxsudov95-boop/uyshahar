// UyShahar shaharchasidagi boshlang'ich uylar.
// plot — 3D shahardagi uchastka raqami (1–16). 15 va 16-uchastkalar bo'sh: admin yangi uy qo'shishi uchun.
const agentA = { name: 'Dilnoza Karimova', phone: '+998 90 123 45 67' };
const agentB = { name: 'Jasur Aliyev', phone: '+998 93 765 43 21' };
const agentC = { name: 'Malika Rahimova', phone: '+998 97 222 33 44' };

export const properties = [
  {
    title: '«Aurora» oq villasi',
    description:
      "Ikki qavatli zamonaviy villa: shiftdan polgacha panorama oynalar, ochiq oshxona-mehmonxona, ikki mashinalik garaj va isitiladigan basseyn. Ertalab quyosh nuri mehmonxonani to'liq yoritadi.",
    style: 'modern', dealType: 'sale', status: 'available', price: 485000, area: 320, landArea: 1450,
    bedrooms: 4, bathrooms: 3, floors: 2, garage: 2, pool: true, yearBuilt: 2025, plot: 1,
    district: 'Yashil vodiy', address: "Chinor ko'chasi, 1-uy", accent: '#d9c7a7',
    features: ['Basseyn', 'Aqlli uy tizimi', 'Pol isitish', 'Panorama oynalar', 'Quyosh panellari'], agent: agentA,
  },
  {
    title: "G'ishtli oilaviy uy",
    description:
      "Klassik qizil g'ishtdan qurilgan, shinam va issiq oilaviy uy. Katta hovli, mevali daraxtlar va bir mashinalik garaj. Maktab va bog'chaga piyoda 5 daqiqa.",
    style: 'classic', dealType: 'sale', status: 'available', price: 265000, area: 210, landArea: 1100,
    bedrooms: 3, bathrooms: 2, floors: 2, garage: 1, pool: false, yearBuilt: 2019, plot: 2,
    district: 'Yashil vodiy', address: "Chinor ko'chasi, 3-uy", accent: '#8c4a32',
    features: ['Kamin', "Mevali bog'", 'Yerto\'la', 'Gaz isitish'], agent: agentB,
  },
  {
    title: '«Graphite» zamonaviy uyi',
    description:
      "To'q grafit fasad va tabiiy yog'och uyg'unligi. Ikki qavat, keng terrasa, basseyn va ikki mashinalik garaj. Minimalizm muxlislari uchun.",
    style: 'dark', dealType: 'sale', status: 'reserved', price: 410000, area: 280, landArea: 1300,
    bedrooms: 4, bathrooms: 3, floors: 2, garage: 2, pool: true, yearBuilt: 2024, plot: 3,
    district: "Ko'l bo'yi", address: "Lola ko'chasi, 2-uy", accent: '#2b2d31',
    features: ['Basseyn', 'Terrasa', 'Kino xona', 'Ventilyatsiya tizimi'], agent: agentC,
  },
  {
    title: "O'rta yer dengizi villasi",
    description:
      "Krem rang shtukaturka, terrakota tom va arkali oynalar. Besh yotoqxona, katta oshxona, hovlida basseyn va zaytun daraxtlari. Katta oila uchun ideal.",
    style: 'mediterranean', dealType: 'sale', status: 'available', price: 520000, area: 350, landArea: 1600,
    bedrooms: 5, bathrooms: 4, floors: 2, garage: 2, pool: true, yearBuilt: 2023, plot: 4,
    district: "Ko'l bo'yi", address: "Lola ko'chasi, 4-uy", accent: '#e8d8bd',
    features: ['Basseyn', 'Vino yerto\'lasi', 'Mehmon uyi', 'Avtomatik sug\'orish'], agent: agentA,
  },
  {
    title: 'Minimalist kottej',
    description:
      "Yosh oila uchun ixcham va yorug' bir qavatli kottej. Ochiq reja, katta oynalar va kichik shinam hovli.",
    style: 'modern', dealType: 'sale', status: 'available', price: 195000, area: 140, landArea: 800,
    bedrooms: 2, bathrooms: 1, floors: 1, garage: 1, pool: false, yearBuilt: 2025, plot: 5,
    district: 'Markaz', address: "Bog' ko'chasi, 7-uy", accent: '#cfc6b8',
    features: ['Ochiq reja', 'Pol isitish', 'Yangi ta\'mir'], agent: agentB,
  },
  {
    title: '«Chinor» klassik kotteji',
    description:
      "Bir qavatli klassik kottej: g'ishtli fasad, oq romlar, kamin va keng mehmonxona. Hovlida yozgi ayvon.",
    style: 'classic', dealType: 'sale', status: 'available', price: 230000, area: 180, landArea: 950,
    bedrooms: 3, bathrooms: 2, floors: 1, garage: 1, pool: false, yearBuilt: 2018, plot: 6,
    district: 'Markaz', address: "Bog' ko'chasi, 9-uy", accent: '#9a5a3c',
    features: ['Kamin', 'Ayvon', 'Mevali bog\''], agent: agentC,
  },
  {
    title: 'Loft uslubidagi uy',
    description:
      "Ijaraga: baland shiftli, loft uslubidagi ikki qavatli uy. To'liq mebellangan, texnikalar bilan. Minimal muddat — 6 oy.",
    style: 'dark', dealType: 'rent', status: 'available', price: 2400, area: 190, landArea: 900,
    bedrooms: 3, bathrooms: 2, floors: 2, garage: 1, pool: false, yearBuilt: 2022, plot: 7,
    district: 'Markaz', address: "Navro'z ko'chasi, 5-uy", accent: '#34363a',
    features: ['Mebellangan', 'Baland shift', 'Ish xonasi'], agent: agentA,
  },
  {
    title: 'Terrakota uyi',
    description:
      "Bir qavatli keng uy, terrakota tom va ichki hovli. Basseyn bo'yida dam olish zonasi va ikki mashinalik garaj.",
    style: 'mediterranean', dealType: 'sale', status: 'available', price: 310000, area: 240, landArea: 1250,
    bedrooms: 4, bathrooms: 2, floors: 1, garage: 2, pool: true, yearBuilt: 2021, plot: 8,
    district: 'Markaz', address: "Navro'z ko'chasi, 7-uy", accent: '#efe2c8',
    features: ['Basseyn', 'Ichki hovli', 'Barbekyu zonasi'], agent: agentB,
  },
  {
    title: '«Panorama» villasi',
    description:
      "Shaharchadagi eng hashamatli villa: 420 m², besh yotoqxona, ikki qavatli shisha fasad, basseyn va ikki mashinalik garaj. Ko'l manzarasi.",
    style: 'modern', dealType: 'sale', status: 'available', price: 640000, area: 420, landArea: 1800,
    bedrooms: 5, bathrooms: 4, floors: 2, garage: 2, pool: true, yearBuilt: 2026, plot: 9,
    district: "Ko'l bo'yi", address: "Sohil ko'chasi, 1-uy", accent: '#e6dccb',
    features: ['Basseyn', 'Sport zal', 'Aqlli uy', 'Liftga tayyor', 'Ko\'l manzarasi'], agent: agentC,
  },
  {
    title: 'Viktoriya uslubidagi uy',
    description:
      "Nafis klassik uslubdagi ikki qavatli uy. Baland shiftlar, yog'och zinapoya va katta kutubxona xonasi.",
    style: 'classic', dealType: 'sale', status: 'sold', price: 345000, area: 260, landArea: 1200,
    bedrooms: 4, bathrooms: 3, floors: 2, garage: 1, pool: false, yearBuilt: 2017, plot: 10,
    district: "Ko'l bo'yi", address: "Sohil ko'chasi, 3-uy", accent: '#7d4330',
    features: ['Kutubxona', 'Kamin', 'Yerto\'la'], agent: agentA,
  },
  {
    title: '«Forest» eko-uyi',
    description:
      "Energiya tejamkor eko-uy: yog'och qoplama, quyosh panellari va yomg'ir suvini yig'ish tizimi. Tinch va yashil.",
    style: 'dark', dealType: 'sale', status: 'available', price: 289000, area: 200, landArea: 1000,
    bedrooms: 3, bathrooms: 2, floors: 1, garage: 1, pool: false, yearBuilt: 2024, plot: 11,
    district: 'Yashil vodiy', address: "Archa ko'chasi, 2-uy", accent: '#3a3a36',
    features: ['Quyosh panellari', 'Eko materiallar', 'Issiqlik nasosi'], agent: agentB,
  },
  {
    title: 'Shahar villasi (ijara)',
    description:
      "Ijaraga: basseynli, to'liq jihozlangan zamonaviy villa. Oilaviy dam olish yoki uzoq muddatli yashash uchun.",
    style: 'modern', dealType: 'rent', status: 'available', price: 3800, area: 300, landArea: 1400,
    bedrooms: 4, bathrooms: 3, floors: 2, garage: 2, pool: true, yearBuilt: 2025, plot: 12,
    district: 'Yashil vodiy', address: "Archa ko'chasi, 4-uy", accent: '#d8cfc0',
    features: ['Basseyn', 'Mebellangan', 'Qo\'riqlash', 'Uy xizmatchisi xonasi'], agent: agentC,
  },
  {
    title: "Bog'li hovli uy",
    description:
      "Bir qavatli shinam uy, katta bog' va issiqxona. Tinch ko'chada, bolalar maydonchasi yonida.",
    style: 'mediterranean', dealType: 'sale', status: 'available', price: 275000, area: 220, landArea: 1150,
    bedrooms: 3, bathrooms: 2, floors: 1, garage: 1, pool: false, yearBuilt: 2020, plot: 13,
    district: 'Markaz', address: "Gulzor ko'chasi, 1-uy", accent: '#eadcc3',
    features: ['Issiqxona', "Katta bog'", 'Ayvon'], agent: agentA,
  },
  {
    title: '«Bahor» oilaviy uyi',
    description:
      "Ikki qavatli g'ishtli uy: uchta yotoqxona, alohida ish xonasi va garaj. Yangi ta'mirlangan.",
    style: 'classic', dealType: 'sale', status: 'available', price: 215000, area: 170, landArea: 900,
    bedrooms: 3, bathrooms: 2, floors: 2, garage: 1, pool: false, yearBuilt: 2016, plot: 14,
    district: 'Markaz', address: "Gulzor ko'chasi, 3-uy", accent: '#93503a',
    features: ['Ish xonasi', "Yangi ta'mir", 'Gaz isitish'], agent: agentB,
  },
  // — Sensey Tower kvartiralari —
  {
    title: 'Sensey Tower — Penthaus',
    description:
      "24-qavatdagi penthaus: 380 m², ko'l va shahar panoramasi, to'rtta yotoqxona, xususiy terrasa va yer osti avtoturargohida ikki joy.",
    kind: 'apartment', style: 'tower', dealType: 'sale', status: 'available', price: 1250000, area: 380,
    bedrooms: 4, bathrooms: 4, floors: 1, garage: 2, pool: false, yearBuilt: 2026, towerFloor: 24,
    district: "Sohil bo'yi", address: 'Sensey Tower, 24-qavat', accent: '#bfa580',
    features: ['Panorama', 'Konsyerj', 'Fitnes markaz', 'Avtoturargoh'], agent: agentC,
  },
  {
    title: 'Sensey Tower — Sky Loft',
    description: "Ijaraga: 18-qavatdagi uch xonali loft, to'liq mebel va ko'l manzarasi.",
    kind: 'apartment', style: 'tower', dealType: 'rent', status: 'available', price: 2900, area: 140,
    bedrooms: 3, bathrooms: 2, floors: 1, garage: 1, pool: false, yearBuilt: 2026, towerFloor: 18,
    district: "Sohil bo'yi", address: 'Sensey Tower, 18-qavat', accent: '#bfa580',
    features: ['Mebellangan', 'Konsyerj', 'Avtoturargoh'], agent: agentA,
  },
  {
    title: 'Sensey Tower — 2 xonali kvartira',
    description: "12-qavatdagi yorug' ikki xonali kvartira: ochiq oshxona, katta balkon va shahar manzarasi.",
    kind: 'apartment', style: 'tower', dealType: 'sale', status: 'available', price: 185000, area: 95,
    bedrooms: 2, bathrooms: 1, floors: 1, garage: 1, pool: false, yearBuilt: 2026, towerFloor: 12,
    district: "Sohil bo'yi", address: 'Sensey Tower, 12-qavat', accent: '#bfa580',
    features: ['Balkon', 'Konsyerj', 'Avtoturargoh'], agent: agentB,
  },
];
