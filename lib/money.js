// Money over time: what came in, what went out, month by month. Shared by the dashboard API.
import { round2 } from '@/lib/helpers';
import { amountReceived, orderTotal } from '@/lib/customers';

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
