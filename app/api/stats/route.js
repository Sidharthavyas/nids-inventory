import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import Expense from '@/models/Expense';
import { serverError, fail } from '@/lib/helpers';
import { monthKey, monthRange, shiftMonth, monthStats } from '@/lib/money';

export const dynamic = 'force-dynamic';

// GET /api/stats?month=2026-08 → that month's stats, plus the month before for comparison.
// Only the two months' orders and expenses are read, not the whole collection.
export async function GET(request) {
  try {
    const param = new URL(request.url).searchParams.get('month');
    const key = param || monthKey(new Date());
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) return fail('Pick a valid month.');

    const prevKey = shiftMonth(key, -1);
    const { start } = monthRange(prevKey);
    const { end } = monthRange(key);

    await connectDB();
    const [customers, expenses] = await Promise.all([
      Customer.find({ orderDate: { $gte: start, $lt: end } })
        .select('orderNumber orderDate name itemName status price deliveryCharge advancePaid packaging crocheter crocheterPay products')
        .lean(),
      Expense.find({ purchasedAt: { $gte: start, $lt: end } }).select('category amount purchasedAt').lean(),
    ]);

    const month = monthStats(customers, expenses, key);
    const prev = monthStats(customers, expenses, prevKey);
    delete prev.list;
    return Response.json({ month, prev });
  } catch (error) {
    return serverError(error, 'Could not load monthly stats. Check your database connection and try again.');
  }
}
