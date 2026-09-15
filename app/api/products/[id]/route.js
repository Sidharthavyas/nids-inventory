import connectDB from '@/lib/mongodb';
import Product from '@/models/Product';
import { fail, serverError } from '@/lib/helpers';
import { validateProduct } from '@/lib/validation';
import { deductForProduct, restoreProduct, reapplyProduct } from '@/lib/inventory';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();
    const product = await Product.findById(id).lean();
    if (!product) return fail('That product no longer exists.', 404);
    return Response.json(product);
  } catch (error) {
    return serverError(error, 'Could not load this product.');
  }
}

/**
 * Editing puts everything this product used back into stock first, then takes
 * the new amounts out. Saving the same product twice therefore changes nothing,
 * and rows you removed give their stock back on their own.
 */
export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { error, data } = validateProduct(body);
    if (error) return fail(error);

    await connectDB();

    const product = await Product.findById(id);
    if (!product) return fail('That product no longer exists.', 404);

    const before = { yarns: [...product.yarns], materials: [...product.materials] };

    await restoreProduct(before);

    const result = await deductForProduct(data);
    if (result.error) {
      await reapplyProduct(before); // nothing changes, stock goes back as it was
      return fail(result.error);
    }

    product.name = data.name;
    product.yarns = result.yarns;
    product.materials = result.materials;
    product.yarnCost = result.yarnCost;
    product.materialCost = result.materialCost;
    product.totalCost = result.totalCost;
    product.hours = data.hours;

    try {
      await product.save();
    } catch (saveError) {
      await result.undo();
      await reapplyProduct(before);
      throw saveError;
    }

    return Response.json(product);
  } catch (error) {
    return serverError(error, 'Could not update this product. Please try again.');
  }
}

// Deleting returns exactly what the product took.
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();

    const product = await Product.findById(id);
    if (!product) return fail('That product no longer exists.', 404);

    await restoreProduct(product);
    await Product.findByIdAndDelete(id);

    return Response.json({ ok: true });
  } catch (error) {
    return serverError(error, 'Could not delete this product. Please try again.');
  }
}