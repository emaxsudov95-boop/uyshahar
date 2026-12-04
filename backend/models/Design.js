import mongoose from 'mongoose';

// Foydalanuvchining uy ichidagi mebel joylashuvi (har bir foydalanuvchi + uy uchun bitta)
const itemSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, maxlength: 40 },
    x: { type: Number, required: true },
    z: { type: Number, required: true },
    y: { type: Number, default: 0 },
    ry: { type: Number, default: 0 },
    floor: { type: Number, default: 0, min: 0, max: 1 },
  },
  { _id: false }
);

const designSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    items: { type: [itemSchema], validate: [(v) => v.length <= 200, "Ko'pi bilan 200 ta buyum"] },
    hideDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

designSchema.index({ user: 1, property: 1 }, { unique: true });

export default mongoose.model('Design', designSchema);
