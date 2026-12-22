import Property from '../models/Property.js';
import User from '../models/User.js';
import Inquiry from '../models/Inquiry.js';
import Setting from '../models/Setting.js';
import { properties } from './data.js';
import { extraApartments, extraHouses, extraTowerUnits, extraVillage, mahallaHouses } from './extra.js';
import { START_BALANCE } from '../game/rules.js';
import { CITY_PLOT_COUNT, plotInfo } from '../game/city.js';

const SEED_VERSION = 9; // 5: Elyor Tower qavatlari; 6: Chinorli va Yangiobod mahallalari, uylarga mahalla nomi; 7: kengaytirilgan qishloq (125–140); 8: g'arbiy ko'cha (141–148); 9: bozor yonidagi ko'cha (149–156)

async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({ name: 'UyShahar Admin', email, password, role: 'admin', phone: '+998 71 200 00 00' });
    console.log(`👤 Admin yaratildi: ${email}`);
  }
  return admin;
}

/**
 * Server ishga tushganda:
 *  - baza bo'sh bo'lsa — asosiy uylarni yozadi;
 *  - yangi versiyada qo'shilgan uylar/kvartiralarni faqat BO'SH uchastka va qavatlarga qo'shadi
 *    (foydalanuvchilar qo'shgan yoki o'chirgan ma'lumotlarga tegmaydi, har versiya bir marta).
 */
export async function ensureSeed({ reset = false } = {}) {
  const admin = await ensureAdmin();
  // o'yin paydo bo'lishidan oldin ro'yxatdan o'tganlarga ham boshlang'ich pul
  const migrated = await User.updateMany({ balance: { $exists: false } }, { $set: { balance: START_BALANCE, earned: 0 } });
  if (migrated.modifiedCount) console.log(`💰 ${migrated.modifiedCount} ta foydalanuvchiga $${START_BALANCE.toLocaleString('en-US')} berildi`);
  if (reset) {
    await Promise.all([Property.deleteMany({}), Inquiry.deleteMany({}), Setting.deleteOne({ key: 'seedVersion' })]);
    console.log('🧹 Uylar va arizalar tozalandi');
  }
  if ((await Property.countDocuments()) === 0) {
    await Property.insertMany(properties.map((p) => ({ ...p, owner: admin?._id })));
    console.log(`🏡 ${properties.length} ta uy bazaga yozildi`);
  }

  const ver = (await Setting.findOne({ key: 'seedVersion' }))?.value || 1;
  if (ver >= SEED_VERSION) return;

  const usedPlots = new Set((await Property.find({ plot: { $type: 'number' } }).select('plot')).map((p) => p.plot));
  const usedFloors = (await Property.find({ kind: 'apartment', slot: { $exists: false } }).select('towerFloor')).map((p) => p.towerFloor);
  const houses = ver < 2 ? extraHouses().filter((h) => !usedPlots.has(h.plot)) : [];
  const apts = ver < 2 ? extraApartments(usedFloors) : [];
  const village = [...(ver < 3 ? extraVillage() : []), ...(ver < 7 ? extraVillage(125, 140) : []), ...(ver < 8 ? extraVillage(141, 148) : []), ...(ver < 9 ? extraVillage(149, 156) : [])].filter((h) => !usedPlots.has(h.plot));
  const mahalla = ver < 6 ? mahallaHouses(plotInfo).filter((h) => !usedPlots.has(h.plot)) : [];
  if (ver < 6) {
    // shahardagi barcha uylarga o'z mahallasining nomi (tuman) — ro'yxatda qidirish va saralash uchun
    const ops = [];
    for (let plot = 1; plot <= CITY_PLOT_COUNT; plot++) ops.push({ updateOne: { filter: { plot }, update: { $set: { district: plotInfo(plot).mahalla } } } });
    await Property.bulkWrite(ops, { ordered: false });
  }
  // 4-versiya: "butun bino" o'rniga har bir qavat alohida kvartira (egasi bor binolarga tegilmaydi)
  const heldSlots = new Set((await Property.find({ kind: 'building', 'holders.0': { $exists: true } }).select('slot')).map((p) => p.slot));
  const removed = await Property.deleteMany({ kind: 'building', 'holders.0': { $exists: false } });
  const unitSlots = new Set((await Property.find({ kind: 'apartment', slot: { $gte: 1 } }).select('slot')).map((p) => p.slot));
  const units = extraTowerUnits().filter((u) => !heldSlots.has(u.slot) && !unitSlots.has(u.slot));
  const docs = [...houses, ...apts, ...village, ...mahalla, ...units].map((p) => ({ ...p, owner: admin?._id }));
  if (docs.length) await Property.insertMany(docs);
  await Setting.findOneAndUpdate({ key: 'seedVersion' }, { value: SEED_VERSION }, { upsert: true });
  console.log(
    `🏙️ Shahar kengaytirildi: +${houses.length} uy, +${mahalla.length} mahalla uyi, +${apts.length} kvartira, +${village.length} qishloq uyi, ` +
      `binolar: −${removed.deletedCount} butun bino → +${units.length} qavat-kvartira`
  );
}
