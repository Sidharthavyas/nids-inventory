import mongoose from 'mongoose';

const ProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    yarnId: { type: mongoose.Schema.Types.ObjectId, ref: 'Yarn', required: true },
    // Copied at save time so the product list still reads well if the yarn is renamed.
    yarnName: { type: String, required: true },
    yarnType: { type: String, required: true },
    yarnPercentageUsed: { type: Number, required: true, min: 0, max: 100 },
    // The real grams taken out of inventory. Stored so edit/delete can put them back
    // exactly, instead of guessing from the current yarn quantity.
    yarnQuantityUsed: { type: Number, required: true, min: 0 },
    yarnCost: { type: Number, required: true, min: 0 },
    hours: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.Product || mongoose.model('Product', ProductSchema);
