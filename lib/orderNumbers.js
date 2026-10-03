// Sequential order numbers (NID-1001, NID-1002 …), assigned atomically so two
// orders saved at the same moment never get the same number.

import Counter from '@/models/Counter';
import Customer from '@/models/Customer';

const START_AFTER = 1000;

// Reserves `count` consecutive numbers and returns them in order.
export async function nextOrderNumbers(count = 1) {
  if (count <= 0) return [];

  // Make sure the counter never falls behind numbers already stored on orders
  // (e.g. if the counters collection was dropped or orders were restored from a backup).
  const highest = await Customer.findOne({ orderNumber: { $type: 'number' } })
    .sort({ orderNumber: -1 })
    .select('orderNumber')
    .lean();
  await Counter.updateOne(
    { _id: 'orderNumber' },
    { $max: { seq: Math.max(START_AFTER, highest ? highest.orderNumber : 0) } },
    { upsert: true }
  );

  const counter = await Counter.findOneAndUpdate(
    { _id: 'orderNumber' },
    { $inc: { seq: count } },
    { new: true }
  ).lean();

  const first = counter.seq - count + 1;
  return Array.from({ length: count }, (_, i) => first + i);
}
