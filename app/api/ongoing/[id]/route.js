import connectDB from '@/lib/mongodb';
import Ongoing from '@/models/Ongoing';
import { fail, serverError, money } from '@/lib/helpers';
import { validateOngoing } from '@/lib/validation';
import { deductStock, restoreStock, reapplyStock } from '@/lib/inventory';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const ongoing = await Ongoing.findById(id).lean();
    if (!ongoing) return fail('That ongoing work no longer exists.', 404);
    return Response.json(ongoing);
  } catch (error) {
    return serverError(error, 'Could not load this ongoing work.');
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateOngoing(body);
    if (error) return fail(error);

    await connectDB();
    const ongoing = await Ongoing.findById(id);
    if (!ongoing) return fail('That ongoing work no longer exists.', 404);

    const before = {
      yarns: [...(ongoing.yarns || [])],
      materials: [...(ongoing.materials || [])],
    };
    const previousStatus = ongoing.status;
    const previousPaid = ongoing.amountPaid;

    await restoreStock(before);
    const stock = await deductStock(data);
    if (stock.error) {
      await reapplyStock(before);
      return fail(stock.error);
    }

    ongoing.customerName = data.customerName;
    ongoing.address = data.address;
    ongoing.productName = data.productName;
    ongoing.status = data.status;
    ongoing.orderAmount = data.orderAmount;
    ongoing.amountPaid = data.amountPaid;
    ongoing.hours = data.hours;
    ongoing.yarns = stock.yarns;
    ongoing.materials = stock.materials;
    ongoing.yarnCost = stock.yarnCost;
    ongoing.materialCost = stock.materialCost;
    ongoing.totalCost = stock.totalCost;

    const notes = [];
    if (data.updateNote) notes.push(data.updateNote);
    if (previousStatus !== data.status) notes.push('Status changed to ' + data.status);
    if (previousPaid !== data.amountPaid) notes.push('Payment updated to ' + money(data.amountPaid));
    if (notes.length > 0) {
      ongoing.updates.push({ note: notes.join(' · '), status: data.status, createdAt: new Date() });
    }

    try {
      await ongoing.save();
    } catch (saveError) {
      await stock.undo();
      await reapplyStock(before);
      throw saveError;
    }

    return Response.json(ongoing);
  } catch (error) {
    return serverError(error, 'Could not update this ongoing work. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const ongoing = await Ongoing.findById(id);
    if (!ongoing) return fail('That ongoing work no longer exists.', 404);

    await restoreStock(ongoing);
    await Ongoing.findByIdAndDelete(id);
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this ongoing work. Please try again.');
  }
}
