import { Router } from 'express';
import Property from '../models/Property.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// GET /api/favorites — sevimli uylar
router.get('/', protect, async (req, res) => {
  await req.user.populate('favorites');
  res.json(req.user.favorites.filter(Boolean));
});

// POST /api/favorites/:id — qo'shish / olib tashlash
router.post('/:id', protect, async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) return res.status(404).json({ message: 'Uy topilmadi' });

  const idx = req.user.favorites.findIndex((f) => f.equals(property._id));
  const added = idx === -1;
  if (added) req.user.favorites.push(property._id);
  else req.user.favorites.splice(idx, 1);
  await req.user.save();
  res.json({ added, favorites: req.user.favorites });
});

export default router;
