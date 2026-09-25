import mongoose from 'mongoose';

const OngoingYarnSchema = new mongoose.Schema(
  {
    yarnId: { type: mongoose.Schema.Types.ObjectId, ref: 'Yarn', required: true },
    yarnName: { type: String, required: true },
    yarnType: { type: String, required: true },
    percentageUsed: { type: Number, required: true, min: 0, max: 100 },
    quantityUsed: { type: Number, required: true, min: 0 },
    cost: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OngoingMaterialSchema = new mongoose.Schema(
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

const OngoingUpdateSchema = new mongoose.Schema(
  {
    note: { type: String, required: true, trim: true },
    status: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const OngoingSchema = new mongoose.Schema(
  {
    customerName: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    status: {
      type: String,
      required: true,
      enum: ['Making', 'Waiting', 'Ready'],
      default: 'Making',
    },
    orderAmount: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, required: true, min: 0, default: 0 },
    hours: { type: Number, required: true, min: 0, default: 0 },
    yarns: { type: [OngoingYarnSchema], default: [] },
    materials: { type: [OngoingMaterialSchema], default: [] },
    yarnCost: { type: Number, required: true, min: 0, default: 0 },
    materialCost: { type: Number, required: true, min: 0, default: 0 },
    totalCost: { type: Number, required: true, min: 0, default: 0 },
    updates: { type: [OngoingUpdateSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.models.Ongoing || mongoose.model('Ongoing', OngoingSchema);
