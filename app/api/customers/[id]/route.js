import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import OrderImage from '@/models/OrderImage';
import { fail, serverError, text, toNumber, round2, money } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';
import { CUSTOMER_STATUSES, orderTotal, amountReceived, indiaTodayISO, dateFromISO } from '@/lib/customers';
import { syncOrderCalendarInline, removeDeletedOrderEvent } from '@/lib/calendarSync';
import { withLinkedProducts } from '@/lib/linkProducts';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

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

// Delivered → keep the date given, else the one already stored, else today. Any other status → no date.
function deliveryDateFor(status, given, existing) {
  if (status !== 'Delivered') return null;
  return given || existing || dateFromISO(indiaTodayISO());
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateCustomer(body);
    if (error) return fail(error);

    await connectDB();
    const existing = await Customer.findById(id).select('deliveryDate').lean();
    if (!existing) return fail('That customer no longer exists.', 404);
    data.deliveryDate = deliveryDateFor(data.status, data.deliveryDate, existing.deliveryDate);

    const customer = await Customer.findByIdAndUpdate(id, await withLinkedProducts(data), { new: true, runValidators: true });
    if (!customer) return fail('That customer no longer exists.', 404);
    const calendar = await syncOrderCalendarInline(customer.toObject());
    return Response.json({ ...customer.toObject(), calendar });
  } catch (error) {
    return serverError(error, 'Could not update this customer. Please try again.');
  }
}

/**
 * Quick changes from a card, without resending the whole order. Any of:
 *   { status: 'Delivered' }   change the status (Delivered also records today as the delivery date)
 *   { addPayment: 500 }       add money received now
 *   { paidInFull: true }      mark price + delivery as fully received
 */
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const changes = {};

    if (body.status !== undefined) {
      const status = text(body.status);
      if (!CUSTOMER_STATUSES.includes(status)) return fail('Choose a valid status.');
      changes.status = status;
    }

    const wantsPayment = body.addPayment !== undefined || body.paidInFull === true;
    if (!wantsPayment && !changes.status) return fail('Nothing to update.');

    await connectDB();
    const customer = await Customer.findById(id);
    if (!customer) return fail('That customer no longer exists.', 404);

    if (changes.status) {
      changes.deliveryDate = deliveryDateFor(changes.status, null, customer.deliveryDate);
    }

    if (wantsPayment) {
      const total = orderTotal(customer);
      const received = amountReceived(customer);
      let paid = received;

      if (body.paidInFull === true) {
        paid = total;
      } else {
        const add = toNumber(body.addPayment);
        if (Number.isNaN(add) || add <= 0) return fail('Enter the amount received (more than 0).');
        paid = round2(received + add);
        if (paid > total) {
          return fail('That is more than the ' + money(total - received) + ' still pending.');
        }
      }
      changes.advancePaid = round2(paid);
    }

    Object.assign(customer, changes);
    await customer.save();
    const calendar = await syncOrderCalendarInline(customer.toObject());
    return Response.json({ ...customer.toObject(), calendar });
  } catch (error) {
    return serverError(error, 'Could not update this customer. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const customer = await Customer.findByIdAndDelete(id).lean();
    if (!customer) return fail('That customer no longer exists.', 404);
    await OrderImage.deleteMany({ customerId: customer._id });
    // Best effort; if this fails, "Sync now" removes the leftover event.
    const calendar = await removeDeletedOrderEvent(customer);
    return Response.json({ ok: true, calendar });
  } catch (error) {
    return serverError(error, 'Could not delete this customer. Please try again.');
  }
}
