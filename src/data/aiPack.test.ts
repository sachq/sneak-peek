import { describe, expect, it } from 'vitest';
import { answerKey, IDEA_COUNTS, ideaRequest, MAX_INSTRUCTIONS, parseIdeas } from './aiPack';
import { centreSquare, isBigEnough, portraitSquare } from './image';

describe('parseIdeas', () => {
  const idea = (answer: string) => ({
    answer,
    description: `About ${answer}`,
    wikipediaTitle: answer,
  });

  it('keeps well-formed suggestions and trims them', () => {
    const value = {
      images: [{ answer: ' Jaws ', description: ' A shark. ', wikipediaTitle: ' Jaws (film) ' }],
    };
    expect(parseIdeas(value, 5)).toEqual([
      { answer: 'Jaws', description: 'A shark.', wikipediaTitle: 'Jaws (film)', kind: 'other' },
    ]);
  });

  it('keeps what kind of thing an answer is, and calls anything unknown "other"', () => {
    const value = {
      images: [
        { ...idea('Tom Hanks'), kind: 'person' },
        { ...idea('Jaws'), kind: 'film' },
        { ...idea('Lost'), kind: 'tv' },
        { ...idea('Paris'), kind: 'city' },
        idea('Tiger'),
      ],
    };
    expect(parseIdeas(value, 5).map((item) => item.kind)).toEqual([
      'person',
      'film',
      'tv',
      'other',
      'other',
    ]);
  });

  it('drops repeats, answers already in the pack and broken entries', () => {
    const value = {
      images: [idea('Jaws'), idea('jaws'), idea('Alien'), { answer: '' }, 'text', idea('Up')],
    };
    expect(parseIdeas(value, 5, ['ALIEN ']).map((item) => item.answer)).toEqual(['Jaws', 'Up']);
  });

  it('treats case, accents, punctuation and a leading article as the same answer', () => {
    expect(answerKey('The Godfather')).toBe(answerKey(' godfather '));
    expect(answerKey('Beyoncé')).toBe(answerKey('beyonce'));
    expect(answerKey('Spider-Man')).toBe(answerKey('Spider Man'));
    const value = { images: [idea('The Godfather'), idea('Amélie'), idea('Up')] };
    expect(parseIdeas(value, 5, ['Godfather', 'amelie']).map((item) => item.answer)).toEqual([
      'Up',
    ]);
  });

  it('offers up to 25 images', () => {
    expect(Math.max(...IDEA_COUNTS)).toBe(25);
    const value = { images: Array.from({ length: 30 }, (_, n) => idea(`Answer ${n}`)) };
    expect(parseIdeas(value, 25)).toHaveLength(25);
  });

  it('stops at the number asked for', () => {
    const value = { images: [idea('A'), idea('B'), idea('C')] };
    expect(parseIdeas(value, 2)).toHaveLength(2);
  });

  it('gives nothing for a reply of the wrong shape', () => {
    expect(parseIdeas(null, 5)).toEqual([]);
    expect(parseIdeas({ images: 'none' }, 5)).toEqual([]);
  });
});

describe('portraitSquare', () => {
  it('starts near the top of a tall picture, where the face is', () => {
    expect(portraitSquare(1000, 1500)).toEqual({ x: 0, y: 75, width: 1000, height: 1000 });
  });

  it('cuts a wide or square picture in the middle', () => {
    expect(portraitSquare(1600, 1000)).toEqual(centreSquare(1600, 1000));
    expect(portraitSquare(900, 900)).toEqual(centreSquare(900, 900));
  });
});

describe('centreSquare', () => {
  it('takes the middle of a wide picture', () => {
    expect(centreSquare(1600, 1000)).toEqual({ x: 300, y: 0, width: 1000, height: 1000 });
  });
  it('takes the middle of a tall picture', () => {
    expect(centreSquare(800, 1201)).toEqual({ x: 0, y: 201, width: 800, height: 800 });
  });
});

describe('minimum picture size', () => {
  it('needs both sides to be at least 300', () => {
    expect(isBigEnough(300, 300)).toBe(true);
    expect(isBigEnough(2000, 299)).toBe(false);
    expect(isBigEnough(299, 2000)).toBe(false);
  });
});

describe('ideaRequest', () => {
  it('asks with only the category and count when there is nothing else', () => {
    expect(ideaRequest('Films', 10, [])).toBe('Category: Films\nNumber of images: 10');
  });

  it('adds the host’s note and what to avoid', () => {
    expect(ideaRequest('Films', 5, ['Jaws', 'Alien'], '  90s only  ')).toBe(
      'Category: Films\nNumber of images: 5\nWhat the host wants: 90s only\nAlready in the pack, do not repeat: Jaws; Alien',
    );
  });

  it('leaves out a blank note and cuts a long one', () => {
    expect(ideaRequest('Films', 5, [], '   ')).not.toContain('What the host wants');
    const request = ideaRequest('Films', 5, [], 'x'.repeat(MAX_INSTRUCTIONS + 50));
    expect(request).toContain(`What the host wants: ${'x'.repeat(MAX_INSTRUCTIONS)}`);
    expect(request).not.toContain('x'.repeat(MAX_INSTRUCTIONS + 1));
  });
});
