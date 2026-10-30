import mongoose from 'mongoose';

const ExpenseSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      enum: ['Yarn', 'Material', 'Other'],
      default: 'Other',
    },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    purchasedAt: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, default: '' },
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
