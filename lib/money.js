// Money over time: what came in, what went out, month by month. Shared by the dashboard API.
import { round2 } from '@/lib/helpers';
import { amountReceived, orderTotal, orderRef } from '@/lib/customers';

const IST = 5.5 * 60 * 60 * 1000;

// "2026-08" for a date, in India time.
export function monthKey(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + IST).toISOString().slice(0, 7);
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// The last `count` month keys, oldest first, ending with the current month.
export function recentMonths(count = 12, now = new Date()) {
  const [y, m] = monthKey(now).split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 15));
    return d.toISOString().slice(0, 7);
  });
}

/**
 * Overall money and a month-by-month table.
 *   received  money actually collected on all non-cancelled orders (advances included)
 *   packaging packaging cost entered on those orders
 *   expenses  everything on the Expenses page
 *   profit    received − expenses − packaging
 * Monthly rows use the ORDER date (when a payment arrived is not recorded): sales are the order
 * totals placed that month, spend is that month's expenses plus the orders' packaging.
 */
export function moneySummary(customers, expenses, now = new Date()) {
  const live = (customers || []).filter((c) => c.status !== 'Cancelled');
  const received = round2(live.reduce((sum, c) => sum + amountReceived(c), 0));
  const packaging = round2(live.reduce((sum, c) => sum + Number(c.packaging || 0), 0));
  const delivery = round2(live.reduce((sum, c) => sum + Number(c.deliveryCharge || 0), 0));
  const spent = round2((expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0));

  const keys = recentMonths(12, now);
  const rows = new Map(keys.map((key) => [key, { key, label: monthLabel(key), orders: 0, sales: 0, packaging: 0, expenses: 0 }]));
  const undated = { orders: 0, sales: 0 };
  const earlier = { orders: 0, sales: 0 };

  for (const c of live) {
    const key = monthKey(c.orderDate);
    const row = rows.get(key);
    if (row) {
      row.orders += 1;
      row.sales += orderTotal(c);
      row.packaging += Number(c.packaging || 0);
    } else if (!key) {
      undated.orders += 1;
      undated.sales += orderTotal(c);
    } else {
      earlier.orders += 1;
      earlier.sales += orderTotal(c);
    }
  }
  for (const e of expenses || []) {
    const row = rows.get(monthKey(e.purchasedAt));
    if (row) row.expenses += Number(e.amount || 0);
  }

  const months = [...rows.values()]
    .map((r) => ({
      ...r,
      sales: round2(r.sales),
      packaging: round2(r.packaging),
      expenses: round2(r.expenses),
      net: round2(r.sales - r.packaging - r.expenses),
    }))
    .reverse(); // newest first

  return {
    received,
    packaging,
    delivery,
    expenses: spent,
    profit: round2(received - spent - packaging),
    thisMonth: months[0],
    lastMonth: months[1],
    months,
    undated: { orders: undated.orders, sales: round2(undated.sales) },
    earlier: { orders: earlier.orders, sales: round2(earlier.sales) },
  };
}

// UTC instants where an India-time month starts and ends, for a "2026-08" key.
export function monthRange(key) {
  const [y, m] = key.split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1) - IST), end: new Date(Date.UTC(y, m, 1) - IST) };
}

export function shiftMonth(key, by) {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 15)).toISOString().slice(0, 7);
}

/**
 * Everything about one month, by ORDER date (same rule as moneySummary's month rows).
 *   sales      making price + delivery of the month's non-cancelled orders
 *   received   what has been paid on those orders so far
 *   costs      that month's expenses (by category) + packaging on its orders
 *   net        sales − costs
 */
export function monthStats(customers, expenses, key) {
  const orders = (customers || []).filter((c) => monthKey(c.orderDate) === key);
  const live = orders.filter((c) => c.status !== 'Cancelled');
  const spent = (expenses || []).filter((e) => monthKey(e.purchasedAt) === key);
  const sum = (rows, pick) => round2(rows.reduce((total, row) => total + Number(pick(row) || 0), 0));

  const byStatus = { Pending: 0, Completed: 0, Delivered: 0, Cancelled: 0 };
  for (const c of orders) byStatus[c.status] = (byStatus[c.status] || 0) + 1;

  const byCategory = { Yarn: 0, Material: 0, Other: 0 };
  for (const e of spent) byCategory[e.category] = round2((byCategory[e.category] || 0) + Number(e.amount || 0));

  const making = sum(live, (c) => c.price);
  const delivery = sum(live, (c) => c.deliveryCharge);
  const sales = round2(making + delivery);
  const received = sum(live, amountReceived);
  const packaging = sum(live, (c) => c.packaging);
  const expenseTotal = sum(spent, (e) => e.amount);
  const costs = round2(expenseTotal + packaging);

  return {
    key,
    label: monthLabel(key),
    orders: live.length,
    byStatus,
    making,
    delivery,
    sales,
    received,
    toCollect: round2(Math.max(0, sales - received)),
    average: live.length ? round2(sales / live.length) : 0,
    productCost: sum(live, (c) => (c.products || []).reduce((t, p) => t + Number(p.cost || 0), 0)),
    packaging,
    expenses: expenseTotal,
    expenseCount: spent.length,
    byCategory,
    costs,
    net: round2(sales - costs),
    list: live
      .map((c) => ({
        id: String(c._id),
        ref: orderRef(c),
        name: c.name,
        itemName: c.itemName,
        status: c.status,
        orderDate: c.orderDate,
        total: orderTotal(c),
        received: amountReceived(c),
      }))
      .sort((a, b) => new Date(a.orderDate) - new Date(b.orderDate)),
  };
}
