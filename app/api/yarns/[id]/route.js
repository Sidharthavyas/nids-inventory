import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Product from '@/models/Product';
import Ongoing from '@/models/Ongoing';
import { fail, serverError } from '@/lib/helpers';
import { validateYarn } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const yarn = await Yarn.findById(id).lean();
    if (!yarn) return fail('That yarn no longer exists.', 404);
    return Response.json(yarn);
  } catch (error) {
    return serverError(error, 'Could not load this yarn.');
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateYarn(body);
    if (error) return fail(error);

    await connectDB();
    const yarn = await Yarn.findByIdAndUpdate(id, data, { new: true, runValidators: true });
    if (!yarn) return fail('That yarn no longer exists.', 404);
    return Response.json(yarn);
  } catch (error) {
    return serverError(error, 'Could not update this yarn. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();

    const [productLinks, ongoingLinks] = await Promise.all([
      Product.countDocuments({ 'yarns.yarnId': id }),
      Ongoing.countDocuments({ 'yarns.yarnId': id }),
    ]);

    if (productLinks > 0 || ongoingLinks > 0) {
      const parts = [];
      if (productLinks > 0) parts.push(productLinks + (productLinks === 1 ? ' product' : ' products'));
      if (ongoingLinks > 0) parts.push(ongoingLinks + ' ongoing');
      return fail('This yarn is used by ' + parts.join(' and ') + '. Remove those links first.');
    }

    const yarn = await Yarn.findByIdAndDelete(id);
    if (!yarn) return fail('That yarn no longer exists.', 404);
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this yarn. Please try again.');
  }
}
