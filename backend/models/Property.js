import mongoose from 'mongoose';

// 1–38 — markaz va ikkinchi halqa, 39–70 — Chinorli va Yangiobod mahallalari
export const PLOT_COUNT = 70;
// Qishloq uchastkalari ko'prikning narigi tomonida: 101–124, kengaytirilgan qishloq — 125–140, g'arbiy ko'cha — 141–148, bozor yonidagi ko'cha — 149–156
export const VILLAGE_PLOTS = { from: 101, to: 156 };
export const isValidPlot = (n) => (n >= 1 && n <= PLOT_COUNT) || (n >= VILLAGE_PLOTS.from && n <= VILLAGE_PLOTS.to);
export const allPlots = () => [
  ...Array.from({ length: PLOT_COUNT }, (_, i) => i + 1),
  ...Array.from({ length: VILLAGE_PLOTS.to - VILLAGE_PLOTS.from + 1 }, (_, i) => VILLAGE_PLOTS.from + i),
];

const propertySchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Sarlavha kiritilishi shart'], trim: true, maxlength: 90 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    // building — biznes markazidagi butun osmono'par bino
    kind: { type: String, enum: ['house', 'apartment', 'building'], default: 'house' },
    style: {
      type: String,
      enum: ['modern', 'classic', 'dark', 'mediterranean', 'tower'],
      default: 'modern',
    },
    // own — foydalanuvchi o'zi qurgan shaxsiy uy (sotilmaydi)
    dealType: { type: String, enum: ['sale', 'rent', 'own'], default: 'sale' },
    status: { type: String, enum: ['available', 'reserved', 'sold'], default: 'available' },
    price: { type: Number, required: [true, 'Narx kiritilishi shart'], min: 0 },
    area: { type: Number, required: true, min: 20 },
    landArea: { type: Number, default: 0 },
    bedrooms: { type: Number, min: 1, max: 6, default: 3 },
    bathrooms: { type: Number, min: 1, max: 5, default: 2 },
    floors: { type: Number, min: 1, max: 2, default: 1 },
    garage: { type: Number, min: 0, max: 2, default: 1 },
    pool: { type: Boolean, default: false },
    yearBuilt: { type: Number, default: 2024 },
    plot: { type: Number, validate: { validator: (v) => v == null || isValidPlot(v), message: "Uchastka raqami noto'g'ri" } },
    towerFloor: { type: Number, min: 1, max: 80 },
    // osmono'par bino raqami (yo'q — Sensey Tower; 1–6 biznes markaz; 7 — Markaz Tower)
    slot: { type: Number, min: 1, max: 12 },
    levels: { type: Number, min: 1, max: 80 }, // bino qavatlari soni
    // O'yin: kim egalik qiladi (bir nechta do'st ulush bilan) va qanchaga olingan
    holders: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        share: { type: Number, min: 0, max: 1 },
      },
    ],
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' },
    paidPrice: { type: Number, default: 0 },
    buildCost: { type: Number, default: 0 },
    boughtAt: { type: Date },
    listedAt: { type: Date }, // egasi bozorga qo'ygan vaqt (botlar narxni shunga qarab tushiradi)
    district: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    features: [{ type: String, trim: true }],
    accent: { type: String, default: '#c8a97e' },
    agent: {
      name: { type: String, default: 'UyShahar agentligi' },
      phone: { type: String, default: '+998 90 000 00 00' },
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    views: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Shahardagi har bir yer uchastkasida faqat bitta uy bo'lishi mumkin
propertySchema.index({ plot: 1 }, { unique: true, partialFilterExpression: { plot: { $type: 'number' } } });
propertySchema.index({ price: 1 });

export default mongoose.model('Property', propertySchema);
