import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import OrderImage from '@/models/OrderImage';
import { fail, serverError } from '@/lib/helpers';
import { MAX_IMAGES_PER_ORDER, readImageUpload } from '@/lib/orderImages';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const tooMany = 'An order can have at most ' + MAX_IMAGES_PER_ORDER + ' photos.';

// POST { data: 'data:image/jpeg;base64,…', width, height } → adds one photo to the order.
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail('That order no longer exists.', 404);
    const { error, image } = readImageUpload(await request.json());
    if (error) return fail(error);

    await connectDB();
    const customer = await Customer.findById(id).select('images').lean();
    if (!customer) return fail('That order no longer exists.', 404);
    if ((customer.images || []).length >= MAX_IMAGES_PER_ORDER) return fail(tooMany);

    const saved = await OrderImage.create({ ...image, customerId: id });
    const entry = { _id: saved._id, width: image.width, height: image.height };
    // Guarded so two uploads at the same moment cannot go past the limit.
    const slot = 'images.' + (MAX_IMAGES_PER_ORDER - 1);
    const updated = await Customer.findOneAndUpdate(
      { _id: id, [slot]: { $exists: false } },
      { $push: { images: entry } },
      { new: true }
    )
      .select('images')
      .lean();
    if (!updated) {
      await OrderImage.deleteOne({ _id: saved._id });
      return fail(tooMany);
    }
    return Response.json({ image: entry, images: updated.images }, { status: 201 });
  } catch (error) {
    return serverError(error, 'Could not save the photo. Please try again.');
  }
}
