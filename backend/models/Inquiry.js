import mongoose from 'mongoose';

const inquirySchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: [true, 'Ism kiritilishi shart'], trim: true, maxlength: 60 },
    phone: { type: String, required: [true, 'Telefon kiritilishi shart'], trim: true, maxlength: 30 },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    date: { type: Date },
    status: { type: String, enum: ['new', 'contacted', 'closed'], default: 'new' },
  },
  { timestamps: true }
);

export default mongoose.model('Inquiry', inquirySchema);
