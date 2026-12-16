import 'dotenv/config';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { ensureSeed } from './seed/seed.js';
import { startBots } from './game/bots.js';
import authRoutes from './routes/auth.js';
import propertyRoutes from './routes/properties.js';
import favoriteRoutes from './routes/favorites.js';
import inquiryRoutes from './routes/inquiries.js';
import statsRoutes from './routes/stats.js';
import designRoutes from './routes/designs.js';
import gameRoutes from './routes/game.js';
import http from 'node:http';
import { initRealtime } from './realtime.js';

const app = express();

// Saytning doimiy manzillari (o'z domeni) — Render'dagi CLIENT_URL o'zgartirilmasa ham ruxsat etiladi
const SITE_ORIGINS = ['https://senseycity.uz', 'https://www.senseycity.uz'];
const origins = [
  ...new Set(
    (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .concat(SITE_ORIGINS)
  ),
];

app.use(cors({ origin: origins, credentials: true }));
app.use(compression()); // 300+ mulk ro'yxati ~230 KB → gzip bilan ~30 KB (sekin internetda tez ochilsin)
app.use(express.json({ limit: '1mb' }));

// commit — Render'da qaysi versiya ishlayotganini ko'rish uchun (RENDER_GIT_COMMIT'ni Render o'zi beradi)
const COMMIT = (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7);
app.get('/api/health', (req, res) =>
  res.json({ ok: true, db: mongoose.connection.readyState === 1, commit: COMMIT, time: new Date().toISOString() })
);

// Baza ulanmagan bo'lsa so'rovlar osilib qolmasin — darhol 503 qaytaramiz
app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState === 1) return next();
  res.status(503).json({ message: "Ma'lumotlar bazasi hali ulanmagan. Birozdan so'ng qayta urinib ko'ring." });
});

app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/inquiries', inquiryRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/designs', designRoutes);
app.use('/api/game', gameRoutes);

app.use((req, res) => res.status(404).json({ message: 'Bunday manzil topilmadi' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: first?.message || "Ma'lumotlar noto'g'ri" });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: "Noto'g'ri ID" });
  if (err.code === 11000) return res.status(409).json({ message: 'Bu qiymat allaqachon band' });
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Server xatosi' });
});

const PORT = Number(process.env.PORT) || 5000;
const server = http.createServer(app);
initRealtime(server, origins); // do'stlar xonalari uchun real vaqt (socket.io)
server.listen(PORT, () => console.log(`🚀 API ishga tushdi: http://localhost:${PORT}`));

// MongoDB'ga ulanish: muvaffaqiyatsiz bo'lsa har 15 soniyada qayta urinadi
async function connectWithRetry() {
  // .env o'zgargan bo'lsa (masalan, parol tuzatilsa) — serverni qayta ishga tushirmasdan yangisini olamiz
  dotenv.config({ override: true, quiet: true });
  try {
    await connectDB();
    await ensureSeed();
    await startBots(); // uy sotib oladigan botlar
  } catch (err) {
    console.error(`❌ MongoDB'ga ulanib bo'lmadi: ${err.message}`);
    if (/auth/i.test(err.message)) {
      console.error("   Foydalanuvchi nomi yoki parol noto'g'ri: Atlas → Database Access → Database Users'ni tekshiring");
      console.error('   va backend/.env dagi MONGO_URI ni tuzating.');
    } else if (/whitelist|could not connect|ENOTFOUND|timed out/i.test(err.message)) {
      console.error("   Atlas → Network Access bo'limida joriy IP manzilingizni ruxsat ro'yxatiga qo'shing.");
    }
    console.error("   15 soniyadan so'ng qayta urinaman...");
    setTimeout(connectWithRetry, 15000);
  }
}
// Ushlanmagan xatolar jarayonni to'xtatmasin, logda ko'rinsin
process.on('unhandledRejection', (e) => console.error('Ushlanmagan xato:', e));
mongoose.connection.on('error', (e) => console.error('MongoDB xatosi:', e.message));

connectWithRetry();
