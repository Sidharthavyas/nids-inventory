import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { serverError } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

// GET → pending orders that have a due date or an aim-to-finish date. Just enough to
// build reminders; no money, phone or address.
export async function GET() {
  try {
    await connectDB();
    const orders = await Customer.find({
      status: 'Pending',
      $or: [{ dueDate: { $ne: null } }, { completionDate: { $ne: null } }],
    })
      .select('orderNumber name itemName status dueDate completionDate')
      .sort({ dueDate: 1 })
      .lean();
    return Response.json(orders);
  } catch (error) {
    return serverError(error, 'Could not load reminders.');
  }
}
