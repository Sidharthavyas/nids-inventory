import connectDB from '@/lib/mongodb';
import Yarn from '@/models/Yarn';
import Product from '@/models/Product';
import { fail, serverError, text, toNumber, round2 } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

// Checks the fields that come from the product form.
export function validateProduct(body) {
  const name = text(body.name);
  const yarnId = text(body.yarnId);
  const yarnPercentageUsed = toNumber(body.yarnPercentageUsed);
  const hours = toNumber(body.hours);

  if (!name) return { error: 'Product name is required.' };
  if (!yarnId) return { error: 'Please choose a yarn for this product.' };
  if (Number.isNaN(yarnPercentageUsed)) return { error: 'Enter how much of the yarn you used.' };
  if (yarnPercentageUsed <= 0 || yarnPercentageUsed > 100) {
    return { error: 'Yarn used must be between 0 and 100%.' };
  }
  if (Number.isNaN(hours) || hours < 0) return { error: 'Hours cannot be negative.' };

  return {
    data: {
      name,
      yarnId,
      yarnPercentageUsed: round2(yarnPercentageUsed),
      hours: round2(hours),
    },
  };
}

// Cost of the grams used, worked out from the yarn's own price.
// One ball costs `price` and weighs `weight` grams, so a gram costs price / weight.
export function costOfGrams(yarn, gramsUsed) {
  return round2((gramsUsed * yarn.price) / yarn.weight);
}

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

    const yarn = await Yarn.findById(data.yarnId);
    if (!yarn) return fail('That yarn no longer exists. Pick another one.', 404);
    if (yarn.quantity <= 0) return fail('There is no ' + yarn.name + ' left in your inventory.');

    // Percentage is of what is actually left in the basket right now.
    const gramsUsed = round2((data.yarnPercentageUsed / 100) * yarn.quantity);
    if (gramsUsed <= 0) return fail('That percentage works out to 0 g of yarn.');

    // Deduct first, with a guard so two requests can never take the same grams twice.
    const updatedYarn = await Yarn.findOneAndUpdate(
      { _id: yarn._id, quantity: { $gte: gramsUsed } },
      { $inc: { quantity: -gramsUsed } },
      { new: true }
    );

    if (!updatedYarn) {
      return fail('Not enough ' + yarn.name + ' left. Only ' + round2(yarn.quantity) + ' g available.');
    }

    try {
      const product = await Product.create({
        name: data.name,
        yarnId: yarn._id,
        yarnName: yarn.name,
        yarnType: yarn.type,
        yarnPercentageUsed: data.yarnPercentageUsed,
        yarnQuantityUsed: gramsUsed,
        yarnCost: costOfGrams(yarn, gramsUsed),
        hours: data.hours,
      });
      return Response.json(product, { status: 201 });
    } catch (createError) {
      // The product failed to save, so put the yarn back where it was.
      await Yarn.updateOne({ _id: yarn._id }, { $inc: { quantity: gramsUsed } });
      throw createError;
    }
  } catch (error) {
    return serverError(error, 'Could not save this product. Your yarn inventory was not changed.');
  }
}
