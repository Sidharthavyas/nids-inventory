'use client';

// Shrinks a photo from the phone's camera/gallery before upload: longest side 1600 px, JPEG.
// A 4 MB camera photo becomes roughly 150–300 KB, which keeps the database small and uploads fast.
const MAX_SIDE = 1600;
const QUALITY = 0.82;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read "' + file.name + '". Try a JPG or PNG photo.'));
    };
    img.src = url;
  });
}

export async function shrinkImage(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('"' + (file && file.name) + '" is not a photo.');
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // White behind transparent PNGs, since JPEG has no transparency.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return { data: canvas.toDataURL('image/jpeg', QUALITY), width, height };
}
