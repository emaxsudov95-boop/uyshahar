// Botlar — server boshqaradigan o'yinchilar. Ular ham shahar bozorida uy va kvartiralarni sotib oladi,
// bir muddat egalik qilib, qimmatroqqa sotuvga qo'yadi (o'yinchilar ulardan sotib olishi mumkin);
// uzoq sotilmasa — narxni tushiradi, oxiri shaharga qaytaradi. O'yinchilar bozorga arzon qo'ygan uyni ham olishadi.
//
// Xavfsizlik: botlarga tizimga kirib bo'lmaydi (tasodifiy parol + login'da taqiq), o'yinchilar uchun doim
// yetarli bo'sh uy qoldiriladi, bir nechta server ishlasa ham botlarni faqat bittasi boshqaradi (bazadagi "lease").
import { randomBytes, randomUUID } from 'node:crypto';
import User from '../models/User.js';
import Property from '../models/Property.js';
import Setting from '../models/Setting.js';
import { charge, payHolders } from './economy.js';
import { quickLimit } from './rules.js';
import { emitAll } from '../realtime.js';

const BOTS = [
  { key: 1, name: 'Sardor Rahimov', cash: 900000 },
  { key: 2, name: 'Malika Yusupova', cash: 650000 },
  { key: 3, name: 'Bekzod Tursunov', cash: 1200000 },
  { key: 4, name: 'Nigora Ismoilova', cash: 500000 },
  { key: 5, name: 'Otabek Qodirov', cash: 800000 },
  { key: 6, name: 'Zarina Ahmedova', cash: 400000 },
  { key: 7, name: 'Javlon Mirzayev', cash: 1000000 },
  { key: 8, name: 'Kamola Saidova', cash: 700000 },
];
const MAX_PER_BOT = 4; // bitta botda ko'pi bilan nechta mulk
const MAX_TOTAL = 22; // barcha botlarda jami
const KEEP_FREE_HOUSES = 12; // shaharning bo'sh (egasiz) uylaridan kamida shunchasi o'yinchilarga qoladi
const INCOME = 600; // har qadamda har botga "ijara daromadi"
const INCOME_CAP = 1500000;
const MIN = 60000;
// o'yinchi bozorga qo'ygan mulk: shuncha daqiqadan keyin xaridor topiladi (bot qadami ~1 daqiqa — jami 5 daqiqadan oshmaydi)
const QUICK_MIN = 0.75;
const QUICK_MAX = 3;

const ME = randomUUID(); // shu server nusxasi
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** Mulk bo'yicha barqaror "tasodif" (0..1): har uyga o'z ushlab turish vaqti va ustama */
const hash01 = (id, salt) => {
  let h = salt;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 1000) / 1000;
};

let bots = []; // [{ _id, name }]
let timer = null;

async function ensureBots() {
  const out = [];
  for (const b of BOTS) {
    const email = `bot-${b.key}@bots.sensey.invalid`;
    let u = await User.findOne({ email });
    if (!u) u = await User.create({ name: b.name, email, password: randomBytes(24).toString('hex'), role: 'bot', balance: b.cash });
    else if (u.role !== 'bot') continue; // shu email bilan haqiqiy foydalanuvchi bo'lsa — tegmaymiz
    out.push({ _id: u._id, name: u.name });
  }
  return out;
}

/** Faqat bitta server nusxasi botlarni boshqarsin (2,5 daqiqalik ijara, har qadamda yangilanadi) */
async function lead() {
  const now = Date.now();
  try {
    const r = await Setting.findOneAndUpdate(
      { key: 'botLease', $or: [{ 'value.id': ME }, { 'value.until': { $lt: now } }] },
      { $set: { value: { id: ME, until: now + 150000 } } },
      { upsert: true, new: true }
    );
    return r?.value?.id === ME;
  } catch (e) {
    if (e.code === 11000) return false; // boshqa server boshqaryapti
    throw e;
  }
}

