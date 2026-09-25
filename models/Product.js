import mongoose from 'mongoose';

// One yarn used in a product. A product can have several of these.
const ProductYarnSchema = new mongoose.Schema(
  {
    yarnId: { type: mongoose.Schema.Types.ObjectId, ref: 'Yarn', required: true },
    // Copied at save time so the product still reads well if the yarn is renamed.
    yarnName: { type: String, required: true },
    yarnType: { type: String, required: true },
    percentageUsed: { type: Number, required: true, min: 0, max: 100 },
    // The real grams taken out of stock. Stored so edit and delete can put back
    // exactly what was taken, instead of guessing from today's quantity.
    quantityUsed: { type: Number, required: true, min: 0 },
    cost: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

// One material used in a product (safety eyes, a ring, stuffing...).
const ProductMaterialSchema = new mongoose.Schema(
  {
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
    materialName: { type: String, required: true },
    unit: { type: String, default: 'pcs' },
    // 'amount' = a fixed number of pieces/grams/metres, 'percent' = a share of what was left.
    usageMode: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    percentageUsed: { type: Number, min: 0, max: 100, default: null },
    quantityUsed: { type: Number, required: true, min: 0 },
    cost: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const ProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    yarns: { type: [ProductYarnSchema], required: true },
    materials: { type: [ProductMaterialSchema], default: [] },
    yarnCost: { type: Number, required: true, min: 0 },
    materialCost: { type: Number, required: true, min: 0, default: 0 },
    totalCost: { type: Number, required: true, min: 0 },
    hours: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.Product || mongoose.model('Product', ProductSchema);