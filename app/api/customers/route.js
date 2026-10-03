import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { fail, serverError } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';
import { indiaTodayISO, dateFromISO } from '@/lib/customers';
import { nextOrderNumbers } from '@/lib/orderNumbers';
import { syncOrderCalendarInline, syncOrdersCalendar } from '@/lib/calendarSync';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET() {
  try {
    await connectDB();
    const customers = await Customer.find().sort({ dueDate: 1, createdAt: -1 }).lean();
    return Response.json(customers);
  } catch (error) {
    return serverError(error, 'Could not load customers. Check your database connection and try again.');
  }
}

// A Delivered order always gets a delivery date; default to today (India).
function withDeliveryDate(data) {
  if (data.status === 'Delivered' && !data.deliveryDate) {
    return { ...data, deliveryDate: dateFromISO(indiaTodayISO()) };
  }
  return data;
}

// Send one order, or { rows: [...] } to import many from a pasted sheet.
// The order is saved first; Google Calendar is synced after and can never block the save.
export async function POST(request) {
  try {
    const body = await request.json();

    if (Array.isArray(body.rows)) {
      if (body.rows.length === 0) return fail('There are no rows to import.');
      if (body.rows.length > 500) return fail('Import at most 500 rows at a time.');

      const docs = [];
      for (let i = 0; i < body.rows.length; i += 1) {
        const { error, data } = validateCustomer(body.rows[i]);
        if (error) return fail('Row ' + (i + 1) + ': ' + error);
        docs.push(withDeliveryDate(data));
      }

      await connectDB();
      const numbers = await nextOrderNumbers(docs.length);
      const saved = await Customer.insertMany(docs.map((doc, i) => ({ ...doc, orderNumber: numbers[i] })));
      const calendar = await syncOrdersCalendar(saved.map((doc) => doc.toObject()));
      return Response.json({ imported: saved.length, calendar }, { status: 201 });
    }

    const { error, data } = validateCustomer(body);
    if (error) return fail(error);

    await connectDB();
    const [orderNumber] = await nextOrderNumbers(1);
    const customer = await Customer.create({ ...withDeliveryDate(data), orderNumber });
    const calendar = await syncOrderCalendarInline(customer.toObject());
    return Response.json({ ...customer.toObject(), calendar }, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this customer. Please try again.');
  }
}
