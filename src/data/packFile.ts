import { normalisePack, UNTITLED_PACK } from './packs';
import { isRecord } from './settings';
import type { CropArea, Pack, Round } from './types';

const FORMAT = 'sneak-peek-pack';
const VERSION = 1;
/** The start of an image data URL. The base64 after it is checked by decoding it. */
const DATA_URL_START = /^data:(image\/(?:jpeg|png|webp));base64,/;
const CHUNK = 0x8000;

/** An import problem with a message that can be shown to the admin. */
export class PackFileError extends Error {}

// Browsers that have the built-in base64 methods convert a large picture many times
// faster with them. The loops below are for those that do not.
type NativeEncode = { toBase64?: () => string };
type NativeDecode = { fromBase64?: (text: string) => Uint8Array<ArrayBuffer> };

function bytesToBase64(bytes: Uint8Array): string {
  const native = (bytes as NativeEncode).toBase64;
  if (typeof native === 'function') return native.call(bytes);
  let binary = '';
  // In chunks: one call with every byte as an argument would overflow the stack.
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/** Throws when the text is not base64. */
function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  const native = (Uint8Array as NativeDecode).fromBase64;
  if (typeof native === 'function') return native.call(Uint8Array, text);
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return `data:${blob.type || 'image/jpeg'};base64,${bytesToBase64(bytes)}`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = DATA_URL_START.exec(dataUrl);
  if (!match?.[1]) return null;
  const base64 = dataUrl.slice(match[0].length);
  if (base64 === '') return null;
  try {
    return new Blob([base64ToBytes(base64)], { type: match[1] });
  } catch {
    return null;
  }
}

/** The text of a pack's export file: JSON with the images embedded as base64. */
export async function exportPack(pack: Pack): Promise<string> {
  const rounds = await Promise.all(
    pack.rounds.map(async (round) => ({
      answer: round.answer,
      description: round.description,
      image: await blobToDataUrl(round.image),
      // The uncropped picture, so the reveal can zoom out and the crop can be adjusted.
      ...(round.source
        ? { source: { image: await blobToDataUrl(round.source.image), area: round.source.area } }
        : {}),
    })),
  );
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    name: pack.name,
    category: pack.category.trim(),
    rounds,
  });
}

function parseArea(value: unknown): CropArea | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height } = value;
  const numbers = [x, y, width, height];
  if (!numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)) {
    return null;
  }
  const [ax, ay, aw, ah] = numbers;
  if (ax === undefined || ay === undefined || !aw || !ah) return null;
  return { x: ax, y: ay, width: aw, height: ah };
}

/** The uncropped picture is optional: older files lack it, and a bad one is left out. */
function parseSource(value: unknown): Round['source'] {
  if (!isRecord(value) || typeof value.image !== 'string') return undefined;
  const image = dataUrlToBlob(value.image);
  const area = parseArea(value.area);
  return image && area ? { image, area } : undefined;
}

/** Builds a pack from an export file. It always gets new ids, so it never replaces a pack. */
export function importPack(fileText: string): Pack {
  let data: unknown;
  try {
    data = JSON.parse(fileText);
  } catch {
    data = null;
  }
  if (!isRecord(data) || data.format !== FORMAT || !Array.isArray(data.rounds)) {
    throw new PackFileError('This is not a Sneak Peek pack file.');
  }
  if (data.version !== VERSION) {
    throw new PackFileError('This pack file was made by a different version of Sneak Peek.');
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  // Older files carry a category on each image; normalisePack folds those into the pack's.
  const rounds = data.rounds.map((entry: unknown, index): Round & { category?: string } => {
    const image = isRecord(entry) && typeof entry.image === 'string' ? dataUrlToBlob(entry.image) : null;
    if (!isRecord(entry) || !image) {
      throw new PackFileError(`Image ${index + 1} in this pack file is damaged.`);
    }
    const source = parseSource(entry.source);
    return {
      id: crypto.randomUUID(),
      image,
      ...(source ? { source } : {}),
      answer: text(entry.answer),
      description: text(entry.description),
      ...(text(entry.category) ? { category: text(entry.category) } : {}),
    };
  });
  return normalisePack({
    id: crypto.randomUUID(),
    name: text(data.name),
    category: text(data.category),
    rounds,
  });
}

export function packFileName(pack: Pack): string {
  const slug = (pack.name.trim() || UNTITLED_PACK)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'pack'}.sneak-peek.json`;
}
