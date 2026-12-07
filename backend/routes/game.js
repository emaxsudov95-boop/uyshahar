// O'yin API: hamyon, sotib olish/sotish, uy qurish, ish, poyga, reytinglar va do'stlar xonalari
import { Router } from 'express';
import User from '../models/User.js';
import Property, { isValidPlot } from '../models/Property.js';
import Room from '../models/Room.js';
import RaceResult from '../models/RaceResult.js';
import Design from '../models/Design.js';
import { protect } from '../middleware/auth.js';
import {
  HOLD_MINUTES, buildCost, charge, citySalePrice, credit, isHolder, makeCode, payHolders, sharesFromRoom,
} from '../game/economy.js';
import { emitRoom, emitAll, onlineInRoom } from '../realtime.js';
import { plotInfo } from '../game/city.js';

const router = Router();
router.use(protect);

const fail = (res, code, message) => res.status(code).json({ message });

async function myRoom(user) {
  if (!user.room) return null;
  return Room.findById(user.room);
}

async function roomPayload(room) {
  if (!room) return null;
  return { _id: room._id, code: room.code, name: room.name, owner: room.owner, fund: room.fund, members: room.members, online: onlineInRoom(room.code) };
}

/** Xona hamyonidan yechish (atomar) */
async function chargeRoom(roomId, amount) {
  const r = await Room.updateOne({ _id: roomId, fund: { $gte: amount } }, { $inc: { fund: -amount } });
  return r.modifiedCount === 1;
}

// GET /api/game/me — hamyon, mulklar, xona
router.get('/me', async (req, res) => {
  const user = await User.findById(req.user._id);
  const owned = await Property.find({ 'holders.user': user._id }).sort({ boughtAt: -1 });
  const room = await myRoom(user);
  res.json({ balance: user.balance, earned: user.earned, properties: owned, room: await roomPayload(room) });
});

// POST /api/game/buy/:id — sotib olish (o'z pulim yoki xona hamyonidan)
router.post('/buy/:id', async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return fail(res, 404, 'Mulk topilmadi');
  // mulkni atomar "band qilamiz" — ikki kishi bir vaqtda sotib ololmasin
  const p = await Property.findOneAndUpdate({ _id: req.params.id, dealType: 'sale', status: 'available' }, { $set: { status: 'reserved' } });
  if (!p) return fail(res, 400, 'Bu mulk hozir sotuvda emas');
  const release = async (code, msg) => {
    await Property.updateOne({ _id: p._id }, { $set: { status: 'available' } });
    return fail(res, code, msg);
  };
  if (isHolder(p, req.user._id)) return release(400, 'Bu mulk allaqachon sizniki');
  const useRoom = !!req.body?.useRoom;
  let holders;
  let room = null;
  if (useRoom) {
    room = await myRoom(req.user);
    if (!room) return release(400, "Siz hech qaysi do'stlar xonasida emassiz");
    if (!(await chargeRoom(room._id, p.price))) return release(400, `Xona hamyonida mablag' yetarli emas ($${p.price.toLocaleString('en-US')} kerak)`);
    holders = sharesFromRoom(room);
  } else {
    if (!(await charge(req.user._id, p.price))) return release(400, `Pulingiz yetarli emas ($${p.price.toLocaleString('en-US')} kerak). Ishlab pul toping!`);
    holders = [{ user: req.user._id, name: req.user.name, share: 1 }];
  }
  // sotuvchi o'yinchi bo'lsa — pul unga (ulushiga qarab) tushadi
  await payHolders(p.holders, p.price);
  p.holders = holders;
  p.room = room?._id;
  p.paidPrice = p.price;
  p.boughtAt = new Date();
  p.status = 'sold';
  await p.save();
  if (room) emitRoom(room.code, 'room:update', await roomPayload(await Room.findById(room._id)));
  emitAll('property:update', { id: p._id });
  res.json({ property: p, balance: (await User.findById(req.user._id)).balance });
});