const holderOf = (p) => bots.find((b) => p.holders?.some((h) => h.user && h.user.equals(b._id)));

async function buy(bot, p) {
  const seller = p.holders?.length ? p.holders.map((h) => String(h.name || '').split(' ')[0]).join(', ') : '';
  const locked = await Property.findOneAndUpdate({ _id: p._id, dealType: 'sale', status: 'available' }, { $set: { status: 'reserved' } });
  if (!locked) return false;
  if (!(await charge(bot._id, locked.price))) {
    await Property.updateOne({ _id: locked._id }, { $set: { status: 'available' } });
    return false;
  }
  await payHolders(locked.holders, locked.price); // sotuvchi o'yinchi bo'lsa — puli o'ziga
  locked.holders = [{ user: bot._id, name: `🤖 ${bot.name}`, share: 1 }];
  locked.room = undefined;
  locked.paidPrice = locked.price;
  locked.boughtAt = new Date();
  locked.listedAt = undefined;
  locked.status = 'sold';
  await locked.save();
  emitAll('property:update', { id: locked._id });
  emitAll('city:activity', {
    kind: 'bot-buy',
    text: `🤖 ${bot.name} ${seller ? `${seller}dan ` : ''}«${locked.title}»ni ${fmt(locked.price)} ga sotib oldi`,
  });
  return true;
}

/** Egalikdagi mulklar: vaqti kelganini sotuvga qo'yish, uzoq sotilmaganini arzonlashtirish yoki shaharga qaytarish */
async function manage(held) {
  const now = Date.now();
  for (const p of held) {
    const bot = holderOf(p);
    if (!bot) continue;
    if (p.status === 'sold') {
      const holdMin = 12 + hash01(p._id, 7) * 25; // 12–37 daqiqa egalik qiladi
      if (!p.boughtAt || now - p.boughtAt.getTime() < holdMin * 60000) continue;
      const price = Math.round((p.paidPrice * (1.1 + hash01(p._id, 13) * 0.16)) / 1000) * 1000; // +10…26%
      const r = await Property.updateOne({ _id: p._id, 'holders.user': bot._id, status: 'sold' }, { $set: { price, dealType: 'sale', status: 'available', listedAt: new Date() } });
      if (r.modifiedCount) {
        emitAll('property:update', { id: p._id });
        emitAll('city:activity', { kind: 'bot-list', text: `🤖 ${bot.name} «${p.title}»ni ${fmt(price)} ga sotuvga qo'ydi` });
      }
      return; // bir qadamda bitta ish
    }
    if (p.status === 'available' && p.listedAt && now - p.listedAt.getTime() > 35 * 60000) {
      if (p.price > p.paidPrice * 1.02) {
        // 35 daqiqada sotilmadi — 7% arzonlashtiradi (sotib olingan narxdan pastga tushmaydi)
        const price = Math.max(p.paidPrice, Math.round((p.price * 0.93) / 1000) * 1000);
        await Property.updateOne({ _id: p._id, 'holders.user': bot._id, status: 'available' }, { $set: { price, listedAt: new Date() } });
      } else {
        // baribir olinmadi — shaharga o'z narxida qaytaradi (narxlar sun'iy oshib ketmasin)
        const claimed = await Property.findOneAndUpdate(
          { _id: p._id, 'holders.user': bot._id, status: 'available' },
          { $set: { holders: [], price: p.paidPrice, paidPrice: 0 }, $unset: { room: 1, boughtAt: 1, listedAt: 1 } }
        );
        if (claimed) await payHolders(claimed.holders, claimed.paidPrice);
      }
      emitAll('property:update', { id: p._id });
      return;
    }
  }
}

/**
 * O'yinchi bozorga insofli narxda (quickLimit dan oshmasa) qo'ygan mulkka 1–3 daqiqada xaridor topiladi — 5 daqiqadan
 * oshmaydi. Eng boy bot oladi; puli yetmasa, bank unga yetganicha kredit beradi (o'yinchi kutib qolmasin).
 */
