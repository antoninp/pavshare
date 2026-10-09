/** Getting a screenshot into shape before Tesseract reads it. */

export const TARGET_WIDTH = 1800;

const MAX_SCALE = 4;

const MAX_PIXELS = 16_000_000;

export const BLACK_POINT = 30;
export const WHITE_POINT = 215;

export function ocrScale(width: number, height: number, targetWidth = TARGET_WIDTH): number {
  if (width <= 0 || height <= 0) return 1;
  const wanted = Math.min(MAX_SCALE, Math.max(1, targetWidth / width));
  const fits = Math.sqrt(MAX_PIXELS / (width * height));
  return Math.min(wanted, fits);
}

export function stretchLevels(
  pixels: Uint8ClampedArray,
  black = BLACK_POINT,
  white = WHITE_POINT,
): void {
  const range = white - black;
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
    const value = ((grey - black) * 255) / range;
    pixels[i] = value;
    pixels[i + 1] = value;
    pixels[i + 2] = value;
  }
}

export async function prepareForOcr(
  file: File,
  targetWidth = TARGET_WIDTH,
): Promise<HTMLCanvasElement | File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = ocrScale(bitmap.width, bitmap.height, targetWidth);
    if (scale < 1) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      bitmap.close();
      return file;
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    stretchLevels(image.data);
    context.putImageData(image, 0, 0);
    return canvas;
  } catch {
    return file;
  }
}
