import mongoose from 'mongoose';

// Oddiy kalit-qiymat sozlamalar (masalan, boshlang'ich ma'lumotlar versiyasi)
const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed },
});

export default mongoose.model('Setting', settingSchema);
