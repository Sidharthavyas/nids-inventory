import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { fail, serverError } from '@/lib/helpers';
import { syncOrderCalendar } from '@/lib/calendarSync';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Retry the Google Calendar sync for one order (the "Retry" button on a card).
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const customer = await Customer.findById(id).lean();
    if (!customer) return fail('That customer no longer exists.', 404);

    const calendar = await syncOrderCalendar(customer, { force: true });
    if (calendar.status === 'disabled') return fail(calendar.error || 'Google Calendar is not set up.', 409);
    const fresh = await Customer.findById(id).lean();
    return Response.json({ ...fresh, calendar });
  } catch (error) {
    return serverError(error, 'Could not sync this order with Google Calendar.');
  }
}
