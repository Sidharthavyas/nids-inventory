import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { fail, serverError } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const customers = await Customer.find().sort({ dueDate: 1, createdAt: -1 }).lean();
    return Response.json(customers);
  } catch (error) {
    return serverError(error, 'Could not load customers. Check your database connection and try again.');
  }
}

// Send one order, or { rows: [...] } to import many from a pasted sheet.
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
        docs.push(data);
      }

      await connectDB();
      const saved = await Customer.insertMany(docs);
      return Response.json({ imported: saved.length }, { status: 201 });
    }

    const { error, data } = validateCustomer(body);
    if (error) return fail(error);

    await connectDB();
    const customer = await Customer.create(data);
    return Response.json(customer, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this customer. Please try again.');
  }
}
