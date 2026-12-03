import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI .env faylida topilmadi');
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log(`✅ MongoDB ulandi: ${conn.connection.host} / ${conn.connection.name}`);
  return conn;
}
