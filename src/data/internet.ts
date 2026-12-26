import { answerKey, type IdeaKind } from './aiPack';
import { FALLBACK_MIN_SIDE } from './image';
import { isRecord } from './settings';

/**
 * All the network code for finding pictures; the only other network code is AI
 * generation (aiPack.ts) and sync. It runs when the host looks for a picture in the
 * pack editor, never during a game, and goes straight from this browser.
 *
 * Every place pictures are searched is a PictureSource in PICTURE_SOURCES, at the end
 * of this file. The screens and the AI fill read that list, so a new source is one more
 * entry there: its name, whether it needs the host's own key, the kinds of answer it is
 * best for, and its search.
 */

/** A picture found on the internet, not yet downloaded */
export interface FoundImage {
  /** What the picture is called where it was found */
  title: string;
  /** A small version, for showing a list of results */
  thumbUrl: string;
  /** The version to download and crop */
  url: string;
  /**
   * Set when the picture is known to be of the answer it was looked up for: it leads
   * the answer's own article or carries the answer's name. A picture merely found by
   * searching for the answer may show someone or something else.
   */
  sure?: boolean;
}

/** "Jaws (film)" -> "Jaws": what a title names, without the note that tells it apart */
const withoutNote = (title: string) => title.replace(/\s*\([^)]*\)\s*$/, '');

/** Whether a title is the answer's own name: "Jaws (film)" names "Jaws", "Jaws 2" does not. */
export function namesAnswer(title: string, answer: string): boolean {
  const key = answerKey(answer);
  return key !== '' && answerKey(withoutNote(title)) === key;
}

