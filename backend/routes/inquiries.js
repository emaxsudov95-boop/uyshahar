import { Router } from 'express';
import Inquiry from '../models/Inquiry.js';
import Property from '../models/Property.js';
import { optionalAuth, protect, requireRole } from '../middleware/auth.js';

const router = Router();

// POST /api/inquiries — uyni ko'rishga yozilish (mehmonlar ham yuborishi mumkin)
router.post('/', optionalAuth, async (req, res) => {
  const { property, name, phone, message, date } = req.body || {};
  const target = property && (await Property.findById(property));
  if (!target) return res.status(404).json({ message: 'Uy topilmadi' });
  const inquiry = await Inquiry.create({
    property: target._id,
    user: req.user?._id,
    name: name || req.user?.name,
    phone: phone || req.user?.phone,
    message,
    date: date ? new Date(date) : undefined,
  });
  res.status(201).json(inquiry);
});

// GET /api/inquiries — admin hammasini, agent o'z uylariga kelganlarini, user o'zinikini ko'radi
router.get('/', protect, async (req, res) => {
  let q = { user: req.user._id };
  if (req.user.role === 'admin') q = {};
  if (req.user.role === 'agent') {
    const mine = await Property.find({ owner: req.user._id }).select('_id');
    q = { $or: [{ property: { $in: mine.map((p) => p._id) } }, { user: req.user._id }] };
  }
  const items = await Inquiry.find(q)
    .sort({ createdAt: -1 })
    .populate('property', 'title price dealType plot towerFloor kind');
  res.json(items);
});

// PATCH /api/inquiries/:id — holatini o'zgartirish
router.patch('/:id', protect, requireRole('agent', 'admin'), async (req, res) => {
  const { status } = req.body || {};
  if (!['new', 'contacted', 'closed'].includes(status)) {
    return res.status(400).json({ message: "Holat noto'g'ri" });
  }
  const inquiry = await Inquiry.findById(req.params.id).populate('property', 'owner');
  if (!inquiry) return res.status(404).json({ message: 'Ariza topilmadi' });
  const owns = inquiry.property?.owner && inquiry.property.owner.equals(req.user._id);
  if (req.user.role !== 'admin' && !owns) {
    return res.status(403).json({ message: "Bu arizani o'zgartira olmaysiz" });
  }
  inquiry.status = status;
  await inquiry.save();
  res.json(inquiry);
});

export default router;
