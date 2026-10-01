import connectDB from '@/lib/mongodb';
import Material from '@/models/Material';
import Product from '@/models/Product';
import { fail, serverError } from '@/lib/helpers';
import { validateMaterial } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const material = await Material.findById(id).lean();
    if (!material) return fail('That material no longer exists.', 404);
    return Response.json(material);
  } catch (error) {
    return serverError(error, 'Could not load this material.');
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateMaterial(body);
    if (error) return fail(error);

    await connectDB();
    const material = await Material.findByIdAndUpdate(id, data, { new: true, runValidators: true });
    if (!material) return fail('That material no longer exists.', 404);
    return Response.json(material);
  } catch (error) {
    return serverError(error, 'Could not update this material. Please try again.');
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();

    // Ongoing work has been removed from the app, so only products can block a delete.
    const productLinks = await Product.countDocuments({ 'materials.materialId': id });
    if (productLinks > 0) {
      return fail(
        'This material is used by ' +
          productLinks +
          (productLinks === 1 ? ' product' : ' products') +
          '. Remove those links first.'
      );
    }

    const material = await Material.findByIdAndDelete(id);
    if (!material) return fail('That material no longer exists.', 404);
    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this material. Please try again.');
  }
}
