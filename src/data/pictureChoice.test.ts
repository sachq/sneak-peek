import { describe, expect, it } from 'vitest';
import type { FoundImage, PictureSource } from './internet';
import { choosePicture, sourcesFor, type SizedPicture } from './pictureChoice';

const found = (url: string): FoundImage => ({ title: url, url, thumbUrl: url });

async function* offer(...urls: string[]): AsyncGenerator<FoundImage> {
  for (const url of urls) yield found(url);
}

/** Pictures by address: a size, or 'broken' for one that cannot be downloaded */
function library(sizes: Record<string, [number, number] | 'broken'>) {
  const asked: string[] = [];
  const pictures = new Map<string, Blob>();
  const load = async (url: string): Promise<SizedPicture> => {
    asked.push(url);
    const size = sizes[url];
    if (!size || size === 'broken') throw new Error('No picture');
    const picture = new Blob([url]);
    pictures.set(url, picture);
    return { picture, width: size[0], height: size[1] };
  };
  return { load, asked, picture: (url: string) => pictures.get(url) };
}

describe('choosePicture', () => {
  it('takes the first picture that is big enough and looks no further', async () => {
    const { load, asked, picture } = library({ a: [800, 600], b: [2000, 2000] });
    const chosen = await choosePicture(offer('a', 'b'), load);
    expect(chosen).toEqual({ picture: picture('a'), small: false });
    expect(asked).toEqual(['a']);
  });

  it('passes over a small picture when a bigger one follows', async () => {
    const { load, picture } = library({ a: [400, 600], b: [500, 900] });
    expect(await choosePicture(offer('a', 'b'), load)).toEqual({
      picture: picture('b'),
      small: false,
    });
  });

  it('settles for the biggest of the small ones when none is big enough', async () => {
    const { load, picture } = library({ a: [320, 900], b: [450, 460], c: [400, 400] });
    expect(await choosePicture(offer('a', 'b', 'c'), load)).toEqual({
      picture: picture('b'),
      small: true,
    });
  });

  it('refuses pictures that are tiny', async () => {
    const { load } = library({ a: [299, 2000], b: [120, 120] });
    expect(await choosePicture(offer('a', 'b'), load)).toBeNull();
  });

  it('passes over a picture that cannot be downloaded', async () => {
    const { load, picture } = library({ a: 'broken', b: [600, 600] });
    expect(await choosePicture(offer('a', 'b'), load)).toEqual({
      picture: picture('b'),
      small: false,
    });
  });

  it('downloads the same picture only once', async () => {
    const { load, asked } = library({ a: [400, 400] });
    await choosePicture(offer('a', 'a', 'a'), load);
    expect(asked).toEqual(['a']);
  });

  it('stops after the most tries allowed and uses the best so far', async () => {
    const { load, asked, picture } = library({ a: [310, 310], b: [350, 350], c: [900, 900] });
    const chosen = await choosePicture(offer('a', 'b', 'c'), load, 2);
    expect(asked).toEqual(['a', 'b']);
    expect(chosen).toEqual({ picture: picture('b'), small: true });
  });

  it('keeps a small picture sure to be of the answer over a big one that is not', async () => {
    const { load, asked, picture } = library({ own: [320, 440], other: [900, 900] });
    async function* offered(): AsyncGenerator<FoundImage> {
      yield { ...found('own'), sure: true };
      yield found('other');
    }
    expect(await choosePicture(offered(), load)).toEqual({ picture: picture('own'), small: true });
    expect(asked).toEqual(['own']);
  });

  it('still tries an unsure picture when no sure one is usable', async () => {
    const { load, picture } = library({ own: [200, 200], other: [900, 900] });
    async function* offered(): AsyncGenerator<FoundImage> {
      yield { ...found('own'), sure: true };
      yield found('other');
    }
    expect(await choosePicture(offered(), load)).toEqual({
      picture: picture('other'),
      small: false,
    });
  });

  it('gives nothing when no picture is offered', async () => {
    const { load } = library({});
    expect(await choosePicture(offer(), load)).toBeNull();
  });
});

describe('sourcesFor', () => {
  const source = (id: string, bestFor: PictureSource['bestFor'], needsKey: boolean) =>
    ({
      id,
      label: id,
      bestFor,
      key: needsKey ? { label: 'Key', hint: '' } : undefined,
      search: async () => [],
    }) satisfies PictureSource;
  const sources = [
    source('general', [], false),
    source('films', ['film', 'tv'], true),
    source('people', ['person'], false),
  ];
  const ids = (kind: 'person' | 'film' | 'tv' | 'other', keys: Record<string, string>) =>
    sourcesFor(kind, sources, (id) => keys[id] ?? '').map(({ source }) => source.id);

  it('takes the sources that are best for the kind of answer', () => {
    expect(ids('person', {})).toEqual(['people']);
    expect(ids('other', { films: 'k' })).toEqual([]);
  });

  it('skips a source that needs a key when the host has not given one', () => {
    expect(ids('film', {})).toEqual([]);
    expect(ids('film', { films: 'k' })).toEqual(['films']);
  });

  it('hands over the key with the source', () => {
    expect(sourcesFor('tv', sources, () => 'secret')[0]?.key).toBe('secret');
  });
});
