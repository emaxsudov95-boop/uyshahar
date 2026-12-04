import { Router } from 'express';
import Property, { allPlots } from '../models/Property.js';
import Design from '../models/Design.js';
import { protect } from '../middleware/auth.js';

const router = Router();

const EDITABLE = [
  'title', 'description', 'kind', 'style', 'dealType', 'status', 'price', 'area', 'landArea',
  'bedrooms', 'bathrooms', 'floors', 'garage', 'pool', 'yearBuilt', 'plot', 'towerFloor', 'slot', 'levels',
  'district', 'address', 'features', 'accent', 'agent',
];

function pick(body) {
  const out = {};
  for (const key of EDITABLE) if (body[key] !== undefined) out[key] = body[key];
  return out;
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/properties — filtrlar bilan ro'yxat
router.get('/', async (req, res) => {
  const { kind, style, dealType, status, minPrice, maxPrice, bedrooms, pool, search, sort } = req.query;
  const q = {};
  if (kind) q.kind = kind;
  if (style) q.style = style;
  if (dealType) q.dealType = dealType;
  if (status) q.status = status;
  if (pool === 'true') q.pool = true;
  if (bedrooms) q.bedrooms = { $gte: Number(bedrooms) };
  if (minPrice || maxPrice) {
    q.price = {};
    if (minPrice) q.price.$gte = Number(minPrice);
    if (maxPrice) q.price.$lte = Number(maxPrice);
  }
  if (search) {
    const rx = new RegExp(escapeRegex(String(search).slice(0, 60)), 'i');
    q.$or = [{ title: rx }, { district: rx }, { address: rx }];
  }
  const sorts = {
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    area_desc: { area: -1 },
    popular: { views: -1 },
    newest: { createdAt: -1 },
  };
  const items = await Property.find(q)
    .sort(sorts[sort] || { plot: 1, slot: 1, towerFloor: -1 })
    .select('-__v -updatedAt')
    .lean();
  res.json(items);
});

// GET /api/properties/plots — bo'sh uchastkalar
router.get('/plots', async (req, res) => {
  const used = (await Property.find({ plot: { $type: 'number' } }).select('plot')).map((p) => p.plot);
  const all = allPlots();
  const free = all.filter((n) => !used.includes(n));
  res.json({ total: all.length, used: used.sort((a, b) => a - b), free });
});

// GET /api/properties/mine — agentning o'z e'lonlari
router.get('/mine', protect, async (req, res) => {
  const q = req.user.role === 'admin' ? {} : { owner: req.user._id };
  res.json(await Property.find(q).sort({ createdAt: -1 }));
});

// GET /api/properties/:id
router.get('/:id', async (req, res) => {
  const item = await Property.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } }, { new: true });
  if (!item) return res.status(404).json({ message: 'Uy topilmadi' });
  res.json(item);
});

async function validatePlacement(data, currentId) {
  if (data.kind === 'building') {
    data.plot = undefined;
    if (!data.slot) return 'Bino uchun joy raqamini kiriting';
    const taken = await Property.findOne({ kind: 'building', slot: data.slot, _id: { $ne: currentId } });
    return taken ? `${data.slot}-joy band` : null;
  }
  if (data.kind === 'apartment') {
    data.plot = undefined;
    if (!data.towerFloor) return 'Kvartira uchun qavat raqamini kiriting';
    return null;
  }
  if (!data.plot) return 'Uy uchun shahar uchastkasini tanlang';
  const taken = await Property.findOne({ plot: data.plot, _id: { $ne: currentId } });
  if (taken) return `${data.plot}-uchastka band`;
  return null;
}

// POST /api/properties — yangi e'lon (agent/admin) yoki shaxsiy uy qurish (har qanday foydalanuvchi)
router.post('/', protect, async (req, res) => {
  const data = pick(req.body || {});
  data.kind = data.kind || 'house';
  const isAgent = req.user.role === 'agent' || req.user.role === 'admin';
  if (!isAgent) {
    // oddiy foydalanuvchi uyni faqat o'yin orqali (pul to'lab) quradi: POST /api/game/build
    return res.status(403).json({ message: "Uy qurish uchun «Uy qurish» rejimidan foydalaning (qurilish pullik)." });
  }
  if (data.dealType === 'own') {
    data.price = 0;
    data.status = 'available';
    data.kind = 'house';
  }
  if (data.kind === 'apartment') data.style = 'tower';
  const err = await validatePlacement(data);
  if (err) return res.status(400).json({ message: err });
  data.owner = req.user._id;
  if (!data.agent) data.agent = { name: req.user.name, phone: req.user.phone || '+998 90 000 00 00' };
  const item = await Property.create(data);
  res.status(201).json(item);
});

async function loadOwned(req, res) {
  const item = await Property.findById(req.params.id);
  if (!item) {
    res.status(404).json({ message: 'Uy topilmadi' });
    return null;
  }
  const isOwner = item.owner && item.owner.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    res.status(403).json({ message: "Bu e'lonni faqat egasi yoki admin o'zgartira oladi" });
    return null;
  }
  return item;
}

// PUT /api/properties/:id
router.put('/:id', protect, async (req, res) => {
  const item = await loadOwned(req, res);
  if (!item) return;
  if (req.user.role === 'user') {
    // oddiy foydalanuvchi faqat nom va tavsifni o'zgartiradi (narx/o'lcham — faqat o'yin API orqali)
    const b = req.body || {};
    if (b.title !== undefined) item.title = String(b.title).slice(0, 60);
    if (b.description !== undefined) item.description = String(b.description).slice(0, 2000);
    await item.save();
    return res.json(item);
  }
  const data = { kind: item.kind, plot: item.plot, towerFloor: item.towerFloor, slot: item.slot, ...pick(req.body || {}) };
  const err = await validatePlacement(data, item._id);
  if (err) return res.status(400).json({ message: err });
  Object.assign(item, data);
  await item.save();
  res.json(item);
});

// DELETE /api/properties/:id
router.delete('/:id', protect, async (req, res) => {
  const item = await loadOwned(req, res);
  if (!item) return;
  // do'stlar bilan birga olingan mulkni bir kishi o'chirib yubormasin
  if (req.user.role !== 'admin' && (item.holders || []).some((h) => h.user && !h.user.equals(req.user._id))) {
    return res.status(403).json({ message: "Bu mulk do'stlaringiz bilan umumiy — uni o'chirib bo'lmaydi, sotish mumkin" });
  }
  await item.deleteOne();
  await Design.deleteMany({ property: item._id });
  res.json({ ok: true });
});

export default router;
