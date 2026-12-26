import { describe, expect, it } from 'vitest';
import {
  apiErrorCode,
  mentionsAnswer,
  namesAnswer,
  parseCommonsResults,
  parseOpenverseResults,
  parsePageImage,
  parseTmdbResults,
  PICTURE_SOURCES,
  tmdbRequest,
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
        { title: 'Narrow', url: 'https://x/a.jpg', width: 299, height: 900 },
        { title: 'Short', url: 'https://x/b.jpg', width: 900, height: 275 },
        { title: 'No address', width: 900, height: 900 },
        'nonsense',
        { title: 'Fine', url: 'https://x/c.jpg', width: 300, height: 300 },
      ],
    };
    expect(parseOpenverseResults(json).map((found) => found.title)).toEqual(['Fine']);
  });

  it('reads an unexpected reply as no results', () => {
    expect(parseOpenverseResults(null)).toEqual([]);
    expect(parseOpenverseResults({ results: 'none' })).toEqual([]);
  });
});

const PICTURES = 'https://image.tmdb.org/t/p';

describe('parseTmdbResults', () => {
  it('gives a person their portrait', () => {
    const json = { results: [{ name: ' Tom Hanks ', profile_path: '/a.jpg' }] };
    expect(parseTmdbResults(json, 'person')).toEqual([
      { title: 'Tom Hanks', url: `${PICTURES}/original/a.jpg`, thumbUrl: `${PICTURES}/w185/a.jpg` },
    ]);
  });

  it('gives a film a still rather than its poster, which prints the title', () => {
    const json = {
      results: [{ title: 'Jaws', backdrop_path: '/still.jpg', poster_path: '/p.jpg' }],
    };
    expect(parseTmdbResults(json, 'film')).toEqual([
      {
        title: 'Jaws',
        url: `${PICTURES}/original/still.jpg`,
        thumbUrl: `${PICTURES}/w300/still.jpg`,
      },
    ]);
  });

  it('falls back to the poster when a show has no still', () => {
    const json = { results: [{ name: 'Lost', backdrop_path: null, poster_path: '/p.jpg' }] };
    expect(parseTmdbResults(json, 'tv')).toEqual([
      { title: 'Lost', url: `${PICTURES}/original/p.jpg`, thumbUrl: `${PICTURES}/w185/p.jpg` },
    ]);
  });

  it('reads a search across all three by what each result says it is', () => {
    const json = {
      results: [
        { media_type: 'person', name: 'A', profile_path: '/a.jpg' },
        { media_type: 'movie', title: 'B', backdrop_path: '/b.jpg' },
        { media_type: 'tv', name: 'C', backdrop_path: '/c.jpg' },
        { media_type: 'collection', name: 'D', backdrop_path: '/d.jpg' },
      ],
    };
    expect(parseTmdbResults(json).map((found) => found.title)).toEqual(['A', 'B', 'C']);
  });

  it('leaves out results with no picture or a bad path', () => {
    const json = {
      results: [
        { name: 'No picture', profile_path: null },
        { name: 'Bad path', profile_path: 'https://elsewhere.example/a.jpg' },
        'not a result',
      ],
    };
    expect(parseTmdbResults(json, 'person')).toEqual([]);
  });

  it('gives nothing for a reply that is not a search result', () => {
    expect(parseTmdbResults(null)).toEqual([]);
    expect(parseTmdbResults({ results: 'none' }, 'film')).toEqual([]);
  });
});

describe('tmdbRequest', () => {
  it('puts a short API key in the address', () => {
    const { url, headers } = tmdbRequest('/search/person', { query: 'tom hanks' }, ' abc123 ');
    expect(url).toBe('https://api.themoviedb.org/3/search/person?query=tom+hanks&api_key=abc123');
    expect(headers).toEqual({});
  });

  it('sends a long access token in a header, not in the address', () => {
    const { url, headers } = tmdbRequest('/search/multi', { query: 'jaws' }, 'eyJtoken');
    expect(url).toBe('https://api.themoviedb.org/3/search/multi?query=jaws');
    expect(headers).toEqual({ Authorization: 'Bearer eyJtoken' });
  });
});

describe('PICTURE_SOURCES', () => {
  it('gives every source its own id and a label', () => {
    const ids = PICTURE_SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PICTURE_SOURCES.every((source) => source.label !== '')).toBe(true);
  });
});

describe('namesAnswer', () => {
  it('accepts the answer under its own name, whatever the case, accents or note', () => {
    expect(namesAnswer('Sanjay Dutt', 'sanjay dutt')).toBe(true);
    expect(namesAnswer('Jaws (film)', 'Jaws')).toBe(true);
    expect(namesAnswer('Beyoncé', 'Beyonce')).toBe(true);
  });

  it('refuses a relative, a sequel or a list', () => {
    expect(namesAnswer('Sunil Dutt', 'Sanjay Dutt')).toBe(false);
    expect(namesAnswer('Jaws 2', 'Jaws')).toBe(false);
    expect(namesAnswer('Sanjay Dutt filmography', 'Sanjay Dutt')).toBe(false);
    expect(namesAnswer('Anything', '')).toBe(false);
  });
});

describe('mentionsAnswer', () => {
  it('wants every word of the answer in the title', () => {
    expect(mentionsAnswer('Sanjay Dutt at Mumbai Airport, 2018', 'Sanjay Dutt')).toBe(true);
    expect(mentionsAnswer('Dutt, Sanjay (signature)', 'Sanjay Dutt')).toBe(true);
    expect(mentionsAnswer('Sunil Dutt in 1990', 'Sanjay Dutt')).toBe(false);
    expect(mentionsAnswer('Sanjay Gupta', 'Sanjay Dutt')).toBe(false);
  });
});
