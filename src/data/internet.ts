import { MIN_SIDE } from './image';
import { isRecord } from './settings';

/**
 * The only network code in the app besides AI generation (see aiPack.ts). It runs
 * when the host looks for a picture in the pack editor, never during a game.
 */

/** A picture found on the internet, not yet downloaded */
export interface FoundImage {
  /** What the picture is called where it was found */
  title: string;
  /** A small version, for showing a list of results */
  thumbUrl: string;
  /** The version to download and crop */
  url: string;
}

export class ImageFetchError extends Error {}

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
// Wikimedia serves pictures only at a fixed set of widths; other widths are refused.
/** Width asked for when downloading: enough for a sharp 1000px square after cropping */
const DOWNLOAD_WIDTH = 1920;
const THUMB_WIDTH = 330;
/** The width part of a Wikimedia thumbnail address, as in ".../1920px-Name.jpg" */
const WIDTH_IN_URL = /\/\d+px-/;
const SEARCH_LIMIT = 24;

const pagesOf = (json: unknown): Record<string, unknown>[] => {
  const query = isRecord(json) && isRecord(json.query) ? json.query : {};
  const pages = isRecord(query.pages) ? Object.values(query.pages) : [];
  return pages.filter(isRecord).sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
};

/** "File:Red panda.jpg" -> "Red panda" */
const fileTitle = (title: string) => title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');

/** Reads a Wikimedia Commons file search. Results with no usable picture are left out. */
export function parseCommonsResults(json: unknown): FoundImage[] {
  const found: FoundImage[] = [];
  for (const page of pagesOf(json)) {
    const info = Array.isArray(page.imageinfo) ? page.imageinfo[0] : undefined;
    if (!isRecord(info) || typeof page.title !== 'string') continue;
    // thumburl is a JPEG or PNG at the asked width, also for formats a browser cannot crop.
    const url = typeof info.thumburl === 'string' ? info.thumburl : info.url;
    if (typeof url !== 'string') continue;
    found.push({
      title: fileTitle(page.title),
      url,
      thumbUrl: url.replace(WIDTH_IN_URL, `/${THUMB_WIDTH}px-`),
    });
  }
  return found;
}

/** Reads a Wikipedia page-image lookup: the lead picture of the first page that has one. */
export function parsePageImage(json: unknown): FoundImage | null {
  for (const page of pagesOf(json)) {
    const thumbnail = isRecord(page.thumbnail) ? page.thumbnail : {};
    if (typeof thumbnail.source === 'string' && typeof page.title === 'string') {
      return { title: page.title, url: thumbnail.source, thumbUrl: thumbnail.source };
    }
  }
  return null;
}

/**
 * Wikimedia reports a failure inside an ordinary reply. Returns its error code, or
 * null when the reply is a real answer.
 */
export function apiErrorCode(json: unknown): string | null {
  if (!isRecord(json) || !isRecord(json.error)) return null;
  return typeof json.error.code === 'string' ? json.error.code : 'unknown';
}

/** Tries after the first, when the search says it is too busy */
const RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 8000;
/** Gap between picture lookups when many are made in a row, to stay within Wikimedia's limits */
export const LOOKUP_GAP_MS = 1000;

export const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

