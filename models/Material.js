import mongoose from 'mongoose';

const MaterialSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true },
    // Number of pieces (safety eyes, rings...) or units of stuffing.
    quantity: { type: Number, required: true, min: 0 },
    // Price per piece/unit.
    price: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.Material || mongoose.model('Material', MaterialSchema);
