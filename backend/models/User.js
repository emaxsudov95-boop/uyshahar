import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Ism kiritilishi shart'], trim: true, maxlength: 60 },
    email: {
      type: String,
      required: [true, 'Email kiritilishi shart'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Email noto'g'ri"],
    },
    phone: { type: String, trim: true, default: '' },
    password: {
      type: String,
      required: [true, 'Parol kiritilishi shart'],
      minlength: [6, "Parol kamida 6 ta belgidan iborat bo'lsin"],
      select: false,
    },
    // bot — server boshqaradigan o'yinchi (uy oladi va sotadi; tizimga kirib bo'lmaydi)
    role: { type: String, enum: ['user', 'agent', 'admin', 'bot'], default: 'user' },
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Property' }],
    // O'yin iqtisodi: har bir o'yinchi $100,000 bilan boshlaydi
    balance: { type: Number, default: 100000, min: 0 },
    earned: { type: Number, default: 0 },
    lastWorkAt: { type: Date },
    lastRaceAt: { type: Date },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
    // Muzlatkich (oziq-ovqat va tayyor taomlar soni), kiyim shkafi va kiyib yurgan kiyim
    inventory: { type: Map, of: Number, default: {} },
    wardrobe: { type: [String], default: [] },
    outfit: { type: String, default: '' },
    boats: { type: [String], default: [] }, // sotib olingan qayiqlar (rules.js → BOATS)
    fedUntil: { type: Date },
    // jarimalar: oxirgi jarima vaqti (takroriy so'rovlardan himoya) va jami to'langan
    lastFineAt: { type: Date },
    finesPaid: { type: Number, default: 0 },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.__v;
  return obj;
};

export default mongoose.model('User', userSchema);