async function getJson(
  api: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> {
  // origin=* asks Wikimedia to allow the request from any site, without cookies.
  const search = new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params });
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${api}?${search}`, { signal, referrerPolicy: 'no-referrer' });
    // 429 and 503 mean too many requests or an overloaded server: worth another try.
    const overloaded = response.status === 429 || response.status === 503;
    if (!response.ok && !overloaded) throw new ImageFetchError('The search could not be reached.');
    if (!overloaded) {
      const json: unknown = await response.json();
      const code = apiErrorCode(json);
      if (code === null) return json;
      // The search is often busy for a moment; anything else will not pass on a retry.
      if (!code.includes('busy') && code !== 'ratelimited') {
        throw new ImageFetchError('The search did not work. Try other words.');
      }
    }
    if (attempt >= RETRIES) {
      throw new ImageFetchError('The picture search is busy right now. Try again in a moment.');
    }
    // Wikimedia may say how long to wait; keep to it, within reason.
    const asked = Number(response.headers.get('retry-after')) * 1000;
    const wait = RETRY_DELAY_MS * (attempt + 1);
    await pause(asked > 0 ? Math.min(Math.max(asked, wait), MAX_RETRY_DELAY_MS) : wait, signal);
  }
}

/** Searches Wikimedia Commons for pictures. */
export async function searchCommons(
  query: string,
  signal?: AbortSignal,
  limit = SEARCH_LIMIT,
): Promise<FoundImage[]> {
  const json = await getJson(
    COMMONS_API,
    {
      generator: 'search',
      gsrsearch: `${query} filetype:bitmap|drawing`,
      gsrnamespace: '6',
      gsrlimit: String(limit),
      prop: 'imageinfo',
      iiprop: 'url',
      iiurlwidth: String(DOWNLOAD_WIDTH),
    },
    signal,
  );
  return parseCommonsResults(json);
}

const pageImage = (licence: 'free' | 'any') => ({
  prop: 'pageimages',
  piprop: 'thumbnail',
  pithumbsize: String(DOWNLOAD_WIDTH),
  pilicense: licence,
});

/**
 * The best picture for an answer: the lead picture of its Wikipedia article, then of
 * the first article a search finds, then the first Wikimedia Commons result. Freely
 * licensed pictures come first: with any licence allowed, an article often leads with
 * a logo or a poster instead of a photo, which is used only when there is nothing else.
 */
export async function findPicture(
  wikipediaTitle: string,
  answer: string,
  category: string,
): Promise<FoundImage | null> {
  const article = { titles: wikipediaTitle || answer, redirects: '1' };
  const search = { generator: 'search', gsrsearch: `${answer} ${category}`, gsrlimit: '3' };
  const lookups = [
    { ...pageImage('free'), ...article },
    { ...pageImage('any'), ...article },
    { ...pageImage('any'), ...search },
  ];
  for (const lookup of lookups) {
    const found = parsePageImage(await getJson(WIKIPEDIA_API, lookup));
    if (found) return found;
  }
  return (await searchCommons(answer, undefined, 1))[0] ?? null;
}

const OPENVERSE_API = 'https://api.openverse.org/v1/images/';
/** The most results Openverse gives in one reply without an account */
const OPENVERSE_LIMIT = 20;

/** A Flickr picture address: ".../<id>_<secret>_b.jpg", where the last part is the size */
const FLICKR_PICTURE =
  /^(https:\/\/live\.staticflickr\.com\/.+\/\d+_[0-9a-f]+)(?:_[a-z0-9])?\.(jpg|png)$/;

/** A small version of a picture for the results list, where its site offers one. */
const smallVersion = (url: string) => url.replace(FLICKR_PICTURE, '$1_n.$2');

/**
 * Reads an Openverse image search. Pictures stated to be under the smallest allowed
 * size are left out. Pictures are taken from the site that holds them: Openverse's
 * own copies are closed to web pages.
 */
export function parseOpenverseResults(json: unknown): FoundImage[] {
  const results = isRecord(json) && Array.isArray(json.results) ? json.results : [];
  const found: FoundImage[] = [];
  for (const item of results) {
    if (!isRecord(item)) continue;
    const { title, url, width, height } = item;
    if (typeof url !== 'string') continue;
    const tooSmall =
      (typeof width === 'number' && width < MIN_SIDE) ||
      (typeof height === 'number' && height < MIN_SIDE);
    if (tooSmall) continue;
    found.push({
      title: typeof title === 'string' && title.trim() !== '' ? title.trim() : 'Untitled',
      url,
      thumbUrl: smallVersion(url),
    });
  }
  return found;
}

/**
 * Searches Openverse: openly licensed pictures from Flickr and many other sites.
 * Results are not filtered: the search returns everything Openverse has for the words.
 */
export async function searchOpenverse(query: string, signal?: AbortSignal): Promise<FoundImage[]> {
  const search = new URLSearchParams({
    q: query,
    page_size: String(OPENVERSE_LIMIT),
    // Openverse's name for "do not filter the results"
    mature: 'true',
  });
  const response = await fetch(`${OPENVERSE_API}?${search}`, {
    signal,
    referrerPolicy: 'no-referrer',
  });
  if (response.status === 429) {
    throw new ImageFetchError(
      'Openverse allows only a few searches a day from one network, and they are used up. Search Wikimedia Commons, or try again tomorrow.',
    );
  }
  if (!response.ok) throw new ImageFetchError('The search could not be reached.');
  return parseOpenverseResults(await response.json());
}

/** Downloads a picture. Fails when the site does not let other sites read its images. */
export async function fetchImage(url: string, signal?: AbortSignal): Promise<Blob> {
  let address: URL;
  try {
    address = new URL(url.trim());
  } catch {
    throw new ImageFetchError('That is not a web address.');
  }
  if (address.protocol !== 'https:' && address.protocol !== 'http:') {
    throw new ImageFetchError('That is not a web address.');
  }
  let blob: Blob;
  try {
    const response = await fetch(address, { signal, referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(String(response.status));
    blob = await response.blob();
  } catch {
    throw new ImageFetchError(
      'This site does not let its pictures be saved from here. Download the picture, then use Add image.',
    );
  }
  if (!blob.type.startsWith('image/')) {
    throw new ImageFetchError(
      'That address is a web page, not a picture. Copy the address of the picture itself.',
    );
  }
  return blob;
}
