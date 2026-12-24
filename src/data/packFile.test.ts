import { describe, expect, it } from 'vitest';
import { exportPack, importPack, packFileName, PackFileError } from './packFile';
import type { Pack } from './types';

const bytesOf = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())];
// Every byte value, repeated past the chunk size used when encoding.
const manyBytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);

const pack: Pack = {
  id: 'pack-1',
  name: 'Landmarks',
  category: 'Places',
  rounds: [
    {
      id: 'r1',
      image: new Blob([manyBytes], { type: 'image/jpeg' }),
      answer: 'Eiffel Tower',
      description: 'Paris.\nBuilt in 1889.',
    },
    { id: 'r2', image: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), answer: '', description: '' },
  ],
};

describe('pack files', () => {
  it('restores a pack from its export, in order, with new ids', async () => {
    const imported = importPack(await exportPack(pack));
    expect(imported.name).toBe('Landmarks');
    expect(imported.category).toBe('Places');
    expect(imported.id).not.toBe(pack.id);
    expect(imported.rounds.map(({ id, image, ...rest }) => rest)).toEqual([
      { answer: 'Eiffel Tower', description: 'Paris.\nBuilt in 1889.' },
      { answer: '', description: '' },
    ]);
    expect(imported.rounds.map((round) => round.image.type)).toEqual(['image/jpeg', 'image/png']);
    expect(await bytesOf(imported.rounds[0]!.image)).toEqual([...manyBytes]);
    expect(await bytesOf(imported.rounds[1]!.image)).toEqual([1, 2, 3]);
    expect(new Set([...imported.rounds, ...pack.rounds].map((round) => round.id)).size).toBe(4);
  });

  it('takes the pack category from an older file that had one on each image', async () => {
    const file = JSON.parse(await exportPack(pack));
    delete file.category;
    file.rounds[0].category = '';
    file.rounds[1].category = 'Monuments';
    const imported = importPack(JSON.stringify(file));
    expect(imported.category).toBe('Monuments');
    expect(imported.rounds.some((round) => 'category' in round)).toBe(false);
  });

  it('exports plain JSON with the images embedded', async () => {
    const file = JSON.parse(await exportPack(pack));
    expect(file).toMatchObject({ format: 'sneak-peek-pack', version: 1, name: 'Landmarks' });
    expect(file.rounds[1].image).toBe('data:image/png;base64,AQID');
  });

  it.each([
    ['text that is not JSON', 'hello'],
    ['other JSON', '{"name":"x"}'],
    ['a missing rounds list', '{"format":"sneak-peek-pack","version":1}'],
    ['another version', '{"format":"sneak-peek-pack","version":2,"rounds":[]}'],
    ['a round with no image', '{"format":"sneak-peek-pack","version":1,"rounds":[{"answer":"x"}]}'],
    ['a non-image file', '{"format":"sneak-peek-pack","version":1,"rounds":[{"image":"data:text/html;base64,AQID"}]}'],
    ['broken base64', '{"format":"sneak-peek-pack","version":1,"rounds":[{"image":"data:image/png;base64,A"}]}'],
    ['a web address', '{"format":"sneak-peek-pack","version":1,"rounds":[{"image":"https://example.com/a.png"}]}'],
  ])('rejects %s', (_, text) => {
    expect(() => importPack(text)).toThrow(PackFileError);
  });

  it('keeps the uncropped picture and its crop square', async () => {
    const area = { x: 10, y: 20, width: 300, height: 300 };
    const withSource: Pack = {
      ...pack,
      rounds: [{ ...pack.rounds[1]!, source: { image: new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' }), area } }],
    };
    const [round] = importPack(await exportPack(withSource)).rounds;
    expect(round?.source?.area).toEqual(area);
    expect(await bytesOf(round!.source!.image)).toEqual([9, 8, 7]);
  });

  it('imports a round without its uncropped picture when that part is missing or bad', async () => {
    const file = JSON.parse(await exportPack(pack));
    file.rounds[0].source = { image: 'not an image', area: { x: 0, y: 0, width: 5, height: 5 } };
    file.rounds[1].source = { image: file.rounds[1].image, area: { x: -1, y: 0, width: 5, height: 5 } };
    const imported = importPack(JSON.stringify(file));
    expect(imported.rounds.map((round) => 'source' in round)).toEqual([false, false]);
  });

  it('names the file after the pack', () => {
    expect(packFileName(pack)).toBe('landmarks.sneak-peek.json');
    expect(packFileName({ ...pack, name: '  Été / 2026! ' })).toBe('été-2026.sneak-peek.json');
    expect(packFileName({ ...pack, name: '' })).toBe('untitled-pack.sneak-peek.json');
    expect(packFileName({ ...pack, name: '!!!' })).toBe('pack.sneak-peek.json');
  });
});
