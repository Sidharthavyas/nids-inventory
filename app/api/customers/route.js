import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import { fail, serverError, text } from '@/lib/helpers';
import { validateCustomer } from '@/lib/validation';
import { CUSTOMER_STATUSES, indiaTodayISO, dateFromISO, orderTotal } from '@/lib/customers';
import { nextOrderNumbers } from '@/lib/orderNumbers';
import { syncOrderCalendarInline, syncOrdersCalendar } from '@/lib/calendarSync';
import { withLinkedProducts } from '@/lib/linkProducts';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET() {
  try {
    await connectDB();
    const customers = await Customer.find().sort({ orderDate: -1, createdAt: -1 }).lean();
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

// Imported (often old) orders: a missing delivery date falls back to the order date, or stays
// empty — never today, so back-filled history is not stamped with the day it was imported.
function withImportedDeliveryDate(data) {
  if (data.status === 'Delivered' && !data.deliveryDate) {
    return { ...data, deliveryDate: data.orderDate || null };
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
        docs.push(withImportedDeliveryDate(data));
      }

      await connectDB();
      for (let i = 0; i < docs.length; i += 1) docs[i] = await withLinkedProducts(docs[i]);
      const numbers = await nextOrderNumbers(docs.length);
      const saved = await Customer.insertMany(docs.map((doc, i) => ({ ...doc, orderNumber: numbers[i] })));
      const calendar = await syncOrdersCalendar(saved.map((doc) => doc.toObject()));
      return Response.json({ imported: saved.length, calendar }, { status: 201 });
    }

    const { error, data } = validateCustomer(body);
    if (error) return fail(error);

    await connectDB();
    const [orderNumber] = await nextOrderNumbers(1);
    const customer = await Customer.create({ ...(await withLinkedProducts(withDeliveryDate(data))), orderNumber });
    const calendar = await syncOrderCalendarInline(customer.toObject());
    return Response.json({ ...customer.toObject(), calendar }, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this customer. Please try again.');
  }
}

/**
 * Change many orders at once:
 *   { ids: [...], status: 'Delivered', oldOrders: true }   change the status
 *   { ids: [...], name: 'Dhruv' }                          rename, e.g. to merge two spellings of one person
 *   { ids: [...], paidInFull: true }                       mark price + delivery as fully received
 * Delivered keeps a stored delivery date; otherwise it uses today, or for old orders
 * (oldOrders: true) the order date, or leaves it blank. Any other status clears it.
 */
export async function PATCH(request) {
  try {
    const body = await request.json();
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(String))] : [];
    if (ids.length === 0) return fail('Choose at least one order.');
    if (ids.length > 500) return fail('Change at most 500 orders at a time.');
    if (!ids.every((id) => mongoose.isValidObjectId(id))) return fail('Some of those orders could not be found.');

    const status = body.status === undefined ? '' : text(body.status);
    if (status && !CUSTOMER_STATUSES.includes(status)) return fail('Choose a valid status.');
    const name = body.name === undefined ? '' : text(body.name);
    if (body.name !== undefined && !name) return fail('Enter the customer name.');
    const paidInFull = body.paidInFull === true;
    if (!status && !name && !paidInFull) return fail('Nothing to change.');

    await connectDB();
    const orders = await Customer.find({ _id: { $in: ids } });
    if (orders.length === 0) return fail('Those orders no longer exist.', 404);

    const today = dateFromISO(indiaTodayISO());
    for (const order of orders) {
      if (name) order.name = name;
      if (paidInFull) order.advancePaid = orderTotal(order);
      if (!status) continue;
      order.status = status;
      if (status !== 'Delivered') order.deliveryDate = null;
      else if (!order.deliveryDate) order.deliveryDate = body.oldOrders === true ? order.orderDate || null : today;
    }
    await Customer.bulkSave(orders);

    const calendar = await syncOrdersCalendar(orders.map((order) => order.toObject()));
    return Response.json({ updated: orders.length, calendar });
  } catch (error) {
    return serverError(error, 'Could not update those orders. Please try again.');
  }
}