async function buyPlayerListing(ids) {
  const now = Date.now();
  const list = await Property.find({
    dealType: 'sale',
    status: 'available',
    'holders.0': { $exists: true },
    'holders.user': { $nin: ids },
    listedAt: { $lte: new Date(now - QUICK_MIN * 60000) },
  })
    .select('title price paidPrice buildCost holders kind listedAt')
    .sort({ listedAt: 1 })
    .limit(40);
  const p = list.find((x) => now - x.listedAt.getTime() >= (QUICK_MIN + hash01(x._id, 29) * (QUICK_MAX - QUICK_MIN)) * 60000 && x.price <= quickLimit(x));
  if (!p) return false;
  const users = await User.find({ _id: { $in: ids } }).select('balance');
  const rich = users.sort((a, b) => b.balance - a.balance)[0];
  const bot = rich && bots.find((b) => b._id.equals(rich._id));
  if (!bot) return false;
  if (rich.balance < p.price) await User.updateOne({ _id: bot._id }, { $inc: { balance: p.price - rich.balance + MIN } });
  return buy(bot, p);
}

async function tick() {
  if (!(await lead())) return;
  const ids = bots.map((b) => b._id);
  await User.updateMany({ _id: { $in: ids }, balance: { $lt: INCOME_CAP } }, { $inc: { balance: INCOME } });
  if (await buyPlayerListing(ids)) return;
  const held = await Property.find({ 'holders.user': { $in: ids } }).select('title price paidPrice status holders boughtAt listedAt');
  await manage(held);
  if (Math.random() < 0.45 || held.length >= MAX_TOTAL) return;

  // sotib olish: puli yetadigan va mulki kam botlardan biri
  const count = new Map(ids.map((id) => [String(id), 0]));
  for (const p of held) for (const h of p.holders) if (count.has(String(h.user))) count.set(String(h.user), count.get(String(h.user)) + 1);
  const users = await User.find({ _id: { $in: ids } }).select('balance');
  const able = bots.filter((b) => count.get(String(b._id)) < MAX_PER_BOT && (users.find((u) => u._id.equals(b._id))?.balance || 0) > MIN);
  if (!able.length) return;
  const bot = pick(able);
  const cash = users.find((u) => u._id.equals(bot._id)).balance;
  const house = Math.random() < 0.7;
  const list = await Property.find({
    dealType: 'sale',
    status: 'available',
    kind: house ? 'house' : 'apartment',
    price: { $gte: MIN, $lte: cash },
    'holders.user': { $nin: ids },
  })
    .select('title price paidPrice holders kind')
    .limit(400);
  const freeHouses = house ? list.filter((p) => !p.holders?.length).length : Infinity;
  const ok = list.filter((p) => {
    if (p.holders?.length) return p.price <= (p.paidPrice || p.price) * 1.3; // o'yinchi qo'ygan — arzonroq bo'lsa
    return freeHouses > KEEP_FREE_HOUSES; // egasiz uylardan o'yinchilarga ham qolsin
  });
  if (ok.length) await buy(bot, pick(ok));
}

/** Server ishga tushganda (baza ulangandan keyin) chaqiriladi */
export async function startBots() {
  if (timer || process.env.BOTS === 'off') return;
  bots = await ensureBots();
  if (!bots.length) return;
  const base = Number(process.env.BOT_TICK_SEC) || 70;
  const loop = () => {
    timer = setTimeout(async () => {
      try {
        await tick();
      } catch (e) {
        console.error('🤖 Bot xatosi:', e.message);
      }
      loop();
    }, base * (0.7 + Math.random() * 0.6) * 1000);
  };
  loop();
  console.log(`🤖 ${bots.length} ta bot ishga tushdi (har ~${base} s)`);
}
