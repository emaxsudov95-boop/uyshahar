import Property from '../models/Property.js';
import User from '../models/User.js';
import Inquiry from '../models/Inquiry.js';
import { properties } from './data.js';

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

// Server ishga tushganda: bazada uylar bo'lmasa — boshlang'ich ma'lumotlarni yozadi
export async function ensureSeed({ reset = false } = {}) {
  const admin = await ensureAdmin();
  if (reset) {
    await Promise.all([Property.deleteMany({}), Inquiry.deleteMany({})]);
    console.log("🧹 Uylar va arizalar tozalandi");
  }
  const count = await Property.countDocuments();
  if (count > 0) return;
  await Property.insertMany(properties.map((p) => ({ ...p, owner: admin?._id })));
  console.log(`🏡 ${properties.length} ta uy bazaga yozildi`);
}
