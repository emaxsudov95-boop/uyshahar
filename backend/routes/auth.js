import { Router } from 'express';
import User from '../models/User.js';
import { protect, signToken } from '../middleware/auth.js';

const router = Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password, phone, role } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Ism, email va parol kiritilishi shart' });
  }
  const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (exists) return res.status(409).json({ message: "Bu email bilan allaqachon ro'yxatdan o'tilgan" });

  // Faqat oddiy foydalanuvchi yoki agent sifatida ro'yxatdan o'tish mumkin
  const safeRole = role === 'agent' ? 'agent' : 'user';
  const user = await User.create({ name, email, password, phone, role: safeRole });
  res.status(201).json({ token: signToken(user), user });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ message: 'Email va parolni kiriting' });

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  if (!user || user.role === 'bot' || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: "Email yoki parol noto'g'ri" });
  }
  res.json({ token: signToken(user), user });
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/auth/me
router.put('/me', protect, async (req, res) => {
  const { name, phone } = req.body || {};
  if (name !== undefined) req.user.name = name;
  if (phone !== undefined) req.user.phone = phone;
  await req.user.save();
  res.json({ user: req.user });
});

export default router;
