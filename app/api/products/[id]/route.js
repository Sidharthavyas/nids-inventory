import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Product from '@/models/Product';
import { fail, serverError, round2 } from '@/lib/helpers';
import { validateProduct, costOfGrams } from '../route';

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
 * Editing a product puts the old grams back before taking the new grams out,
 * so the same product can be edited over and over without drifting.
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

    const yarn = await Yarn.findById(data.yarnId);
    if (!yarn) return fail('That yarn no longer exists. Pick another one.', 404);

    const sameYarn = String(product.yarnId) === String(yarn._id);
    const oldGrams = product.yarnQuantityUsed;

    // What the basket would hold if this product had never been made.
    const availableGrams = round2(yarn.quantity + (sameYarn ? oldGrams : 0));
    const newGrams = round2((data.yarnPercentageUsed / 100) * availableGrams);

    if (newGrams <= 0) return fail('That percentage works out to 0 g of yarn.');
    if (newGrams > availableGrams) {
      return fail('Not enough ' + yarn.name + ' left. Only ' + availableGrams + ' g available.');
    }

    if (sameYarn) {
      const change = round2(oldGrams - newGrams); // positive = giving grams back
      const updated = await Yarn.findOneAndUpdate(
        { _id: yarn._id, quantity: { $gte: Math.max(0, -change) } },
        { $inc: { quantity: change } },
        { new: true }
      );
      if (!updated) return fail('Not enough ' + yarn.name + ' left for that change.');
    } else {
      // Give the old yarn its grams back...
      await Yarn.updateOne({ _id: product.yarnId }, { $inc: { quantity: oldGrams } });
      // ...then take from the new yarn.
      const updated = await Yarn.findOneAndUpdate(
        { _id: yarn._id, quantity: { $gte: newGrams } },
        { $inc: { quantity: -newGrams } },
        { new: true }
      );
      if (!updated) {
        // Could not take from the new yarn, so undo the give-back and stop.
        await Yarn.updateOne({ _id: product.yarnId }, { $inc: { quantity: -oldGrams } });
        return fail('Not enough ' + yarn.name + ' left. Only ' + round2(yarn.quantity) + ' g available.');
      }
    }

    product.name = data.name;
    product.yarnId = yarn._id;
    product.yarnName = yarn.name;
    product.yarnType = yarn.type;
    product.yarnPercentageUsed = data.yarnPercentageUsed;
    product.yarnQuantityUsed = newGrams;
    product.yarnCost = costOfGrams(yarn, newGrams);
    product.hours = data.hours;
    await product.save();

    return Response.json(product);
  } catch (error) {
    return serverError(error, 'Could not update this product. Please try again.');
  }
}

// Deleting a product returns exactly the grams it took.
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await connectDB();

    const product = await Product.findById(id);
    if (!product) return fail('That product no longer exists.', 404);

    await Yarn.updateOne({ _id: product.yarnId }, { $inc: { quantity: product.yarnQuantityUsed } });
    await Product.findByIdAndDelete(id);

    return Response.json({ ok: true, returnedGrams: product.yarnQuantityUsed });
  } catch (error) {
    return serverError(error, 'Could not delete this product. Please try again.');
  }
}
