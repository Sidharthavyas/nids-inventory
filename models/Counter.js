import mongoose from 'mongoose';

// Atomic sequences, e.g. { _id: 'orderNumber', seq: 1042 }.
const CounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

export default mongoose.models.Counter || mongoose.model('Counter', CounterSchema);
