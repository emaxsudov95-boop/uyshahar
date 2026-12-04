import { Router } from 'express';
import Property, { PLOT_COUNT } from '../models/Property.js';
import Design from '../models/Design.js';
import { protect } from '../middleware/auth.js';

const router = Router();

const EDITABLE = [
  'title', 'description', 'kind', 'style', 'dealType', 'status', 'price', 'area', 'landArea',
  'bedrooms', 'bathrooms', 'floors', 'garage', 'pool', 'yearBuilt', 'plot', 'towerFloor',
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
  const items = await Property.find(q).sort(sorts[sort] || { plot: 1, towerFloor: -1 });
  res.json(items);
});

// GET /api/properties/plots — bo'sh uchastkalar
router.get('/plots', async (req, res) => {
  const used = (await Property.find({ plot: { $type: 'number' } }).select('plot')).map((p) => p.plot);
  const free = [];
  for (let i = 1; i <= PLOT_COUNT; i++) if (!used.includes(i)) free.push(i);
  res.json({ total: PLOT_COUNT, used: used.sort((a, b) => a - b), free });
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
    // oddiy foydalanuvchi faqat o'zi uchun uy qura oladi (sotuvga qo'yolmaydi)
    if (data.dealType !== 'own' || data.kind !== 'house') {
      return res.status(403).json({ message: "E'lon joylash uchun agent hisobi kerak. Siz o'zingiz uchun uy qura olasiz." });
    }
    const count = await Property.countDocuments({ owner: req.user._id, dealType: 'own' });
    if (count >= 3) return res.status(400).json({ message: "Ko'pi bilan 3 ta shaxsiy uy qurish mumkin" });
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
  const data = { kind: item.kind, plot: item.plot, towerFloor: item.towerFloor, ...pick(req.body || {}) };
  if (req.user.role === 'user') {
    // oddiy foydalanuvchi shaxsiy uyini sotuvdagi e'longa aylantira olmaydi
    Object.assign(data, { dealType: 'own', kind: 'house', price: 0 });
  }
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
  await item.deleteOne();
  await Design.deleteMany({ property: item._id });
  res.json({ ok: true });
});

export default router;
