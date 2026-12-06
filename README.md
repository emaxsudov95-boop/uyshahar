# UyShahar — 3D shaharchada uy tanlang

Realistik 3D shaharcha ichida uylarni sotish va ijaraga berish platformasi. Har bir uyning ichiga kirib,
xonama-xona ko'rish mumkin (kesilgan "dollhouse" reja → xona ichiga uchib kirish), ko'chalarda odamlar yuradi,
mashinalar qatnaydi, garaj eshiklari ochiladi.

## Texnologiyalar

| Qism | Texnologiyalar |
| --- | --- |
| Frontend | Vite, JavaScript, Tailwind CSS v4, axios, **three.js** (3D uchun) |
| Backend | Node.js, Express, bcryptjs, jsonwebtoken, cors, dotenv, MongoDB (Atlas), Mongoose |

## Ishga tushirish

```bash
# 1. Paketlarni o'rnatish
npm run install:all

# 2. Backend (1-terminal) — http://localhost:5000
npm run backend

# 3. Frontend (2-terminal) — http://localhost:5173
npm run frontend
```

Backend birinchi marta bazaga ulanganda 17 ta uy/kvartira va admin hisobini avtomatik yozadi.
Bazani boshlang'ich holatga qaytarish: `npm run seed:reset` (faqat uylar va arizalar o'chadi).

### `.env` (backend/.env)

`backend/.env.example` dan nusxa oling. Maydonlar:

