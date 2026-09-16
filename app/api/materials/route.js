import connectDB from '@/lib/mongodb';
import Material from '@/models/Material';
import Expense from '@/models/Expense';
import { fail, serverError, round2 } from '@/lib/helpers';
import { validateMaterial } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const materials = await Material.find().sort({ createdAt: -1 }).lean();
    return Response.json(materials);
  } catch (error) {
    return serverError(error, 'Could not load your materials. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateMaterial(body);
    if (error) return fail(error);

    await connectDB();
    const material = await Material.create(data);
    const purchaseAmount = round2(data.quantity * data.price);

    if (purchaseAmount > 0) {
      try {
        await Expense.create({
          category: 'Material',
          description: data.name,
          amount: purchaseAmount,
          purchasedAt: new Date(),
          note: data.quantity + ' units added to stock',
          sourceType: 'material',
          sourceId: material._id,
        });
      } catch (expenseError) {
        await Material.findByIdAndDelete(material._id);
        throw expenseError;
      }
    }

    return Response.json(material, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this material. Please try again.');
  }
}
