import connectDB from '@/lib/mongodb';
import Material from '@/models/Material';
import { fail, serverError, text, toNumber, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

export function validateMaterial(body) {
  const name = text(body.name);
  const type = text(body.type);
  const quantity = toNumber(body.quantity);
  const price = toNumber(body.price);

  if (!name) return { error: 'Material name is required.' };
  if (!type) return { error: 'Material type is required.' };
  if (Number.isNaN(quantity) || quantity < 0) return { error: 'Quantity cannot be negative.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Price cannot be negative.' };

  return { data: { name, type, quantity: round2(quantity), price: round2(price) } };
}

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
    return Response.json(material, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this material. Please try again.');
  }
}
