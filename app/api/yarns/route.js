import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import { fail, serverError } from '@/lib/helpers';
import { validateYarn } from '@/lib/validation';

export const dynamic = 'force-dynamic';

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