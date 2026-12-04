import mongoose from 'mongoose';

const raceResultSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: String,
    time: { type: Number, required: true }, // soniya
    reward: Number,
  },
  { timestamps: true }
);
raceResultSchema.index({ time: 1 });

export default mongoose.model('RaceResult', raceResultSchema);
