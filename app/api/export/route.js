import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import Expense from '@/models/Expense';
import Yarn from '@/models/Yarn';
import Material from '@/models/Material';
import Product from '@/models/Product';
import { fail, serverError, round2 } from '@/lib/helpers';
import {
  amountReceived,
  balance,
  groupByPerson,
  indiaTodayISO,
  madeCost,
  orderMargin,
  orderNet,
  orderRef,
  paymentModeOf,
  toISODate,
} from '@/lib/customers';
import { monthKey, monthLabel, shiftMonth } from '@/lib/money';
import { unitPrice } from '@/lib/categories';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const IST = 5.5 * 60 * 60 * 1000;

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
  return '﻿' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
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

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// ?from=2026-08-01&to=2026-08-31 (both optional, both inclusive, India days) → a Mongo date filter.
function rangeFrom(params) {
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  if ((from && !ISO.test(from)) || (to && !ISO.test(to))) return { error: 'Choose valid dates.' };
  if (from && to && from > to) return { error: 'The start date is after the end date.' };
  const filter = {};
  if (from) filter.$gte = new Date(Date.parse(from + 'T00:00:00Z') - IST);
  if (to) filter.$lt = new Date(Date.parse(to + 'T00:00:00Z') + 24 * 60 * 60 * 1000 - IST);
  return { from, to, filter: Object.keys(filter).length ? filter : null };
}

function suffix(range, day) {
  if (range.from && range.to) return range.from + '-to-' + range.to;
  if (range.from) return 'from-' + range.from;
  if (range.to) return 'until-' + range.to;
  return day;
}

// Monthly rows from the first to the last month that has anything in it (or the chosen range).
function monthlyRows(orders, expenses, range) {
  const keys = new Set();
  for (const o of orders) if (monthKey(o.orderDate)) keys.add(monthKey(o.orderDate));
  for (const e of expenses) if (monthKey(e.purchasedAt)) keys.add(monthKey(e.purchasedAt));
  let first = range.from ? range.from.slice(0, 7) : [...keys].sort()[0];
  let last = range.to ? range.to.slice(0, 7) : [...keys].sort().reverse()[0];
  if (!first || !last) return [];
  if (first > last) [first, last] = [last, first];

  const rows = new Map();
  for (let key = first; key <= last; key = shiftMonth(key, 1)) {
    rows.set(key, {
      key, orders: 0, cancelled: 0, revenue: 0, received: 0, toCollect: 0, shipping: 0, packaging: 0, crocheters: 0, expenses: 0,
      byCategory: {},
    });
    if (rows.size > 600) break;
  }
  for (const o of orders) {
    const row = rows.get(monthKey(o.orderDate));
    if (!row) continue;
    if (o.status === 'Cancelled') {
      row.cancelled += 1;
      continue;
    }
    row.orders += 1;
    row.revenue += Number(o.price || 0);
    row.received += amountReceived(o);
    row.toCollect += balance(o);
    row.shipping += Number(o.deliveryCharge || 0);
    row.packaging += Number(o.packaging || 0);
    row.crocheters += Number(o.crocheterPay || 0);
  }
  for (const e of expenses) {
    const row = rows.get(monthKey(e.purchasedAt));
    if (!row) continue;
    row.expenses += Number(e.amount || 0);
    row.byCategory[e.category] = (row.byCategory[e.category] || 0) + Number(e.amount || 0);
  }
  return [...rows.values()];
}