// POST /api/game/sell/:id — { mode: 'city' | 'market', price }
router.post('/sell/:id', async (req, res) => {
  const p = await Property.findById(req.params.id);
  if (!p) return fail(res, 404, 'Mulk topilmadi');
  if (!isHolder(p, req.user._id)) return fail(res, 403, 'Bu mulk sizniki emas');
  const mode = req.body?.mode;
  if (mode === 'market') {
    const price = Math.round(Number(req.body?.price));
    if (!(price >= 1000 && price <= 200000000)) return fail(res, 400, "Narx $1,000 dan $200,000,000 gacha bo'lsin");
    p.price = price;
    p.dealType = 'sale';
    p.status = 'available';
    p.listedAt = new Date();
    await p.save();
    emitAll('property:update', { id: p._id });
    return res.json({ property: p });
  }
  if (mode === 'city') {
    const minutes = p.boughtAt ? (Date.now() - p.boughtAt.getTime()) / 60000 : 999;
    if (minutes < HOLD_MINUTES) return fail(res, 400, `Shaharga sotish uchun kamida ${HOLD_MINUTES} daqiqa egalik qiling (yana ${Math.ceil(HOLD_MINUTES - minutes)} daqiqa)`);
    const payout = citySalePrice(p);
    // atomar: ikki marta bosilsa ham pul faqat bir marta to'lanadi
    const claimed = await Property.findOneAndUpdate(
      { _id: p._id, 'holders.user': req.user._id },
      {
        $set: { holders: [], dealType: 'sale', status: 'available', price: Math.round((payout * 1.05) / 100) * 100, paidPrice: 0 },
        $unset: { room: 1, boughtAt: 1 },
      }
    );
    if (!claimed) return fail(res, 409, 'Bu mulk allaqachon sotilgan');
    await payHolders(claimed.holders, payout);
    emitAll('property:update', { id: p._id });
    return res.json({ property: await Property.findById(p._id), payout, balance: (await User.findById(req.user._id)).balance });
  }
  fail(res, 400, "Sotish turi noto'g'ri");
});

// POST /api/game/unlist/:id — sotuvdan olish (egasida qoladi)
router.post('/unlist/:id', async (req, res) => {
  const p = await Property.findById(req.params.id);
  if (!p || !isHolder(p, req.user._id)) return fail(res, 403, 'Bu mulk sizniki emas');
  p.status = 'sold';
  await p.save();
  emitAll('property:update', { id: p._id });
  res.json({ property: p });
});

// POST /api/game/demolish/:id — o'zingizga tegishli uyni buzish (uchastka bo'shaydi, unga yangi uy qurish mumkin)
router.post('/demolish/:id', async (req, res) => {
  const p = await Property.findById(req.params.id);
  if (!p || !isHolder(p, req.user._id)) return fail(res, 403, 'Bu uy sizniki emas');
  if (p.kind !== 'house') return fail(res, 400, 'Faqat hovli uyni buzish mumkin');
  if (p.holders.some((h) => !h.user.equals(req.user._id))) return fail(res, 403, "Umumiy uyni buzib bo'lmaydi — uni sotish mumkin");
  const r = await Property.deleteOne({ _id: p._id, 'holders.user': req.user._id });
  if (!r.deletedCount) return fail(res, 409, 'Uy allaqachon buzilgan');
  await Design.deleteMany({ property: p._id });
  emitAll('property:update', { id: p._id, removed: true });
  res.json({ ok: true, plot: p.plot });
});

// POST /api/game/build-cost — qurilish narxini hisoblash
router.post('/build-cost', (req, res) => res.json({ cost: buildCost(req.body || {}) }));

