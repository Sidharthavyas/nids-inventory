import connectDB from '@/lib/mongodb';
import Ongoing from '@/models/Ongoing';
import { fail, serverError } from '@/lib/helpers';
import { validateOngoing } from '@/lib/validation';
import { deductStock } from '@/lib/inventory';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const rows = await Ongoing.find().sort({ updatedAt: -1 }).lean();
    return Response.json(rows);
  } catch (error) {
    return serverError(error, 'Could not load ongoing work. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateOngoing(body);
    if (error) return fail(error);

    await connectDB();
    const stock = await deductStock(data);
    if (stock.error) return fail(stock.error);

    try {
      const ongoing = await Ongoing.create({
        customerName: data.customerName,
        address: data.address,
        productName: data.productName,
        status: data.status,
        orderAmount: data.orderAmount,
        amountPaid: data.amountPaid,
        hours: data.hours,
        yarns: stock.yarns,
        materials: stock.materials,
        yarnCost: stock.yarnCost,
        materialCost: stock.materialCost,
        totalCost: stock.totalCost,
        updates: [
          {
            note: data.updateNote || 'Work started',
            status: data.status,
            createdAt: new Date(),
          },
        ],
      });
      return Response.json(ongoing, { status: 201 });
    } catch (createError) {
      await stock.undo();
      throw createError;
    }
  } catch (error) {
    return serverError(error, 'Could not save this ongoing work. Your stock was not changed.');
  }
}
