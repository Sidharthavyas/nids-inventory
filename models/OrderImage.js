import mongoose from 'mongoose';

// A photo of an order (the product, a reference picture…). Kept in its own collection so the
// order list never carries image bytes; the order only stores the ids (Customer.images).
// Images are shrunk in the browser before upload, so each is usually 100–300 KB.
const OrderImageSchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], default: 'image/jpeg' },
    data: { type: Buffer, required: true },
    size: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.OrderImage || mongoose.model('OrderImage', OrderImageSchema);
