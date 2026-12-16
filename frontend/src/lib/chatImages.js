export const MAX_IMAGES = 4;
const MAX_SIDE = 1600;
const MAX_DATA_URL = 5_500_000;
const ACCEPTED = /^image\/(png|jpeg|webp|gif)$/;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('That image could not be read.'));
    image.src = src;
  });
}

// Shrinks an image so it stays small in browser storage and in requests.
export async function imageToDataUrl(file) {
  if (!file || !ACCEPTED.test(file.type)) throw new Error('Only PNG, JPEG, WebP or GIF images can be attached.');
  const source = URL.createObjectURL(file);
  try {
    const image = await loadImage(source);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale)), height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (file.type === 'image/png') {
      context.drawImage(image, 0, 0, width, height);
      const png = canvas.toDataURL('image/png');
      if (png.length <= 2_500_000) return png;
    }
    context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const quality of [0.86, 0.72, 0.55]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.length <= MAX_DATA_URL) return jpeg;
    }
    throw new Error('That image is too large to attach.');
  } finally { URL.revokeObjectURL(source); }
}

export function imageFiles(list) {
  return Array.from(list || []).filter(file => file && file.type?.startsWith('image/'));
}
