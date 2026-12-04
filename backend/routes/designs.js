import { Router } from 'express';
import Design from '../models/Design.js';
import Property from '../models/Property.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// GET /api/designs/:propertyId — joriy foydalanuvchining shu uydagi mebel joylashuvi
router.get('/:propertyId', protect, async (req, res) => {
  const design = await Design.findOne({ user: req.user._id, property: req.params.propertyId });
  res.json(design || { items: [], hideDefault: false });
});

// PUT /api/designs/:propertyId — saqlash (yaratish yoki yangilash)
router.put('/:propertyId', protect, async (req, res) => {
  const property = await Property.findById(req.params.propertyId).select('_id');
  if (!property) return res.status(404).json({ message: 'Uy topilmadi' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const clean = items.slice(0, 200).map((it) => ({
    type: String(it.type).slice(0, 40),
    x: Number(it.x) || 0,
    z: Number(it.z) || 0,
    y: Number(it.y) || 0,
    ry: Number(it.ry) || 0,
    floor: it.floor === 1 ? 1 : 0,
  }));
  const design = await Design.findOneAndUpdate(
    { user: req.user._id, property: property._id },
    { items: clean, hideDefault: !!req.body?.hideDefault },
    { upsert: true, new: true, runValidators: true }
  );
  res.json(design);
});

export default router;