// POST /api/game/build — bo'sh uchastkada uy qurish (o'z pulim yoki xona hamyonidan)
router.post('/build', async (req, res) => {
  const d = req.body || {};
  const plot = Number(d.plot);
  if (!isValidPlot(plot)) return fail(res, 400, "Uchastka noto'g'ri");
  if (await Property.findOne({ plot })) return fail(res, 400, `${plot}-uchastka band`);
  const style = ['modern', 'classic', 'dark', 'mediterranean'].includes(d.style) ? d.style : 'modern';
  const draft = {
    style,
    area: Math.min(420, Math.max(80, Number(d.area) || 160)),
    floors: Number(d.floors) === 2 ? 2 : 1,
    bedrooms: Math.min(6, Math.max(1, Number(d.bedrooms) || 2)),
    bathrooms: Math.min(4, Math.max(1, Number(d.bathrooms) || 1)),
    garage: Math.min(2, Math.max(0, Number(d.garage) || 0)),
    pool: !!d.pool,
    plot,
  };
  const cost = buildCost(draft);
  let holders;
  let room = null;
  if (d.useRoom) {
    room = await myRoom(req.user);
    if (!room) return fail(res, 400, "Siz hech qaysi do'stlar xonasida emassiz");
    if (!(await chargeRoom(room._id, cost))) return fail(res, 400, `Xona hamyonida mablag' yetarli emas (qurilish: $${cost.toLocaleString('en-US')})`);
    holders = sharesFromRoom(room);
  } else {
    if (!(await charge(req.user._id, cost))) return fail(res, 400, `Pulingiz yetarli emas (qurilish: $${cost.toLocaleString('en-US')}). Ishlab pul toping!`);
    holders = [{ user: req.user._id, name: req.user.name, share: 1 }];
  }
  const names = holders.map((h) => h.name).join(', ');
  const p = await Property.create({
    ...draft,
    title: String(d.title || 'Mening uyim').slice(0, 60),
    description: `${names} tomonidan qurilgan uy.`,
    kind: 'house',
    dealType: 'own',
    status: 'sold',
    price: 0,
    buildCost: cost,
    paidPrice: cost,
    boughtAt: new Date(),
    holders,
    room: room?._id,
    owner: req.user._id,
    district: plot >= 101 ? 'Qishloq' : plotInfo(plot)?.mahalla || 'Shaxsiy uylar',
    address: plot >= 101 ? `${plot}-uchastka` : `${plotInfo(plot)?.street || ''}, ${plot}-uchastka`.replace(/^, /, ''),
    yearBuilt: new Date().getFullYear(),
    features: draft.pool ? ['Basseyn', "O'zi qurgan"] : ["O'zi qurgan"],
    agent: { name: req.user.name, phone: req.user.phone || '' },
  });
  if (room) emitRoom(room.code, 'room:update', await roomPayload(await Room.findById(room._id)));
  emitAll('property:update', { id: p._id });
  res.status(201).json({ property: p, cost, balance: (await User.findById(req.user._id)).balance });
});

// POST /api/game/work — ish uchun maosh: { job: 'taxi' | 'courier', distance }
router.post('/work', async (req, res) => {
  const user = await User.findById(req.user._id);
  if (user.lastWorkAt && Date.now() - user.lastWorkAt.getTime() < 12000) return fail(res, 429, 'Biroz dam oling — keyingi ishni 10 soniyadan keyin oling');
  const job = req.body?.job === 'taxi' ? 'taxi' : 'courier';
  const dist = Math.min(700, Math.max(0, Number(req.body?.distance) || 0));
  const reward = Math.round(job === 'taxi' ? Math.min(2500, 250 + dist * 4) : Math.min(1800, 180 + dist * 3));
  user.balance += reward;
  user.earned += reward;
  user.lastWorkAt = new Date();
  await user.save();
  res.json({ reward, balance: user.balance });
});

// POST /api/game/race — poyga natijasi: { time }
router.post('/race', async (req, res) => {
  const user = await User.findById(req.user._id);
  const time = Number(req.body?.time);
  if (!(time >= 20 && time <= 600)) return fail(res, 400, "Natija noto'g'ri");
  if (user.lastRaceAt && Date.now() - user.lastRaceAt.getTime() < 15000) return fail(res, 429, 'Juda tez — biroz kuting');
  const best = await RaceResult.findOne().sort({ time: 1 });
  const record = !best || time < best.time;
  const reward = Math.round(Math.max(300, 6000 - time * 120) + (record ? 3000 : 0));
  user.balance += reward;
  user.earned += reward;
  user.lastRaceAt = new Date();
  await user.save();
  await RaceResult.create({ user: user._id, name: user.name, time: Math.round(time * 100) / 100, reward });
  if (record) emitAll('race:record', { name: user.name, time });
  res.json({ reward, record, balance: user.balance });
});

// GET /api/game/races — eng tez 10 natija
router.get('/races', async (req, res) => {
  res.json(await RaceResult.find().sort({ time: 1 }).limit(10).select('name time createdAt'));
});

// GET /api/game/leaders — eng boy o'yinchilar (pul + mulklar qiymati)
router.get('/leaders', async (req, res) => {
  const users = await User.find().select('name balance role');
  const props = await Property.find({ 'holders.0': { $exists: true } }).select('holders paidPrice buildCost');
  const worth = new Map(users.map((u) => [String(u._id), { name: u.role === 'bot' ? `🤖 ${u.name}` : u.name, bot: u.role === 'bot', cash: u.balance, assets: 0 }]));
  for (const p of props)
    for (const h of p.holders) {
      const w = worth.get(String(h.user));
      if (w) w.assets += Math.round((p.paidPrice || p.buildCost || 0) * (h.share ?? 1));
    }
  const list = [...worth.values()].map((w) => ({ ...w, total: w.cash + w.assets })).sort((a, b) => b.total - a.total).slice(0, 10);
  res.json(list);
});

