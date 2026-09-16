import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import { fail, serverError } from '@/lib/helpers';
import { validateExpense } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const expenses = await Expense.find().sort({ purchasedAt: -1, createdAt: -1 }).lean();
    return Response.json(expenses);
  } catch (error) {
    return serverError(error, 'Could not load expenses. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateExpense(body);
    if (error) return fail(error);

    await connectDB();
    const expense = await Expense.create({ ...data, sourceType: 'manual' });
    return Response.json(expense, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this expense. Please try again.');
  }
}
