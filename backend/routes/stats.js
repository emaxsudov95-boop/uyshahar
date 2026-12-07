import { Router } from 'express';
import Property from '../models/Property.js';
import User from '../models/User.js';
import Inquiry from '../models/Inquiry.js';

const router = Router();

// GET /api/stats — bosh sahifa uchun umumiy raqamlar
router.get('/', async (req, res) => {
  const [total, available, sold, users, inquiries, avg] = await Promise.all([
    Property.countDocuments(),
    Property.countDocuments({ status: 'available' }),
    Property.countDocuments({ status: 'sold' }),
    User.countDocuments({ role: { $ne: 'bot' } }),
    Inquiry.countDocuments(),
    Property.aggregate([{ $match: { dealType: 'sale' } }, { $group: { _id: null, price: { $avg: '$price' } } }]),
  ]);
  res.json({ total, available, sold, users, inquiries, avgPrice: Math.round(avg[0]?.price || 0) });
});

export default router;
