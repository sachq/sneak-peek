import type { IdeaKind, PackIdea } from './aiPack';
import { FALLBACK_MIN_SIDE, MIN_SIDE } from './image';
import {
  namesAnswer,
  PICTURE_SOURCES,
  picturesFor,
  type FoundImage,
  type PictureSource,
} from './internet';
import { loadSourceKey } from './sourceKeys';

/** The most pictures downloaded for one answer before settling for what was found */
export const MAX_TRIES = 6;
/** How many results of a source that suits the answer are offered before the Wikipedia ones */
const SOURCE_CANDIDATES = 2;

export interface SizedPicture {
  picture: Blob;
  width: number;
  height: number;
}

export interface ChosenPicture {
  picture: Blob;
  /** Under the usual minimum size: the best there was, but it may look soft on a TV */
  small: boolean;
}

/**
 * Goes through the pictures offered for an answer, in order, and takes the first that
 * is big enough. When none is, it takes the biggest of the smaller ones, as long as
 * that is not tiny. The right picture matters more than a sharp one: once a picture
 * sure to be of the answer is in hand, even a small one, pictures that are not sure are
 * not tried. A picture that cannot be downloaded is passed over. Returns null when
 * nothing usable was found.
 */
export async function choosePicture(
  candidates: AsyncIterable<FoundImage>,
  load: (url: string) => Promise<SizedPicture>,
  maxTries = MAX_TRIES,
): Promise<ChosenPicture | null> {
  const tried = new Set<string>();
  let best: { picture: Blob; side: number; sure: boolean } | null = null;
  for await (const candidate of candidates) {
    if (tried.has(candidate.url)) continue;
    if (!candidate.sure && best?.sure) break;
    if (tried.size >= maxTries) break;
    tried.add(candidate.url);
    let sized: SizedPicture;
    try {
      sized = await load(candidate.url);
    } catch {
      continue;
    }
    const side = Math.min(sized.width, sized.height);
    if (side >= MIN_SIDE) return { picture: sized.picture, small: false };
    if (side >= FALLBACK_MIN_SIDE && side > (best?.side ?? 0)) {
      best = { picture: sized.picture, side, sure: candidate.sure === true };
    }
  }
  return best ? { picture: best.picture, small: true } : null;
}

/**
 * The sources worth asking first for an answer of this kind: those that are best for
 * it and, where a source needs the host's key, have one.
 */
export function sourcesFor(
  kind: IdeaKind,
  sources: readonly PictureSource[],
  keyOf: (sourceId: string) => string,
): { source: PictureSource; key: string }[] {
  return sources
    .filter((source) => source.bestFor.includes(kind))
    .map((source) => ({ source, key: keyOf(source.id) }))
    .filter(({ source, key }) => !source.key || key !== '');
}

/**
 * Every picture worth trying for an AI suggestion, best guess first: from each source
 * that is best for this kind of answer, the results filed under the answer's own name,
 * then Wikipedia and Wikimedia Commons, which every answer gets. A source's other
 * results are left out: a search for a person also finds people with a similar name.
 * A source that fails is passed over.
 */
export async function* picturesForIdea(
  idea: PackIdea,
  category: string,
  keyOf: (sourceId: string) => string = loadSourceKey,
): AsyncGenerator<FoundImage> {
  for (const { source, key } of sourcesFor(idea.kind, PICTURE_SOURCES, keyOf)) {
    const found = await source.search(idea.answer, { key, kind: idea.kind }).catch(() => []);
    yield* found
      .filter((picture) => namesAnswer(picture.title, idea.answer))
      .slice(0, SOURCE_CANDIDATES)
      .map((picture) => ({ ...picture, sure: true }));
  }
  yield* picturesFor(idea.wikipediaTitle, idea.answer, category);
}
