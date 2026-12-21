import mongoose from 'mongoose';

const raceResultSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: String,
    time: { type: Number, required: true }, // soniya
    reward: Number,
    track: { type: Number, default: 1 }, // 2 — katta trassa (raqiblar bilan)
    place: Number, // nechanchi bo'lib keldi (raqiblar bilan poygada)
  },
  { timestamps: true }
);
raceResultSchema.index({ track: 1, time: 1 });

export default mongoose.model('RaceResult', raceResultSchema);
