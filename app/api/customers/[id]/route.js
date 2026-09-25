import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { fail, serverError, text } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';
import { CUSTOMER_STATUSES } from '@/lib/customers';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const customer = await Customer.findById(id).lean();
    if (!customer) return fail('That customer no longer exists.', 404);
    return Response.json(customer);
  } catch (error) {
    return serverError(error, 'Could not load this customer.');
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateCustomer(body);
    if (error) return fail(error);

    await connectDB();
    const customer = await Customer.findByIdAndUpdate(id, data, { new: true, runValidators: true });
    if (!customer) return fail('That customer no longer exists.', 404);
    return Response.json(customer);
  } catch (error) {
    return serverError(error, 'Could not update this customer. Please try again.');
  }
}

// Quick status change from the card, without resending the whole order.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const status = text(body.status);
    if (!CUSTOMER_STATUSES.includes(status)) return fail('Choose a valid status.');

    await connectDB();
    const customer = await Customer.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
    if (!customer) return fail('That customer no longer exists.', 404);
    return Response.json(customer);
  } catch (error) {
    return serverError(error, 'Could not update this customer. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const customer = await Customer.findByIdAndDelete(id);
    if (!customer) return fail('That customer no longer exists.', 404);
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this customer. Please try again.');
  }
}
