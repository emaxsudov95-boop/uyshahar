import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { ensureSeed } from './seed.js';

const reset = process.argv.includes('--reset');

try {
  await connectDB();
  await ensureSeed({ reset });
  console.log('✅ Tayyor');
} catch (err) {
  console.error('❌', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
