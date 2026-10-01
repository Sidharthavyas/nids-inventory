import mongoose from 'mongoose';

const YarnSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    // Your own grouping, e.g. Chunky, Baby, Bouquet yarn. Optional; older yarn has none.
    category: { type: String, trim: true, default: '' },
    // Weight of one ball/skein in grams — used to work out the price per gram.
    weight: { type: Number, required: true, min: 1, default: 100 },
    // Price of one ball/skein.
    price: { type: Number, required: true, min: 0 },
    // Grams currently left in the basket. This is what products deduct from.
    quantity: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.Yarn || mongoose.model('Yarn', YarnSchema);
