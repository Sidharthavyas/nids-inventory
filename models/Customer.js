import mongoose from 'mongoose';

// Sync state for the order's Google Calendar "due" event. Written only by lib/calendarSync.js.
const CalendarSyncSchema = new mongoose.Schema(
  {
    // synced  → the event exists and matches the order
    // removed → the order no longer needs an event and it was deleted
    // none    → the order never needed an event (e.g. no due date)
    // failed  → the last attempt failed; retried by "Sync now" / the daily cron
    status: { type: String, enum: ['synced', 'removed', 'none', 'failed'], default: undefined },
    calendarId: { type: String, default: '' },
    // Fingerprint of the event last written, so re-running sync on an unchanged order makes no API call.
    hash: { type: String, default: '' },
    error: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    syncedAt: { type: Date, default: null },
    lastAttemptAt: { type: Date, default: null },
  },
  { _id: false }
);

// A finished piece from the Products page that went into this order. Name and cost are
// copied when linked, so the order still reads well if the product is later deleted.
const LinkedProductSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, default: '' },
    cost: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

// One customer order, matching the columns of the order sheet.
const CustomerSchema = new mongoose.Schema(
  {
    // Human-friendly order number, shown as NID-1042. Assigned on create (see lib/orderNumbers.js).
    orderNumber: { type: Number },
    orderDate: { type: Date, default: null },
    name: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    price: { type: Number, required: true, min: 0 },
    // Total received so far (the advance plus anything collected later). Name kept for older orders.
    advancePaid: { type: Number, required: true, min: 0, default: 0 },
    deliveryCharge: { type: Number, min: 0, default: 0 },
    packaging: { type: Number, min: 0, default: 0 },
    // How the remaining balance is collected. Separate from payment status, which is derived
    // from the amounts (see paymentStatus in lib/customers.js).
    paymentMode: { type: String, enum: ['PREPAID', 'COD'], default: 'PREPAID' },
    // Our internal deadline to finish making the order. Drives the Google Calendar event.
    dueDate: { type: Date, default: null },
    // Optional earlier target we aim for, before the due date.
    completionDate: { type: Date, default: null },
    // When the order was actually delivered. Only set while status is Delivered.
    deliveryDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Pending', 'Completed', 'Delivered', 'Cancelled'],
      default: 'Pending',
    },
    // Who made it, when another crocheter made it for us. All optional.
    crocheter: { type: String, trim: true, default: '' },
    crocheterPhone: { type: String, trim: true, default: '' },
    crocheterAddress: { type: String, trim: true, default: '' },
    // What we pay them for this order. Counts as a cost, like shipping and packaging.
    crocheterPay: { type: Number, min: 0, default: 0 },
    // Photos of this order, oldest first. The bytes live in OrderImage; see /api/images/:id.
    images: {
      type: [{ _id: { type: mongoose.Schema.Types.ObjectId, required: true }, width: Number, height: Number }],
      default: [],
    },
    // Made pieces (from Products) that this order used. Their cost gives the order's margin.
    products: { type: [LinkedProductSchema], default: [] },
    // Id of the live Google Calendar event for this order, or null when there is none.
    googleCalendarEventId: { type: String, default: null },
    calendarSync: { type: CalendarSyncSchema, default: undefined },
  },
  { timestamps: true }
);

CustomerSchema.index(
  { orderNumber: 1 },
  { unique: true, partialFilterExpression: { orderNumber: { $type: 'number' } } }
);

// Monthly stats look orders up by date.
CustomerSchema.index({ orderDate: 1 });

export default mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
