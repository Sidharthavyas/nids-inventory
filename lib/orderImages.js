// Server-side checks for order photos.
export const MAX_IMAGES_PER_ORDER = 6;
// After shrinking in the browser a photo is far smaller; this only stops a huge upload.
export const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Magic bytes, so a renamed file of another kind is refused.
function sniff(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(png)) return 'image/png';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return '';
}

// { data: 'data:image/jpeg;base64,…', width, height } → { error } or { image }
export function readImageUpload(body) {
  const match = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body && body.data ? body.data : ''));
  if (!match || !TYPES.includes(match[1])) return { error: 'Choose a JPG, PNG or WebP photo.' };
  const data = Buffer.from(match[2], 'base64');
  if (data.length === 0) return { error: 'That photo is empty.' };
  if (data.length > MAX_IMAGE_BYTES) return { error: 'That photo is too large. Please choose a smaller one.' };
  const contentType = sniff(data);
  if (!contentType) return { error: 'That file is not a photo we can read.' };
  const dim = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 20000 ? Math.round(Number(v)) : 0);
  return { image: { data, contentType, size: data.length, width: dim(body.width), height: dim(body.height) } };
}
