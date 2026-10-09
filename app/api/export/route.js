import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import Expense from '@/models/Expense';
import { fail, serverError } from '@/lib/helpers';
import { amountReceived, balance, indiaTodayISO, madeCost, orderMargin, orderRef, paymentModeOf, toISODate } from '@/lib/customers';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// A cell for Excel: quoted when needed. Text starting with = + - @ gets a leading ' so Excel
// never runs it as a formula.
function cell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function csv(header, rows) {
  // The BOM makes Excel read ₹ and Hindi/Marathi names correctly.
  return '\ufeff' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function download(body, filename, type) {
  return new Response(body, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': 'attachment; filename="' + filename + '"',
      'Cache-Control': 'no-store',
    },
  });
}

// /api/export?what=orders | expenses | backup
export async function GET(request) {
  try {
    const what = new URL(request.url).searchParams.get('what') || 'orders';
    const day = indiaTodayISO();
    await connectDB();

    if (what === 'orders') {
      const orders = await Customer.find().sort({ orderNumber: 1, createdAt: 1 }).lean();
      const rows = orders.map((c) => [
        orderRef(c),
        toISODate(c.orderDate),
        c.name,
        c.phone,
        c.address,
        c.itemName,
        c.status,
        c.price,
        c.deliveryCharge || 0,
        c.packaging || 0,
        amountReceived(c),
        balance(c),
        paymentModeOf(c),
        toISODate(c.dueDate),
        toISODate(c.deliveryDate),
        (c.products || []).map((p) => p.name).join('; '),
        (c.products || []).length ? madeCost(c) : '',
        orderMargin(c) ?? '',
      ]);
      const header = [
        'Order', 'Order date', 'Name', 'Phone', 'Address', 'Item', 'Status', 'Price', 'Delivery charge',
        'Packaging', 'Paid', 'Balance', 'Payment mode', 'Due date', 'Delivery date', 'Made pieces', 'Made cost', 'Margin',
      ];
      return download(csv(header, rows), 'nids-orders-' + day + '.csv', 'text/csv; charset=utf-8');
    }

    if (what === 'expenses') {
      const expenses = await Expense.find().sort({ purchasedAt: 1 }).lean();
      const rows = expenses.map((e) => [toISODate(e.purchasedAt), e.category, e.description, e.amount, e.note || '']);
      return download(
        csv(['Date', 'Category', 'Description', 'Amount', 'Note'], rows),
        'nids-expenses-' + day + '.csv',
        'text/csv; charset=utf-8'
      );
    }

    if (what === 'backup') {
      // Everything in the database, collection by collection, as JSON.
      const db = mongoose.connection.db;
      const names = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name)
        .filter((name) => !name.startsWith('system.'))
        .sort();
      const collections = {};
      for (const name of names) collections[name] = await db.collection(name).find().toArray();
      const body = JSON.stringify({ app: 'nids-inventory', exportedAt: new Date().toISOString(), collections }, null, 1);
      return download(body, 'nids-backup-' + day + '.json', 'application/json; charset=utf-8');
    }

    return fail('Choose orders, expenses or backup.');
  } catch (error) {
    return serverError(error, 'Could not prepare the download. Please try again.');
  }
}