// /api/export?what=…&from=yyyy-mm-dd&to=yyyy-mm-dd
//   orders · customers · monthly · expenses · expense-items · yarns · materials · products · backup
export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const what = params.get('what') || 'orders';
    const day = indiaTodayISO();
    const range = rangeFrom(params);
    if (range.error) return fail(range.error);
    const name = (base) => 'nids-' + base + '-' + suffix(range, day) + '.csv';
    const type = 'text/csv; charset=utf-8';
    const byOrderDate = range.filter ? { orderDate: range.filter } : {};
    const byPurchase = range.filter ? { purchasedAt: range.filter } : {};
    const byCreated = range.filter ? { createdAt: range.filter } : {};

    await connectDB();

    if (what === 'orders') {
      const orders = await Customer.find(byOrderDate).sort({ orderDate: -1, createdAt: -1 }).lean();
      const rows = orders.map((c) => [
        orderRef(c),
        toISODate(c.orderDate),
        c.name,
        c.phone,
        c.address,
        c.itemName,
        c.status,
        c.price,
        amountReceived(c),
        balance(c),
        paymentModeOf(c),
        c.deliveryCharge || 0,
        c.packaging || 0,
        c.crocheter || '',
        c.crocheterPhone || '',
        c.crocheterAddress || '',
        c.crocheterPay || 0,
        orderNet(c),
        toISODate(c.dueDate),
        toISODate(c.deliveryDate),
        (c.products || []).map((p) => p.name).join('; '),
        (c.products || []).length ? madeCost(c) : '',
        orderMargin(c) ?? '',
      ]);
      const header = [
        'Order', 'Order date', 'Name', 'Phone', 'Address', 'Item', 'Status', 'Price (customer pays)', 'Paid',
        'Balance', 'Payment mode', 'Shipping cost', 'Packaging cost', 'Made by (crocheter)', 'Crocheter phone',
        'Crocheter address', 'Paid to crocheter', 'You keep (after shipping, packaging, crocheter)', 'Due date',
        'Delivery date', 'Made pieces', 'Made cost', 'Margin',
      ];
      return download(csv(header, rows), name('orders'), type);
    }

    if (what === 'customers') {
      const orders = await Customer.find(byOrderDate).lean();
      const people = groupByPerson(orders);
      const rows = people.map((p) => {
        const live = p.orders.filter((o) => o.status !== 'Cancelled');
        const dates = p.orders.map((o) => toISODate(o.orderDate)).filter(Boolean).sort();
        const address = (p.orders.find((o) => o.address) || {}).address || '';
        return [
          p.name,
          p.phone,
          address,
          p.count,
          p.orders.length - p.count,
          p.spent,
          p.received,
          round2(live.reduce((sum, o) => sum + balance(o), 0)),
          dates[0] || '',
          dates[dates.length - 1] || '',
          live.map((o) => o.itemName.split('\n')[0]).join('; '),
        ];
      });
      const header = [
        'Name', 'Phone', 'Address', 'Orders', 'Cancelled', 'Total spent', 'Paid', 'Balance', 'First order', 'Last order', 'Items',
      ];
      return download(csv(header, rows), name('customers'), type);
    }

    if (what === 'monthly') {
      const [orders, expenses] = await Promise.all([
        Customer.find(byOrderDate).select('orderDate status price advancePaid deliveryCharge packaging crocheterPay').lean(),
        Expense.find(byPurchase).select('purchasedAt amount category').lean(),
      ]);
      const months = monthlyRows(orders, expenses, range);
      const categories = [...new Set(months.flatMap((m) => Object.keys(m.byCategory)))].sort();
      const header = [
        'Month', 'Orders', 'Cancelled', 'Revenue', 'Received', 'Still to collect', 'Shipping cost', 'Packaging cost',
        'Paid to crocheters', 'Expenses', ...categories.map((c) => 'Expenses: ' + c), 'Total costs', 'Profit',
      ];
      const total = { orders: 0, cancelled: 0, revenue: 0, received: 0, toCollect: 0, shipping: 0, packaging: 0, crocheters: 0, expenses: 0, byCategory: {} };
      const rows = months.map((m) => {
        for (const k of ['orders', 'cancelled', 'revenue', 'received', 'toCollect', 'shipping', 'packaging', 'crocheters', 'expenses']) total[k] += m[k];
        for (const c of categories) total.byCategory[c] = (total.byCategory[c] || 0) + (m.byCategory[c] || 0);
        const costs = m.shipping + m.packaging + m.crocheters + m.expenses;
        return [
          monthLabel(m.key), m.orders, m.cancelled, round2(m.revenue), round2(m.received), round2(m.toCollect),
          round2(m.shipping), round2(m.packaging), round2(m.crocheters), round2(m.expenses), ...categories.map((c) => round2(m.byCategory[c] || 0)),
          round2(costs), round2(m.revenue - costs),
        ];
      });
      const totalCosts = total.shipping + total.packaging + total.crocheters + total.expenses;
      // Newest month first, with the total at the bottom.
      rows.reverse();
      rows.push([
        'TOTAL', total.orders, total.cancelled, round2(total.revenue), round2(total.received), round2(total.toCollect),
        round2(total.shipping), round2(total.packaging), round2(total.crocheters), round2(total.expenses),
        ...categories.map((c) => round2(total.byCategory[c] || 0)), round2(totalCosts), round2(total.revenue - totalCosts),
      ]);
      return download(csv(header, rows), name('monthly-revenue'), type);
    }

    if (what === 'expenses') {
      const expenses = await Expense.find(byPurchase).sort({ purchasedAt: -1, createdAt: -1 }).lean();
      const rows = expenses.map((e) => [
        toISODate(e.purchasedAt),
        e.category,
        e.description,
        e.amount,
        (e.items || []).length,
        (e.items || []).map((i) => i.quantity + ' ' + i.unit + ' ' + i.name).join('; '),
        e.shop || '',
        e.note || '',
        e.sourceType === 'manual' ? 'Manual' : 'Auto',
      ]);
      return download(
        csv(['Date', 'Category', 'Description', 'Amount', 'Items', 'Item list', 'Shop', 'Note', 'Entry'], rows),
        name('expenses'),
        type
      );
    }

    if (what === 'expense-items') {
      // One row per thing bought. Purchases saved as one amount appear as a single row.
      const expenses = await Expense.find(byPurchase).sort({ purchasedAt: -1, createdAt: -1 }).lean();
      const rows = [];
      for (const e of expenses) {
        const date = toISODate(e.purchasedAt);
        if ((e.items || []).length === 0) {
          rows.push([date, e.category, e.description, '', 1, '', e.amount, e.amount, e.shop || '']);
          continue;
        }
        for (const i of e.items) rows.push([date, e.category, i.name, i.type, i.quantity, i.unit, i.unitPrice, i.amount, e.shop || '']);
      }
      return download(
        csv(['Date', 'Category', 'Item', 'Kind', 'Quantity', 'Unit', 'Price each', 'Amount', 'Shop'], rows),
        name('expense-items'),
        type
      );
    }

    if (what === 'yarns') {
      // Current stock. With a date range, only yarn added in that range.
      const yarns = await Yarn.find(byCreated).sort({ type: 1, name: 1 }).lean();
      const rows = yarns.map((y) => [
        y.name, y.type, y.color, y.category || '', y.weight, y.price, round2(y.price / y.weight), round2(y.quantity),
        round2((y.quantity * y.price) / y.weight), toISODate(y.createdAt),
      ]);
      return download(
        csv(['Name', 'Type', 'Colour', 'Category', 'Ball weight (g)', 'Ball price', 'Price per g', 'Grams left', 'Stock value', 'Added on'], rows),
        name('yarn'),
        type
      );
    }

    if (what === 'materials') {
      const materials = await Material.find(byCreated).sort({ type: 1, name: 1 }).lean();
      const rows = materials.map((m) => [
        m.name, m.type, m.unit || 'pcs', round2(m.quantity), m.price, m.packSize || 1, round2(unitPrice(m)),
        round2(m.quantity * unitPrice(m)), toISODate(m.createdAt),
      ]);
      return download(
        csv(['Name', 'Category', 'Unit', 'Left', 'Price paid', 'For (units)', 'Price per unit', 'Stock value', 'Added on'], rows),
        name('materials'),
        type
      );
    }

    if (what === 'products') {
      const products = await Product.find(byCreated).sort({ createdAt: -1 }).lean();
      const rows = products.map((p) => [
        toISODate(p.createdAt),
        p.name,
        (p.yarns || []).map((l) => l.yarnName + ' ' + round2(l.quantityUsed) + 'g').join('; '),
        (p.materials || []).map((l) => l.materialName + ' ' + round2(l.quantityUsed) + (l.unit || '')).join('; '),
        p.yarnCost, p.materialCost || 0, p.totalCost, p.hours,
      ]);
      return download(
        csv(['Made on', 'Name', 'Yarn used', 'Materials used', 'Yarn cost', 'Material cost', 'Total cost', 'Hours'], rows),
        name('products'),
        type
      );
    }

    if (what === 'backup') {
      // Everything in the database, collection by collection, as JSON.
      const db = mongoose.connection.db;
      const names = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name)
        .filter((n) => !n.startsWith('system.'))
        .sort();
      const collections = {};
      for (const n of names) {
        const docs = await db.collection(n).find().toArray();
        // Photo bytes as base64 text, not a JSON array of numbers (which is about 4x bigger).
        collections[n] = docs.map((doc) =>
          doc.data && doc.data._bsontype === 'Binary' ? { ...doc, data: doc.data.toString('base64') } : doc
        );
      }
      const body = JSON.stringify({ app: 'nids-inventory', exportedAt: new Date().toISOString(), collections }, null, 1);
      return download(body, 'nids-backup-' + day + '.json', 'application/json; charset=utf-8');
    }

    return fail('Choose what to export.');
  } catch (error) {
    return serverError(error, 'Could not prepare the download. Please try again.');
  }
}
