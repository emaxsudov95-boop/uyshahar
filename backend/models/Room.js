import mongoose from 'mongoose';

// Do'stlar xonasi: ID (kod) bilan qo'shiladi, umumiy hamyonga pul yig'iladi
const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    name: { type: String, trim: true, maxlength: 40, default: "Do'stlar" },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        contributed: { type: Number, default: 0 },
      },
    ],
    fund: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('Room', roomSchema);