- `MONGO_URI` — MongoDB Atlas ulanish satri (baza nomi: `uyshahar`)
- `JWT_SECRET` — tokenlar uchun uzun tasodifiy kalit
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` — avtomatik yaratiladigan admin hisobi
- `CLIENT_URL` — frontend manzili (CORS uchun)

### MongoDB Atlas: IP ruxsati

Agar konsolda `Could not connect to any servers in your MongoDB Atlas cluster` chiqsa —
Atlas → **Network Access** → **Add IP Address** bosib, joriy IP manzilingizni (yoki xakaton uchun `0.0.0.0/0`)
qo'shing. Server bazaga ulanmaguncha har 15 soniyada qayta urinadi, frontend esa demo ma'lumotlar bilan ishlayveradi.

## Imkoniyatlar

### O'yin iqtisodi

- **Boshlang'ich pul**: har bir yangi o'yinchiga **$100,000** beriladi (yuqoridagi 💰 hamyon).
- **Ishlash**: 🚕 taksi (yo'lovchini olib, manzilga eltish) va 📦 kuryer (posilkani uyga yetkazish) — yuqoridagi
  ko'rsatkich va xaritadagi nur yo'l ko'rsatadi; mukofot masofaga qarab. 🏁 **Poyga zonasi** — markaziy bog' atrofida
  12 nazorat halqali trassa: tezroq bo'lsa ko'proq pul, yangi rekord uchun +$3,000. Reyting jadvallari: eng boylar va
  eng tez poygachilar.
- **Uy sotib olish**: o'z pulingizga yoki do'stlar hamyonidan. Bir nechta egasi bo'lsa — ulushlar qo'shgan pulga qarab.
- **O'z uyini qurish**: bo'sh uchastkada qurilish pullik (uslub, maydon, qavat, garaj, basseynga qarab); qishloqda 40% arzon.
- **Sotish**: shaharga (10 daqiqadan keyin, o'zi qurgan uy +40%, sotib olingani +12%) yoki bozorga o'z narxingizda
  e'lon qilish — boshqa o'yinchi sotib olsa, pul egalariga ulushiga qarab tushadi. Qurgan uyni buzish ham mumkin.
- **Osmono'par binolar (qavatma-qavat)**: shahar markazidagi 56 qavatli **Markaz Tower**, shimoliy maydondagi 64 qavatli
  **Elyor Tower** (eng baland bino; Sensey Tower — Markaz Tower — Elyor Tower bir chiziqda turadi) va biznes markazdagi 6 ta minora
  (Sensey Business Center, Oltin Tower, Zenit Tower, Nur Plaza…). Sensey Tower kabi har bir qavat — alohida kvartira
  (jami 282 ta, eng tepa 2 qavat — penthaus, $1.9M gacha). Belgini bosing yoki ko'chada eshik oldida **E** — qavatlar
  ro'yxati ochiladi, qavat tanlansa binoda yoritiladi va ichiga kirish mumkin.
- **Menyu**: yuqori paneldagi «Menyu» ochiladigan ro'yxati — sahifalar, ko'chaga chiqish, do'stlar, ish, kun vaqti va
  grafika sifati; alohida faqat hamyon, Kirish, Uy qurish va E'lon qoladi.

### Do'stlar bilan

- **Xona (ID bilan)**: 👥 Do'stlar → «Xona yaratish» — 6 belgili kod chiqadi, do'stlar shu kod bilan qo'shiladi (8 kishigacha).
- **Umumiy hamyon**: har kim xona hamyoniga pul qo'shadi, shu puldan uy sotib olinadi yoki quriladi. Xonadan chiqsa,
  ishlatilmagan ulushi qaytariladi.
- **Birga uy qurish**: bitta odam quruvchini ochadi — boshqalarda ham o'sha sozlamalar jonli o'zgaradi.
- **Shaharda uchrashish**: ko'chaga chiqqan do'stlar bir-birini ko'radi (ism yozilgan odam yoki mashina), xona chati bor.

### Shahar va viloyat

- **Ko'prik**: daryo ustidagi vantli ko'prik ilonsimon — suv ustida chapga-o'ngga to'lqinlanib buriladi, o'rtasi
  ko'tarilgan va yengil to'lqinli (4,5 m dan 11,6 m gacha). Mashinada yoki piyoda boshqa viloyatga o'tiladi.
- **Qishloq (Bog'li viloyat)**: daryo ortidagi 20 ta qishloq uyi va arzon uchastkalar.

### Boshqa

- **Ko'chada yurish** (🚶 Ko'chaga chiqish): shaharda piyoda yurish, Space — sakrash, uy eshigi oldida **E** — uyga kirish.
- **Mashina**: turgan mashina yonida **E** — o'tirish, **C** — mashina chaqirish (Ferrari); W/S — gaz/tormoz, A/D — rul,
  Shift — nitro, Space — sakrash. Har bir mashinaning o'z maksimal tezligi va tezlanishi bor: Ferrari — 300, kupe — 260,
  sedan — 210, SUV — 200, taksi — 190, hetchbek — 180, pikap — 175, furgon — 150, avtobus — 120 km/soat. Yo'ldagi
  mashinalar ham har xil tezlikda yuradi.
- **Mashina ovozlari** (fayl yuklanmaydi — WebAudio bilan sintez): har bir mashinaning o'z dvigatel ovozi — Ferrari
  V12 (baland, o'tkir), kupe va pikap V8 (gumburlagan), sedan/taksi/hetchbek 4 silindr, SUV V6, furgon va avtobus dizel
  (past, og'ir). O't oldirish ovozi, gaz bosilganda o'kirish, uzatmalar almashganda aylanish pasayishi, maksimal tezlikda
  cheklagich titrashi. Keskin burilish va qattiq tormozda shina g'ichirlashi, katta tezlikda shamol, Shift — nitro
  shivirlashi, urilish va sakrab tushish zarbasi. **H** — signal (avtobusniki past). Yo'ldagi eng yaqin mashinalar
  ham eshitiladi (chap/o'ng quloqqa qarab), yo'llarini to'sib tursangiz — signal chalishadi. Paneldagi 🔊 — ovozni
  yoqish/o'chirish (eslab qoladi).
- **O'yin xaritasi**: ko'chada chap yuqori burchakda dumaloq mini-xarita (yo'nalishingiz bo'yicha aylanadi, tezlik
  oshsa uzoqroq ko'rsatadi). Unda yo'llar, ko'prik, ko'l, uylar, minoralar, poyga trassasi, qishloq, yo'ldagi mashinalar
  (taksilar sariq), do'stlar (ismi bilan) va o'z mashinangiz. **M** yoki xaritani bosish — katta xarita (g'ildirak bilan
  kattalashtiriladi). Taksi va kuryer ishida — Yandex navigatoridagidek yo'llar bo'ylab ko'k marshrut chizig'i,
  **A** (olish) va **B** (manzil) nuqtalari, qolgan masofa va taxminiy vaqt.
- **Har xil dizayn**: har bir uyning fasad, tom, rom, eshik ranglari, tom turi, balkoni, xonalar proporsiyasi va
  ichki bezagi o'ziga xos.
- **Uy ichida odamdek yurish**: W A S D (Shift — yugurish), sichqonchani surib qarash, devorlar to'sadi,
  eshiklardan o'tiladi, zinadan ikkinchi qavatga chiqiladi. 🎮 **O'yin rejimi** — sichqoncha qulflanadi (FPS kabi).
- **Uy qurish** (har bir foydalanuvchi): bo'sh uchastkani tanlab, uslub, qavat, maydon, yotoqxona, garaj, basseynni
  sozlang — uy shaharda darhol quriladi va saqlanadi ("Shaxsiy uy").
- **Mebel joylash (Dizayn rejimi)**: katalogdan buyum tanlab polga qo'ying, sudrab ko'chiring, R — burish,
  Delete — o'chirish; dizayn har bir foydalanuvchi uchun bazada saqlanadi.
- **Sensey Tower**: 28 qavatning har biri — alohida kvartira, minora panelida qavat bo'yicha tanlash.
- **3D shaharcha**: 38 uchastka, 4 xil uslubdagi uylar (zamonaviy, klassik g'ishtli, grafit, O'rta yer dengizi),
  markaziy bog' va fontan, sohil bo'yi, 28 qavatli Sensey Tower, ko'l va uzoqdagi shahar siluetlari.
- **Jonli shahar**: trotuarlarda yuruvchi odamlar, yo'llarda harakatlanuvchi mashinalar, hovli va garajlardagi mashinalar.
  Mashinalar har xil: sport, sedan, kupe, hetchbek, SUV, sariq taksi (tomida chiroq), furgon, pikap va shahar avtobusi — har biri
  o'z rangida; hovlidagi istalgan mashinaga o'tirib haydash mumkin. Kuzovlar silliq, yumaloq qirrali (metall bo'yoq + lak),
  g'ildirak arkalari, xrom disklar, faralar, radiator panjarasi, raqam belgisi, ko'zgu va eshik tutqichlari bilan.
- **Kun vaqti**: kunduz / oqshom / tun (tunda derazalar, ko'cha chiroqlari va faralar yonadi).
- **Interyer turi**: reja asosida avtomatik quriladigan xonalar va mebellar (mehmonxona, oshxona, yotoqxonalar,
  hammom, kirish zali, zinapoya, garaj). Polni bosib yurish, W A S D, sichqoncha bilan aylantirish.
- **Garaj**: eshik animatsiya bilan ochiladi, ichida mashina turadi.
- **Svet tugmasi**: uy ichida 💡 tugmasi yoki **L** — shu xonaning shift chiroqlari va LED yoritgichi yoqiladi/o'chiriladi
  (3D rejada — hamma xonalar). Kechasi svet o'chsa xona qorong'i bo'ladi, kunduzi derazadan yorug' tushadi.
- **Lift (ichiga kirib yuriladi)**: kvartiraning kirish zalida po'lat lift eshigi bor. Eshik oldiga boring — **E** (yoki
  ekrandagi tugma) liftni chaqiradi, eshik ochiladi. Kabinaga kiring (oyna, tutqich, chiroq bor) — o'ng tomonda qavat
  tugmalari paneli chiqadi. Qavatni bosing: eshik yopiladi, lift qavatlarni sanab yuradi va yangi qavatda eshik ochiladi —
  chiqib, o'sha kvartirani ko'rasiz. Hech kim kirmasa eshik 3 soniyada o'zi yopiladi. 🛗 **Lift** tugmasi — tezkor yo'l.
  2 qavatli uylarda lift birinchi va ikkinchi qavat orasida yuradi.
- **E'lonlar**: filtrlar (sotuv/ijara, uy/kvartira, basseyn, yotoqxona soni), saralash, qidiruv,
  3D sahnadan olingan haqiqiy suratlar.
- **Foydalanuvchilar** (JWT): ro'yxatdan o'tish (xaridor yoki agent), sevimlilar, ko'rishga yozilish.
- **Agent/admin kabineti**: yangi e'lon joylash — uy bo'sh uchastkada darhol 3D'da quriladi; tahrirlash, o'chirish,
  kelgan arizalar holatini boshqarish.

## API

| Metod | Yo'l | Tavsif |
| --- | --- | --- |
| POST | `/api/auth/register` | Ro'yxatdan o'tish (`role`: `user` yoki `agent`) |
| POST | `/api/auth/login` | Kirish → `{ token, user }` |
| GET/PUT | `/api/auth/me` | Joriy foydalanuvchi |
| GET | `/api/properties` | Ro'yxat (`kind, style, dealType, status, minPrice, maxPrice, bedrooms, pool, search, sort`) |
| GET | `/api/properties/plots` | Bo'sh uchastkalar |
| GET | `/api/properties/mine` | Agentning e'lonlari |
| GET | `/api/properties/:id` | Bitta uy (ko'rishlar soni oshadi) |
| POST/PUT/DELETE | `/api/properties/:id?` | E'lon yaratish / tahrirlash / o'chirish (agent, admin) |
| GET | `/api/favorites` · POST `/api/favorites/:id` | Sevimlilar ro'yxati / qo'shish-olib tashlash |
| POST | `/api/inquiries` | Ko'rishga yozilish (mehmon ham yuborishi mumkin) |
| GET · PATCH | `/api/inquiries` · `/api/inquiries/:id` | Arizalar / holatini o'zgartirish |
| GET | `/api/stats` | Umumiy statistika |
| GET · PUT | `/api/designs/:propertyId` | Foydalanuvchining shu uydagi mebel joylashuvi |
| GET | `/api/game/me` | Hamyon, xona, mulklar |
| POST | `/api/game/buy/:id` · `/sell/:id` · `/unlist/:id` · `/demolish/:id` | Sotib olish (`useRoom`), sotish (`mode`: `city`/`market`), e'londan olish, buzish |
| GET · POST | `/api/game/build-cost` · `/api/game/build` | Qurilish narxi / uy qurish (pullik) |
| POST | `/api/game/work` · `/api/game/race` | Ish va poyga mukofoti |
| GET | `/api/game/races` · `/api/game/leaders` | Poyga rekordlari / eng boylar |
| GET · POST | `/api/game/rooms/mine` · `/rooms` · `/rooms/join` · `/rooms/leave` · `/rooms/contribute` | Do'stlar xonasi |

Jonli aloqa (socket.io): xonadagi do'stlar joylashuvi, chat, birga qurish, mulk o'zgarishlari.

## 3D modellar

Odam va mashina modellari hamda bir nechta teksturalar three.js rasmiy namunalaridan jsDelivr CDN orqali
yuklanadi (internet sekin bo'lsa, shahar darhol ko'rinadi, odamlar va mashinalar keyinroq paydo bo'ladi).
Teksturalar yuklanmasa, kod bilan chizilgan zaxira teksturalar ishlatiladi.

## Tuzilma

```
backend/   server.js, realtime.js (socket.io), models/, routes/, middleware/, seed/
           game/       — iqtisod qoidalari (rules.js frontend bilan umumiy), pul yechish/qo'shish
frontend/  src/three/  — 3D dvigatel: shahar, uylar, interyer, mebel, odamlar, mashinalar,
                         missions.js (poyga, taksi, kuryer), friends.js (do'stlar shaharda)
           src/net.js  — socket.io mijoz
           src/ui/     — panellar, formalar, modal oynalar
           src/api.js  — axios
```
