import Property from '../models/Property.js';
import User from '../models/User.js';
import Inquiry from '../models/Inquiry.js';
import Setting from '../models/Setting.js';
import { properties } from './data.js';
import { extraApartments, extraBuildings, extraHouses, extraVillage } from './extra.js';
import { START_BALANCE } from '../game/rules.js';

const SEED_VERSION = 3;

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
  const usedFloors = (await Property.find({ kind: 'apartment' }).select('towerFloor')).map((p) => p.towerFloor);
  const usedSlots = new Set((await Property.find({ kind: 'building' }).select('slot')).map((p) => p.slot));
  const houses = ver < 2 ? extraHouses().filter((h) => !usedPlots.has(h.plot)) : [];
  const apts = ver < 2 ? extraApartments(usedFloors) : [];
  const village = extraVillage().filter((h) => !usedPlots.has(h.plot));
  const towers = extraBuildings().filter((b) => !usedSlots.has(b.slot));
  const docs = [...houses, ...apts, ...village, ...towers].map((p) => ({ ...p, owner: admin?._id }));
  if (docs.length) await Property.insertMany(docs);
  await Setting.findOneAndUpdate({ key: 'seedVersion' }, { value: SEED_VERSION }, { upsert: true });
  console.log(`🏙️ Shahar kengaytirildi: +${houses.length} uy, +${apts.length} kvartira, +${village.length} qishloq uyi, +${towers.length} bino`);
}
