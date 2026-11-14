import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Customer from '@/models/Customer';
import OrderImage from '@/models/OrderImage';
import { fail, serverError } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

// DELETE → removes one photo from the order.
export async function DELETE(request, { params }) {
  try {
    const { id, imageId } = await params;
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(imageId)) {
      return fail('That photo no longer exists.', 404);
    }
    await connectDB();
    const updated = await Customer.findByIdAndUpdate(id, { $pull: { images: { _id: imageId } } }, { new: true })
      .select('images')
      .lean();
    if (!updated) return fail('That order no longer exists.', 404);
    await OrderImage.deleteOne({ _id: imageId, customerId: id });
    return Response.json({ images: updated.images });
  } catch (error) {
    return serverError(error, 'Could not remove the photo. Please try again.');
  }
}
