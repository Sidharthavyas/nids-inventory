import mongoose from 'mongoose';

const MaterialSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // The category, e.g. Safety eyes, Wire, Stuffing, or any category you create.
    type: { type: String, required: true, trim: true },
    // How it is measured: pieces, grams, metres or centimetres.
    unit: { type: String, enum: ['pcs', 'g', 'm', 'cm'], default: 'pcs' },
    // How much is left, in the unit above.
    quantity: { type: Number, required: true, min: 0 },
    // What you paid for packSize units — ₹250 for 500 g, ₹40 for 10 m, ₹8 for 1 piece.
    price: { type: Number, required: true, min: 0 },
    packSize: { type: Number, min: 0, default: 1 },
  },
  { timestamps: true }
);

export default mongoose.models.Material || mongoose.model('Material', MaterialSchema);
