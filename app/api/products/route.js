import connectDB from '@/lib/mongodb';
import Product from '@/models/Product';
import { fail, serverError } from '@/lib/helpers';
import { validateProduct } from '@/lib/validation';
import { deductForProduct } from '@/lib/inventory';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    return Response.json(products);
  } catch (error) {
    return serverError(error, 'Could not load your products. Check your database connection and try again.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { error, data } = validateProduct(body);
    if (error) return fail(error);

    await connectDB();

    const result = await deductForProduct(data);
    if (result.error) return fail(result.error);

    try {
      const product = await Product.create({
        name: data.name,
        yarns: result.yarns,
        materials: result.materials,
        yarnCost: result.yarnCost,
        materialCost: result.materialCost,
        totalCost: result.totalCost,
        hours: data.hours,
      });
      return Response.json(product, { status: 201 });
    } catch (createError) {
      await result.undo(); // the product did not save, so give the stock back
      throw createError;
    }
  } catch (error) {
    return serverError(error, 'Could not save this product. Your stock was not changed.');
  }
}