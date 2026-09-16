import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import { fail, serverError } from '@/lib/helpers';
import { validateExpense } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateExpense(body);
    if (error) return fail(error);

    await connectDB();
    const expense = await Expense.findByIdAndUpdate(id, data, { new: true, runValidators: true });
    if (!expense) return fail('That expense no longer exists.', 404);
    return Response.json(expense);
  } catch (error) {
    return serverError(error, 'Could not update this expense. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const expense = await Expense.findByIdAndDelete(id);
    if (!expense) return fail('That expense no longer exists.', 404);
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this expense. Please try again.');
  }
}
