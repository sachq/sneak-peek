import { describe, expect, it } from 'vitest';
import {
  apiErrorCode,
  parseCommonsResults,
  parseOpenverseResults,
  parsePageImage,
} from './internet';

describe('parseCommonsResults', () => {
  it('lists pictures in search order with a small and a large address', () => {
    const json = {
      query: {
        pages: {
          '7': { index: 2, title: 'File:Second.png', imageinfo: [{ url: 'https://x/second.png' }] },
          '3': {
            index: 1,
            title: 'File:Red panda.jpg',
            imageinfo: [
              { url: 'https://x/full.jpg', thumburl: 'https://x/thumb/1600px-Red_panda.jpg' },
            ],
          },
        },
      },
    };
    expect(parseCommonsResults(json)).toEqual([
      {
        title: 'Red panda',
        url: 'https://x/thumb/1600px-Red_panda.jpg',
        thumbUrl: 'https://x/thumb/330px-Red_panda.jpg',
      },
      { title: 'Second', url: 'https://x/second.png', thumbUrl: 'https://x/second.png' },
    ]);
  });

  it('leaves out results with no picture and copes with an empty or odd reply', () => {
    expect(parseCommonsResults({ query: { pages: { '1': { title: 'File:A.jpg' } } } })).toEqual([]);
    expect(parseCommonsResults({ batchcomplete: '' })).toEqual([]);
    expect(parseCommonsResults(null)).toEqual([]);
  });
});

describe('parsePageImage', () => {
  it('takes the lead picture of the first page that has one', () => {
    const json = {
      query: {
        pages: {
          '1': { index: 1, title: 'No picture' },
          '2': { index: 2, title: 'Eiffel Tower', thumbnail: { source: 'https://x/eiffel.jpg' } },
        },
      },
    };
    expect(parsePageImage(json)).toEqual({
      title: 'Eiffel Tower',
      url: 'https://x/eiffel.jpg',
      thumbUrl: 'https://x/eiffel.jpg',
    });
  });

  it('is null when no page has a picture', () => {
    expect(
      parsePageImage({ query: { pages: { '-1': { title: 'Missing', missing: '' } } } }),
    ).toBeNull();
    expect(parsePageImage(undefined)).toBeNull();
  });
});

describe('apiErrorCode', () => {
  it('finds a failure reported inside a reply', () => {
    const busy = {
      error: { code: 'cirrussearch-too-busy-error', info: 'Search is currently too busy.' },
    };
    expect(apiErrorCode(busy)).toBe('cirrussearch-too-busy-error');
    expect(apiErrorCode({ error: {} })).toBe('unknown');
  });

  it('is null for a real answer, including one with no results', () => {
    expect(apiErrorCode({ batchcomplete: '', query: { pages: {} } })).toBeNull();
    expect(apiErrorCode({ batchcomplete: '' })).toBeNull();
  });
});

describe('parseOpenverseResults', () => {
  it('takes the picture from its own site, with a small version for the list', () => {
    const url = 'https://live.staticflickr.com/329/19244498670_29a1191b44_b.jpg';
    const json = { results: [{ title: ' Red panda ', url, width: 1024, height: 683 }] };
    expect(parseOpenverseResults(json)).toEqual([
      {
        title: 'Red panda',
        url,
        thumbUrl: 'https://live.staticflickr.com/329/19244498670_29a1191b44_n.jpg',
      },
    ]);
  });

  it('uses the picture itself in the list when its site has no small version', () => {
    expect(parseOpenverseResults({ results: [{ url: 'https://x/a.jpg' }] })).toEqual([
      { title: 'Untitled', url: 'https://x/a.jpg', thumbUrl: 'https://x/a.jpg' },
    ]);
  });

  it('leaves out pictures that are too small or have no address', () => {
    const json = {
      results: [
        { title: 'Narrow', url: 'https://x/a.jpg', width: 499, height: 900 },
        { title: 'Short', url: 'https://x/b.jpg', width: 900, height: 375 },
        { title: 'No address', width: 900, height: 900 },
        'nonsense',
        { title: 'Fine', url: 'https://x/c.jpg', width: 500, height: 500 },
      ],
    };
    expect(parseOpenverseResults(json).map((found) => found.title)).toEqual(['Fine']);
  });

  it('reads an unexpected reply as no results', () => {
    expect(parseOpenverseResults(null)).toEqual([]);
    expect(parseOpenverseResults({ results: 'none' })).toEqual([]);
  });
});
