import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import { fail, serverError, text, toNumber, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

// Shared validation for create and update.
export function validateYarn(body) {
  const name = text(body.name);
  const type = text(body.type);
  const color = text(body.color);
  const weight = toNumber(body.weight);
  const price = toNumber(body.price);
  const quantity = toNumber(body.quantity);

  if (!name) return { error: 'Yarn name is required.' };
  if (!type) return { error: 'Yarn type is required.' };
  if (!color) return { error: 'Colour is required.' };
  if (Number.isNaN(weight) || weight <= 0) return { error: 'Ball weight must be more than 0 g.' };
  if (Number.isNaN(price) || price < 0) return { error: 'Price cannot be negative.' };
  if (Number.isNaN(quantity) || quantity < 0) return { error: 'Quantity cannot be negative.' };

  return {
    data: {
      name,
      type,
      color,
      weight: round2(weight),
      price: round2(price),
      quantity: round2(quantity),
    },
  };
}

export async function GET() {
  try {
    await connectDB();
    const yarns = await Yarn.find().sort({ createdAt: -1 }).lean();
    return Response.json(yarns);
  } catch (error) {
    return serverError(error, 'Could not load your yarn. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateYarn(body);
    if (error) return fail(error);

    await connectDB();
    const yarn = await Yarn.create(data);
    return Response.json(yarn, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save this yarn. Please try again.');
  }
}