// ─────────────── Do'stlar xonalari ───────────────
router.get('/rooms/mine', async (req, res) => res.json(await roomPayload(await myRoom(req.user))));

router.post('/rooms', async (req, res) => {
  if (req.user.room) return fail(res, 400, 'Avval joriy xonadan chiqing');
  let code;
  for (let i = 0; i < 6; i++) {
    code = makeCode();
    if (!(await Room.findOne({ code }))) break;
  }
  const room = await Room.create({
    code,
    name: String(req.body?.name || `${req.user.name.split(' ')[0]} va do'stlari`).slice(0, 40),
    owner: req.user._id,
    members: [{ user: req.user._id, name: req.user.name, contributed: 0 }],
  });
  await User.updateOne({ _id: req.user._id }, { room: room._id });
  res.status(201).json(await roomPayload(room));
});

router.post('/rooms/join', async (req, res) => {
  const code = String(req.body?.code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  const room = await Room.findOne({ code });
  if (!room) return fail(res, 404, 'Bunday ID bilan xona topilmadi');
  if (req.user.room && !req.user.room.equals(room._id)) return fail(res, 400, 'Avval joriy xonadan chiqing');
  if (room.members.length >= 8) return fail(res, 400, "Xona to'la (ko'pi bilan 8 kishi)");
  if (!room.members.some((m) => m.user.equals(req.user._id))) {
    room.members.push({ user: req.user._id, name: req.user.name, contributed: 0 });
    await room.save();
  }
  await User.updateOne({ _id: req.user._id }, { room: room._id });
  const payload = await roomPayload(room);
  emitRoom(room.code, 'room:update', payload);
  emitRoom(room.code, 'chat', { system: true, text: `${req.user.name} xonaga qo'shildi`, at: Date.now() });
  res.json(payload);
});

router.post('/rooms/leave', async (req, res) => {
  const room = await myRoom(req.user);
  await User.updateOne({ _id: req.user._id }, { $unset: { room: 1 } });
  if (!room) return res.json({ ok: true });
  // ishlatilmagan pulning hissasiga tegishli qismini qaytaramiz
  const total = room.members.reduce((s, m) => s + (m.contributed || 0), 0);
  const me = room.members.find((m) => m.user.equals(req.user._id));
  const refund = total > 0 && me ? Math.floor((room.fund * (me.contributed || 0)) / total) : 0;
  if (refund > 0) {
    room.fund -= refund;
    await credit(req.user._id, refund);
  }
  room.members = room.members.filter((m) => !m.user.equals(req.user._id));
  if (!room.members.length) await room.deleteOne();
  else {
    if (room.owner.equals(req.user._id)) room.owner = room.members[0].user;
    await room.save();
    emitRoom(room.code, 'room:update', await roomPayload(room));
    emitRoom(room.code, 'chat', { system: true, text: `${req.user.name} xonadan chiqdi`, at: Date.now() });
  }
  res.json({ ok: true, refund });
});

router.post('/rooms/contribute', async (req, res) => {
  const amount = Math.round(Number(req.body?.amount));
  if (!(amount > 0)) return fail(res, 400, "Summani kiriting");
  const room = await myRoom(req.user);
  if (!room) return fail(res, 400, "Siz hech qaysi xonada emassiz");
  if (!(await charge(req.user._id, amount))) return fail(res, 400, 'Pulingiz yetarli emas');
  await Room.updateOne({ _id: room._id, 'members.user': req.user._id }, { $inc: { fund: amount, 'members.$.contributed': amount } });
  const fresh = await Room.findById(room._id);
  const payload = await roomPayload(fresh);
  emitRoom(room.code, 'room:update', payload);
  emitRoom(room.code, 'chat', { system: true, text: `${req.user.name} hamyonga $${amount.toLocaleString('en-US')} qo'shdi`, at: Date.now() });
  res.json({ room: payload, balance: (await User.findById(req.user._id)).balance });
});

export default router;
