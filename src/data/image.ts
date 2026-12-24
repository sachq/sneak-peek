import type { CropArea } from './types';

const TARGET_SIZE = 1000;
const JPEG_QUALITY = 0.9;
/** Longest side of the uncropped picture kept for later adjusting */
const SOURCE_LIMIT = 3000;

/** Shortest side, in pixels, a picture needs so that it stays sharp on a big screen */
export const MIN_SIDE = 500;
export const TOO_SMALL_MESSAGE = `This picture is too small. It needs to be at least ${MIN_SIDE}×${MIN_SIDE} pixels.`;

/** Thrown when a picture is smaller than the minimum */
export class TooSmallError extends Error {
  constructor() {
    super(TOO_SMALL_MESSAGE);
  }
}

/** Whether a picture of this size can give a square of at least the minimum size. */
export function isBigEnough(width: number, height: number): boolean {
  return Math.min(width, height) >= MIN_SIDE;
}

/**
 * How far the crop tool may zoom in on a picture of this size before the chosen
 * square drops below the minimum; never under 1 or over the limit given.
 */
export function maxZoomFor(width: number, height: number, limit: number): number {
  const zoom = Math.floor((Math.min(width, height) / MIN_SIDE) * 100) / 100;
  return Math.max(1, Math.min(limit, zoom));
}

/** Whether a picture file is at least the minimum size. A file that cannot be read gives false. */
export async function pictureIsBigEnough(picture: Blob): Promise<boolean> {
  const url = URL.createObjectURL(picture);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return isBigEnough(image.naturalWidth, image.naturalHeight);
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not save the image'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

/** The picture to keep for later adjusting: the file itself, scaled down if it is very large. */
export async function prepareSource(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (longest <= SOURCE_LIMIT) return file;

    const scale = SOURCE_LIMIT / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await toJpeg(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Cuts the chosen square out of an image and scales it down to at most 1000x1000. */
export async function cropToSquare(sourceUrl: string, area: CropArea): Promise<Blob> {
  const image = new Image();
  image.src = sourceUrl;
  await image.decode();

  const size = Math.max(1, Math.min(TARGET_SIZE, Math.round(area.width)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  // JPEG has no transparency, so transparent areas would otherwise turn black.
  context.fillStyle = 'white';
  context.fillRect(0, 0, size, size);
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, size, size);

  return toJpeg(canvas);
}

/** The largest square in the middle of a picture. */
export function centreSquare(width: number, height: number): CropArea {
  const size = Math.min(width, height);
  return {
    x: Math.round((width - size) / 2),
    y: Math.round((height - size) / 2),
    width: size,
    height: size,
  };
}

/** Crops a picture to its middle square without asking, for images added in bulk. Refuses one that is too small. */
export async function cropCentre(
  picture: Blob,
): Promise<{ image: Blob; source: { image: Blob; area: CropArea } }> {
  const kept = await prepareSource(picture);
  const url = URL.createObjectURL(kept);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!isBigEnough(image.naturalWidth, image.naturalHeight)) throw new TooSmallError();
    const area = centreSquare(image.naturalWidth, image.naturalHeight);
    return { image: await cropToSquare(url, area), source: { image: kept, area } };
  } finally {
    URL.revokeObjectURL(url);
  }
}