/** Whether a title has every word of the answer in it, in any order. */
export function mentionsAnswer(title: string, answer: string): boolean {
  const words = (text: string) =>
    text
      .split(/[^\p{L}\p{N}]+/u)
      .map(answerKey)
      .filter(Boolean);
  const inTitle = new Set(words(title));
  const wanted = words(answer);
  return wanted.length > 0 && wanted.every((word) => inTitle.has(word));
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

/** How many Wikimedia Commons results are offered after the article pictures */
const COMMONS_CANDIDATES = 5;
/** How many are asked for, since those that do not mention the answer are dropped */
const COMMONS_SEARCHED = 12;

/**
 * Pictures for an answer, best guess first: the lead picture of its Wikipedia article,
 * then of an article a search finds under the answer's own name, then Wikimedia Commons
 * files that mention the answer. The article pictures are sure to be of the answer; a
 * Commons file may show something else that shares the name, so it is offered as unsure.
 * Freely licensed pictures come first: with any licence allowed, an article often leads
 * with a logo or a poster instead of a photo, which is offered only after the free one.
 * Each lookup is made only when the caller asks for another picture, and a lookup that
 * fails is passed over.
 */
export async function* picturesFor(
  wikipediaTitle: string,
  answer: string,
  category: string,
): AsyncGenerator<FoundImage> {
  const article = { titles: wikipediaTitle || answer, redirects: '1' };
  const search = { generator: 'search', gsrsearch: `${answer} ${category}`, gsrlimit: '3' };
  const lookups = [
    { ...pageImage('free'), ...article },
    { ...pageImage('any'), ...article },
    { ...pageImage('any'), ...search },
  ];
  for (const lookup of lookups) {
    const found = await getJson(WIKIPEDIA_API, lookup).then(parsePageImage, () => null);
    // A searched-for article counts only under the answer's own name: a search for a
    // person also finds their films and their family.
    if (found && (lookup !== lookups[2] || namesAnswer(found.title, answer))) {
      yield { ...found, sure: true };
    }
  }
  const files = await searchCommons(answer, undefined, COMMONS_SEARCHED).catch(() => []);
  yield* files.filter((file) => mentionsAnswer(file.title, answer)).slice(0, COMMONS_CANDIDATES);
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
      (typeof width === 'number' && width < FALLBACK_MIN_SIDE) ||
      (typeof height === 'number' && height < FALLBACK_MIN_SIDE);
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

// TMDB (themoviedb.org): pictures of people, films and TV shows, with the host's own key.

const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_PICTURES = 'https://image.tmdb.org/t/p';
/** TMDB's names for picture sizes: the full picture, and small ones for a list of results */
const FULL = 'original';
const SMALL_PORTRAIT = 'w185';
const SMALL_WIDE = 'w300';

/** The kinds of answer TMDB holds pictures of */
export type TmdbKind = Exclude<IdeaKind, 'other'>;
const SEARCH_PATH: Record<TmdbKind, string> = { person: 'person', film: 'movie', tv: 'tv' };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The picture for one TMDB result, or null when it has none. A person gives their
 * portrait. A film or show gives a still from it, which, unlike its poster, does not
 * print the title; the poster is used only when there is no still.
 */
function pictureOf(item: unknown, kind: TmdbKind): FoundImage | null {
  if (!isRecord(item)) return null;
  const title = text(item.name) || text(item.title) || 'Untitled';
  const portrait = kind === 'person' ? text(item.profile_path) : '';
  const still = kind === 'person' ? '' : text(item.backdrop_path);
  const poster = kind === 'person' ? '' : text(item.poster_path);
  const path = portrait || still || poster;
  if (!path.startsWith('/')) return null;
  const small = still ? SMALL_WIDE : SMALL_PORTRAIT;
  return {
    title,
    url: `${TMDB_PICTURES}/${FULL}${path}`,
    thumbUrl: `${TMDB_PICTURES}/${small}${path}`,
  };
}

const kindOf = (mediaType: unknown): TmdbKind | null =>
  mediaType === 'person'
    ? 'person'
    : mediaType === 'movie'
      ? 'film'
      : mediaType === 'tv'
        ? 'tv'
        : null;

/**
 * Reads a TMDB search. With a kind, every result is of that kind; without one the
 * search was across all three and each result says what it is. Results with no picture
 * are left out.
 */
export function parseTmdbResults(json: unknown, kind?: TmdbKind): FoundImage[] {
  const results = isRecord(json) && Array.isArray(json.results) ? json.results : [];
  const found: FoundImage[] = [];
  for (const item of results) {
    const itemKind = kind ?? (isRecord(item) ? kindOf(item.media_type) : null);
    const picture = itemKind ? pictureOf(item, itemKind) : null;
    if (picture) found.push(picture);
  }
  return found;
}

/**
 * How a key is sent. TMDB gives each account two: a short API key, which goes in the
 * address, and a long access token, which goes in a header.
 */
export function tmdbRequest(
  path: string,
  params: Record<string, string>,
  key: string,
): { url: string; headers: Record<string, string> } {
  const token = key.trim();
  const isToken = token.startsWith('eyJ');
  const search = new URLSearchParams(isToken ? params : { ...params, api_key: token });
  return {
    url: `${TMDB_API}${path}?${search}`,
    headers: isToken ? { Authorization: `Bearer ${token}` } : {},
  };
}

/**
 * Searches TMDB for pictures. Without a kind it looks across people, films and TV
 * shows at once. Results are not filtered: the search returns everything TMDB has.
 */
export async function searchTmdb(
  query: string,
  key: string,
  kind?: TmdbKind,
  signal?: AbortSignal,
): Promise<FoundImage[]> {
  const path = `/search/${kind ? SEARCH_PATH[kind] : 'multi'}`;
  // TMDB's name for "do not filter the results"
  const { url, headers } = tmdbRequest(path, { query, include_adult: 'true' }, key);
  const response = await fetch(url, { headers, signal, referrerPolicy: 'no-referrer' });
  if (response.status === 401) {
    throw new ImageFetchError('TMDB did not accept the key. Check it in Settings.');
  }
  if (response.status === 429) {
    throw new ImageFetchError('TMDB is limiting requests right now. Try again in a moment.');
  }
  if (!response.ok) throw new ImageFetchError('TMDB could not be reached.');
  return parseTmdbResults(await response.json(), kind);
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

/** A place pictures can be searched for */
export interface PictureSource {
  /** Stable name, used in storage and as the picker's value */
  id: string;
  /** Shown in the picker */
  label: string;
  /** Shown under the search box while this source is chosen */
  note?: string;
  /** Present when searching needs the host's own key, entered in Settings */
  key?: {
    label: string;
    hint: string;
    /** A credit line the source asks to be shown */
    credit?: string;
  };
  /** Kinds of answer this source is tried first for when a pack is filled with AI */
  bestFor: readonly IdeaKind[];
  search(
    query: string,
    options: { key: string; kind?: IdeaKind; signal?: AbortSignal },
  ): Promise<FoundImage[]>;
}

const isTmdbKind = (kind: IdeaKind | undefined): kind is TmdbKind =>
  kind !== undefined && kind !== 'other';

/** Every picture source, in the order the picker lists them. Add a source here. */
export const PICTURE_SOURCES: readonly PictureSource[] = [
  {
    id: 'commons',
    label: 'Wikimedia Commons',
    bestFor: [],
    search: (query, { signal }) => searchCommons(query, signal),
  },
  {
    id: 'openverse',
    label: 'Openverse (more sites)',
    note: 'Openverse searches Flickr and many other sites, without filtering the results. It allows about ten searches a day.',
    bestFor: [],
    search: (query, { signal }) => searchOpenverse(query, signal),
  },
  {
    id: 'tmdb',
    label: 'TMDB (people, films and TV shows)',
    note: 'TMDB has portraits of people and stills from films and TV shows. These pictures are not freely licensed.',
    key: {
      label: 'TMDB API key',
      hint: 'For pictures of people, films and TV shows. Either the API key or the longer access token from your TMDB account settings works.',
      credit: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    },
    bestFor: ['person', 'film', 'tv'],
    search: (query, { key, kind, signal }) =>
      searchTmdb(query, key, isTmdbKind(kind) ? kind : undefined, signal),
  },
];
