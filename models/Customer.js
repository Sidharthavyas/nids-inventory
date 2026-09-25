import mongoose from 'mongoose';

// One customer order, matching the columns of the order sheet.
const CustomerSchema = new mongoose.Schema(
  {
    orderDate: { type: Date, default: null },
    name: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    price: { type: Number, required: true, min: 0 },
    advancePaid: { type: Number, required: true, min: 0, default: 0 },
    deliveryCharge: { type: Number, min: 0, default: 0 },
    packaging: { type: Number, min: 0, default: 0 },
    // The date promised to the customer.
    dueDate: { type: Date, default: null },
    // Our own target to finish making it — set by us, usually before the due date.
    completionDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Pending', 'Completed', 'Delivered'],
      default: 'Pending',
    },
  },
  { timestamps: true }
);

export default mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
