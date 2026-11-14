import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import OrderImage from '@/models/OrderImage';
import { fail, serverError } from '@/lib/helpers';

export const dynamic = 'force-dynamic';

// GET → the photo itself. Ids are never reused and photos are never changed in place,
// so the browser (and the app) can keep it cached.
export async function GET(request, { params }) {
  try {
    const { imageId } = await params;
    if (!mongoose.isValidObjectId(imageId)) return fail('Photo not found.', 404);
    await connectDB();
    const image = await OrderImage.findById(imageId).select('data contentType').lean();
    if (!image) return fail('Photo not found.', 404);
    const raw = image.data;
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw.buffer ? raw.buffer : raw);
    return new Response(bytes, {
      headers: {
        'Content-Type': image.contentType || 'image/jpeg',
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return serverError(error, 'Could not load the photo.');
  }
}
