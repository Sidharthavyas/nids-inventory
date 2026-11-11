import mongoose from 'mongoose';

// One thing bought in a purchase, e.g. "Safety eyes 12 mm" × 50 at ₹2 each.
// `type` is a free-text kind you can create on the spot (Safety eyes, Bouquet wrapping sheet…).
const ExpenseItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, trim: true, default: '' },
    quantity: { type: Number, min: 0, default: 1 },
    unit: { type: String, trim: true, default: 'pcs' },
    unitPrice: { type: Number, min: 0, default: 0 },
    amount: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const ExpenseSchema = new mongoose.Schema(
  {
    // Yarn, Material, Packaging, Shipping, Other — or any category you create.
    category: { type: String, required: true, trim: true, default: 'Other' },
    description: { type: String, required: true, trim: true },
    // Always the total. When items are listed, it is the sum of their amounts.
    amount: { type: Number, required: true, min: 0 },
    purchasedAt: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, default: '' },
    shop: { type: String, trim: true, default: '' },
    items: { type: [ExpenseItemSchema], default: [] },
    sourceType: {
      type: String,
      enum: ['manual', 'yarn', 'material'],
      default: 'manual',
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

ExpenseSchema.index({ purchasedAt: 1 });

export default mongoose.models.Expense || mongoose.model('Expense', ExpenseSchema);
