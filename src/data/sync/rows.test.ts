import { describe, expect, it } from 'vitest';
import { parseGalleryPack, parseRemotePack, usedImages } from './rows';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const area = { x: 1, y: 2, width: 500, height: 500 };

describe('parseRemotePack', () => {
  it('reads a full row', () => {
    const row = {
      id: 'p',
      name: 'Films',
      category: 'Actors',
      updated_at: 9,
      // As the rounds table holds them: the source is two columns, and rows come in any order.
      rounds: [
        {
          id: 's',
          position: 1,
          answer: 'Alien',
          description: '',
          image: B,
          source_image: null,
          source_area: null,
        },
        {
          id: 'r',
          position: 0,
          answer: 'Jaws',
          description: 'A shark',
          image: A,
          source_image: B,
          source_area: area,
        },
      ],
    };
    expect(parseRemotePack(row)).toEqual({
      id: 'p',
      name: 'Films',
      category: 'Actors',
      updatedAt: 9,
      isPublic: false,
      rounds: [
        { id: 'r', answer: 'Jaws', description: 'A shark', image: A, source: { image: B, area } },
        { id: 's', answer: 'Alien', description: '', image: B },
      ],
    });
  });

  it('reads whether a pack is public, and takes anything but true as private', () => {
    const row = { id: 'p', updated_at: 1, rounds: [] };
    expect(parseRemotePack({ ...row, is_public: true })?.isPublic).toBe(true);
    expect(parseRemotePack({ ...row, is_public: 'yes' })?.isPublic).toBe(false);
    expect(parseRemotePack(row)?.isPublic).toBe(false);
  });

  it('drops a source it cannot read but keeps the image', () => {
    const row = {
      id: 'p',
      updated_at: 1,
      rounds: [{ id: 'r', image: A, source_image: 'x', source_area: area }],
    };
    expect(parseRemotePack(row)?.rounds).toEqual([
      { id: 'r', answer: '', description: '', image: A },
    ]);
  });

  it('refuses a row without an id or time, or with an image that is not a file name', () => {
    expect(parseRemotePack(null)).toBeNull();
    expect(parseRemotePack({ id: 'p' })).toBeNull();
    expect(
      parseRemotePack({ id: 'p', updated_at: 1, rounds: [{ id: 'r', image: '../x' }] }),
    ).toBeNull();
  });
});

describe('usedImages', () => {
  it('lists the files of every pack', () => {
    const first = parseRemotePack({
      id: 'p',
      updated_at: 1,
      rounds: [{ id: 'r', position: 0, image: A, source_image: B, source_area: area }],
    })!;
    const C = 'c'.repeat(64);
    const second = { ...first, id: 'q', rounds: [{ ...first.rounds[0]!, image: C }] };
    expect([...usedImages([first, second])].sort()).toEqual([A, B, C]);
  });
});

describe('parseGalleryPack', () => {
  const row = {
    id: 'p',
    owner: 'o',
    name: 'Films',
    category: 'Actors',
    image_count: 12,
    updated_at: 9,
  };

  it('reads a row of the gallery list', () => {
    expect(parseGalleryPack(row)).toEqual({
      id: 'p',
      owner: 'o',
      name: 'Films',
      category: 'Actors',
      imageCount: 12,
      updatedAt: 9,
    });
  });

  it('reads a count sent as text', () => {
    expect(parseGalleryPack({ ...row, image_count: '3' })?.imageCount).toBe(3);
  });

  it('leaves out a row with no owner, no images or a bad count', () => {
    expect(parseGalleryPack({ ...row, owner: undefined })).toBeNull();
    expect(parseGalleryPack({ ...row, image_count: 0 })).toBeNull();
    expect(parseGalleryPack({ ...row, image_count: 'many' })).toBeNull();
    expect(parseGalleryPack(null)).toBeNull();
  });
});
