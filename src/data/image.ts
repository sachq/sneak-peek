import type { CropArea } from './types';

const TARGET_SIZE = 1000;
const JPEG_QUALITY = 0.9;
/** Longest side of the uncropped picture kept for later adjusting */
const SOURCE_LIMIT = 3000;

/**
 * Shortest side, in pixels, a picture needs so that it stays sharp on a big screen.
 * A smaller one is still accepted, down to FALLBACK_MIN_SIDE, and the host is told it
 * may look soft.
 */
export const MIN_SIDE = 500;
/**
 * The smallest side accepted for a picture, whether the host adds it or it is found
 * in bulk. How far the host zooms in when cropping is theirs to decide.
 */
export const FALLBACK_MIN_SIDE = 300;
export const TOO_SMALL_MESSAGE = `This picture is too small. It needs to be at least ${FALLBACK_MIN_SIDE}×${FALLBACK_MIN_SIDE} pixels.`;

/** Thrown when a picture is smaller than the smallest size allowed */
export class TooSmallError extends Error {
  constructor() {
    super(TOO_SMALL_MESSAGE);
  }
}

/** Whether a picture of this size can give a square of at least the smallest size allowed. */
export function isBigEnough(width: number, height: number): boolean {
  return Math.min(width, height) >= FALLBACK_MIN_SIDE;
}

/** The width and height of a picture file, in pixels. Fails for a file that is not a picture. */
export async function pictureSize(picture: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(picture);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Whether a picture file is at least the minimum size. A file that cannot be read gives false. */
export async function pictureIsBigEnough(picture: Blob): Promise<boolean> {
  return pictureSize(picture).then(
    ({ width, height }) => isBigEnough(width, height),
    () => false,
  );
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

/** How far down the spare height of a tall picture a portrait's square starts */
const PORTRAIT_LIFT = 0.15;

/**
 * The square to cut from a picture of a person. A tall portrait has the face above
 * the middle, so the square sits near the top; a wide picture is cut in the middle.
 */
export function portraitSquare(width: number, height: number): CropArea {
  const area = centreSquare(width, height);
  return height > width ? { ...area, y: Math.round((height - width) * PORTRAIT_LIFT) } : area;
}

/**
 * Crops a picture to a square without asking, for images added in bulk: the middle
 * square, or for a person the square near the top. Refuses a picture whose shortest
 * side is under `minSide`.
 */
export async function cropCentre(
  picture: Blob,
  { minSide = FALLBACK_MIN_SIDE, portrait = false } = {},
): Promise<{ image: Blob; source: { image: Blob; area: CropArea } }> {
  const kept = await prepareSource(picture);
  const url = URL.createObjectURL(kept);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (Math.min(width, height) < minSide) throw new TooSmallError();
    const area = portrait ? portraitSquare(width, height) : centreSquare(width, height);
    return { image: await cropToSquare(url, area), source: { image: kept, area } };
  } finally {
    URL.revokeObjectURL(url);
  }
}
