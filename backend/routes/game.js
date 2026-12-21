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
import { BOATS, CLOTHES, FARES, FED_BONUS, FED_MAX_MIN, FINE_NAMES, FOODS, JOBS, MEALS, OSH_MENU, RECIPES, eatMinutes, fineAmount, fuelCost, jobReward, serviceCost, taxiFare } from '../game/rules.js';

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

/** O'yinchining shaxsiy narsalari: muzlatkich, kiyimlar, to'qlik */
const stash = (u) => ({
  inventory: Object.fromEntries([...(u.inventory || new Map())].filter(([, n]) => n > 0)),
  wardrobe: u.wardrobe || [],
  outfit: u.outfit || '',
  boats: u.boats || [],
  fedUntil: u.fedUntil && u.fedUntil > new Date() ? u.fedUntil : null,
});

// GET /api/game/me — hamyon, mulklar, xona
router.get('/me', async (req, res) => {
  const user = await User.findById(req.user._id);
  const owned = await Property.find({ 'holders.user': user._id }).sort({ boughtAt: -1 });
  const room = await myRoom(user);
  res.json({ balance: user.balance, earned: user.earned, properties: owned, room: await roomPayload(room), ...stash(user) });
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

// POST /api/game/work — ish uchun maosh: { job, ...natija } (maosh qoidalari: rules.js → jobReward)
router.post('/work', async (req, res) => {
  const job = Object.hasOwn(JOBS, req.body?.job) ? req.body.job : 'courier';
  // ikki ish orasida eng kamida JOBS[job].gap ms o'tishi kerak — atomar tekshiruv (bir vaqtda kelgan so'rovlar ikki marta to'lanmaydi)
  const since = new Date(Date.now() - JOBS[job].gap);
  const user = await User.findOneAndUpdate(
    { _id: req.user._id, $or: [{ lastWorkAt: null }, { lastWorkAt: { $lt: since } }] },
    { $set: { lastWorkAt: new Date() } },
    { new: true }
  );
  if (!user) return fail(res, 429, 'Biroz dam oling — keyingi ishni bir necha soniyadan keyin oling');
  // uyda ovqatlanib olgan (to'q) o'yinchi ko'proq ishlab topadi
  const fed = user.fedUntil && user.fedUntil > new Date();
  const reward = Math.round(jobReward(job, req.body || {}) * (fed ? 1 + FED_BONUS : 1));
  if (!(reward > 0)) return res.json({ reward: 0, fed: !!fed, balance: user.balance });
  const after = await User.findOneAndUpdate({ _id: user._id }, { $inc: { balance: reward, earned: reward } }, { new: true });
  res.json({ reward, fed: !!fed, balance: after.balance });
});

// ─────────────── Shahar hayoti: jarimalar, avtomoyka, City Mall, oshxona ───────────────

// POST /api/game/fine — yo'l harakati jarimasi: { kind: 'speed'|'redlight'|'crash', speed, limit }
router.post('/fine', async (req, res) => {
  const kind = req.body?.kind;
  if (!FINE_NAMES[kind]) return fail(res, 400, "Jarima turi noto'g'ri");
  const amount = fineAmount(kind, { speed: req.body?.speed, limit: req.body?.limit });
  // bir xil jarima ketma-ket yozilib qolmasin (3 soniyada bittadan ko'p emas)
  const since = new Date(Date.now() - 3000);
  const before = await User.findOneAndUpdate(
    { _id: req.user._id, $or: [{ lastFineAt: null }, { lastFineAt: { $lt: since } }] },
    { $set: { lastFineAt: new Date() } }
  );
  if (!before) return fail(res, 429, 'Jarima allaqachon yozildi');
  // balans manfiy bo'lmaydi: pul yetmasa — borini oladi
  const charged = Math.min(before.balance, amount);
  const user = await User.findOneAndUpdate({ _id: req.user._id }, { $inc: { balance: -charged, finesPaid: charged } }, { new: true });
  if (user.balance < 0) await User.updateOne({ _id: user._id }, { $set: { balance: 0 } });
  res.json({ kind, name: FINE_NAMES[kind], amount, charged, balance: Math.max(0, user.balance) });
});

// POST /api/game/service — avtomoyka, ta'mirlash va AZS: { kind: 'wash'|'repair'|'full', dmg } yoki { kind: 'fuel', liters }
router.post('/service', async (req, res) => {
  const kind = req.body?.kind;
  if (!['wash', 'repair', 'full', 'fuel'].includes(kind)) return fail(res, 400, "Xizmat turi noto'g'ri");
  const cost = kind === 'fuel' ? fuelCost(req.body?.liters) : serviceCost(kind, req.body?.dmg);
  if (cost <= 0) return fail(res, 400, kind === 'fuel' ? "Bak to'la" : "Mashina butun — ta'mirlash shart emas");
  if (!(await charge(req.user._id, cost))) return fail(res, 400, `Pulingiz yetarli emas ($${cost.toLocaleString('en-US')} kerak)`);
  res.json({ kind, cost, balance: (await User.findById(req.user._id)).balance });
});

// POST /api/game/fare — avtobus yoki metro yo'l haqi: { kind: 'bus'|'metro' }
router.post('/fare', async (req, res) => {
  const kind = req.body?.kind;
  if (!Object.hasOwn(FARES, kind)) return fail(res, 400, "Transport turi noto'g'ri");
  const cost = FARES[kind];
  if (!(await charge(req.user._id, cost))) return fail(res, 400, `Yo'l haqi uchun pulingiz yetmaydi ($${cost} kerak)`);
  res.json({ kind, cost, balance: (await User.findById(req.user._id)).balance });
});

// POST /api/game/taxi — Sensey Go taksi yo'l haqi: { meters } (narx qoidasi: rules.js → taxiFare, eng ko'pi $130)
router.post('/taxi', async (req, res) => {
  const cost = taxiFare(req.body?.meters);
  if (!(await charge(req.user._id, cost))) return fail(res, 400, `Taksi uchun pulingiz yetmaydi ($${cost} kerak)`);
  res.json({ cost, balance: (await User.findById(req.user._id)).balance });
});

// POST /api/game/shop — City Mall'dan xarid: { items: [{ id, qty }] } (oziq-ovqat → muzlatkichga, kiyim → shkafga)
router.post('/shop', async (req, res) => {
  const list = Array.isArray(req.body?.items) ? req.body.items.slice(0, 40) : [];
  const inc = {};
  const clothes = [];
  let total = 0;
  for (const it of list) {
    const id = String(it?.id || '');
    const qty = Math.min(50, Math.max(1, Math.round(Number(it?.qty) || 1)));
    if (FOODS[id]) {
      inc[`inventory.${id}`] = (inc[`inventory.${id}`] || 0) + qty;
      total += FOODS[id].price * qty;
    } else if (CLOTHES[id]) {
      if (!clothes.includes(id)) {
        clothes.push(id);
        total += CLOTHES[id].price;
      }
    }
  }
  if (!total) return fail(res, 400, "Savat bo'sh");
  const user0 = await User.findById(req.user._id).select('wardrobe');
  // allaqachon olingan kiyim uchun qayta pul olinmaydi
  for (const id of clothes.filter((c) => user0.wardrobe.includes(c))) total -= CLOTHES[id].price;
  const fresh = clothes.filter((c) => !user0.wardrobe.includes(c));
  if (total <= 0) return fail(res, 400, 'Bu kiyimlar sizda allaqachon bor');
  const update = { $inc: { balance: -total, ...inc } };
  if (fresh.length) update.$addToSet = { wardrobe: { $each: fresh } };
  const user = await User.findOneAndUpdate({ _id: req.user._id, balance: { $gte: total } }, update, { new: true });
  if (!user) return fail(res, 400, `Pulingiz yetarli emas ($${total.toLocaleString('en-US')} kerak)`);
  res.json({ total, balance: user.balance, ...stash(user) });
});

// POST /api/game/cook — uyda taom pishirish: { recipe } (masalliqlar muzlatkichdan olinadi)
router.post('/cook', async (req, res) => {
  const id = String(req.body?.recipe || '');
  const r = RECIPES[id];
  if (!r) return fail(res, 400, 'Bunday taom yo\'q');
  const cond = { _id: req.user._id };
  const inc = { [`inventory.${id}`]: 1 };
  for (const [k, n] of Object.entries(r.needs)) {
    cond[`inventory.${k}`] = { $gte: n };
    inc[`inventory.${k}`] = -n;
  }
  const user = await User.findOneAndUpdate(cond, { $inc: inc }, { new: true });
  if (!user) {
    const missing = Object.entries(r.needs).map(([k, n]) => `${FOODS[k].emoji} ${FOODS[k].name} ×${n}`).join(', ');
    return fail(res, 400, `Masalliq yetarli emas. Kerak: ${missing}`);
  }
  res.json({ recipe: id, ...stash(user) });
});

// POST /api/game/eat — taom yoki mahsulotni yeyish: { item } → to'q yurish (ish haqi +15%)
router.post('/eat', async (req, res) => {
  const id = String(req.body?.item || '');
  const min = eatMinutes(id);
  if (!min) return fail(res, 400, 'Buni yeb bo\'lmaydi');
  const user = await User.findOneAndUpdate({ _id: req.user._id, [`inventory.${id}`]: { $gte: 1 } }, { $inc: { [`inventory.${id}`]: -1 } }, { new: true });
  if (!user) return fail(res, 400, 'Muzlatkichda bu yo\'q');
  const now = Date.now();
  const from = Math.max(now, user.fedUntil?.getTime() || 0);
  user.fedUntil = new Date(Math.min(now + FED_MAX_MIN * 60000, from + min * 60000));
  await user.save();
  res.json({ item: id, minutes: min, ...stash(user) });
});

// POST /api/game/meal — Sensey Oshxonadan tayyor ovqat sotib olib yeyish: { item } (OSH_MENU kaliti)
router.post('/meal', async (req, res) => {
  const id = String(req.body?.item || '');
  if (!Object.hasOwn(MEALS, id) || !Object.hasOwn(OSH_MENU, id)) return fail(res, 400, 'Bunday taom yo\'q');
  const price = OSH_MENU[id].price;
  if (!(await charge(req.user._id, price))) return fail(res, 400, `Pulingiz yetarli emas ($${price} kerak)`);
  const user = await User.findById(req.user._id);
  const now = Date.now();
  const from = Math.max(now, user.fedUntil?.getTime() || 0);
  user.fedUntil = new Date(Math.min(now + FED_MAX_MIN * 60000, from + MEALS[id].min * 60000));
  await user.save();
  res.json({ item: id, price, ...MEALS[id], balance: user.balance, fedUntil: user.fedUntil });
});

// POST /api/game/boat — qayiq: { id, mode: 'buy' (abadiy) | 'rent' (bir marta minish) }
router.post('/boat', async (req, res) => {
  const id = String(req.body?.id || '');
  const mode = req.body?.mode === 'buy' ? 'buy' : 'rent';
  if (!Object.hasOwn(BOATS, id)) return fail(res, 400, 'Bunday qayiq yo\'q');
  const b = BOATS[id];
  if (mode === 'rent') {
    if (!(await charge(req.user._id, b.rent))) return fail(res, 400, `Pulingiz yetarli emas ($${b.rent} kerak)`);
    const user = await User.findById(req.user._id);
    return res.json({ id, mode, cost: b.rent, balance: user.balance, ...stash(user) });
  }
  // atomar: allaqachon bor bo'lsa yoki pul yetmasa — yechilmaydi
  const user = await User.findOneAndUpdate(
    { _id: req.user._id, boats: { $ne: id }, balance: { $gte: b.price } },
    { $inc: { balance: -b.price }, $addToSet: { boats: id } },
    { new: true }
  );
  if (!user) {
    const u = await User.findById(req.user._id).select('boats balance');
    if (u?.boats?.includes(id)) return fail(res, 400, 'Bu qayiq sizda allaqachon bor');
    return fail(res, 400, `Pulingiz yetarli emas ($${b.price.toLocaleString('en-US')} kerak)`);
  }
  res.json({ id, mode, cost: b.price, balance: user.balance, ...stash(user) });
});

// POST /api/game/wear — kiyimni kiyish: { outfit } ('' — asl kiyim)
router.post('/wear', async (req, res) => {
  const id = String(req.body?.outfit || '');
  const user = await User.findById(req.user._id);
  if (id && !user.wardrobe.includes(id)) return fail(res, 400, 'Bu kiyim sizda yo\'q');
  user.outfit = id;
  await user.save();
  res.json(stash(user));
});

// POST /api/game/race — poyga natijasi: { time, place } (katta trassa, 4 raqib bilan)
const RACE_PRIZE = [6000, 3000, 1500, 800, 400]; // 1-o'rin … 5-o'rin
router.post('/race', async (req, res) => {
  const user = await User.findById(req.user._id);
  const time = Number(req.body?.time);
  const place = Math.round(Number(req.body?.place));
  if (!(time >= 30 && time <= 600) || !(place >= 1 && place <= RACE_PRIZE.length)) return fail(res, 400, "Natija noto'g'ri");
  if (user.lastRaceAt && Date.now() - user.lastRaceAt.getTime() < 15000) return fail(res, 429, 'Juda tez — biroz kuting');
  const best = await RaceResult.findOne({ track: 2 }).sort({ time: 1 });
  const record = place === 1 && (!best || time < best.time);
  const reward = RACE_PRIZE[place - 1] + (record ? 3000 : 0);
  // pul atomik qo'shiladi (bir vaqtda boshqa so'rov balansni o'zgartirsa ham yo'qolmaydi)
  const upd = await User.findByIdAndUpdate(user._id, { $inc: { balance: reward, earned: reward }, $set: { lastRaceAt: new Date() } }, { new: true });
  await RaceResult.create({ user: user._id, name: user.name, time: Math.round(time * 100) / 100, reward, track: 2, place });
  if (record) emitAll('race:record', { name: user.name, time });
  res.json({ reward, record, place, balance: upd.balance });
});

// GET /api/game/races — katta trassadagi eng tez 10 natija
router.get('/races', async (req, res) => {
  res.json(await RaceResult.find({ track: 2 }).sort({ time: 1 }).limit(10).select('name time place createdAt'));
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
