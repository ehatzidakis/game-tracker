import { coverUrl } from '../../core/igdb';
import { alsoFoundText, datedFirst, eventDateLine, libraryRow, tagRow } from './search-rows';

describe('a genre, theme or keyword as a Search row', () => {
  it('opens its page of games', () => {
    expect(tagRow('genres', { id: 31, name: 'Adventure' }).link).toEqual(['/genre', 31]);
    expect(tagRow('themes', { id: 19, name: 'Horror' }).link).toEqual(['/theme', 19]);
    expect(tagRow('keywords', { id: 7, name: 'time travel' }).link).toEqual(['/keyword', 7]);
  });

  it('has the kind’s icon and no second line (IGDB keeps no game count for these)', () => {
    expect(tagRow('keywords', { id: 7, name: 'time travel' })).toEqual({
      id: 7,
      name: 'time travel',
      line: '',
      image: null,
      link: ['/keyword', 7],
    });
  });
});

describe('an Also found in link', () => {
  it('is the kind and its count', () => {
    expect(alsoFoundText({ kind: 'companies', count: 2 })).toBe('Companies 2');
    expect(alsoFoundText({ kind: 'characters', count: 1 })).toBe('Characters 1');
  });

  it('says 500+ where the tab stops at 500, but not for events, which page on', () => {
    expect(alsoFoundText({ kind: 'keywords', count: 501 })).toBe('Keywords 500+');
    expect(alsoFoundText({ kind: 'events', count: 640 })).toBe('Events 640');
  });
});

describe('a row from your library', () => {
  it('says how many of your games have it and opens its page', () => {
    expect(libraryRow('companies', { id: 70, name: 'Nintendo', logoId: 'nin', count: 8 })).toEqual({
      id: 70,
      name: 'Nintendo',
      line: '8 of your games',
      image: { url: expect.stringContaining('nin'), fit: 'logo' },
      link: ['/company', 70],
    });
    expect(libraryRow('series', { id: 5, name: 'Zelda', count: 1 })).toMatchObject({
      line: '1 of your games',
      image: null,
      link: ['/series', 5],
    });
    expect(libraryRow('keywords', { id: 2, name: 'time travel', count: 3 }).link).toEqual([
      '/keyword',
      2,
    ]);
  });
  it('shows a character’s mug shot cropped and opens the character’s page', () => {
    expect(libraryRow('characters', { id: 1, name: 'Kratos', logoId: 'kr', count: 3 })).toEqual({
      id: 1,
      name: 'Kratos',
      line: '3 of your games',
      image: { url: coverUrl('kr', 'cover_small'), fit: 'mug' },
      link: ['/character', 1],
    });
  });
});

describe('events found by Search', () => {
  const at = (id: number, startsAt: number | null) => ({
    id,
    name: `E${id}`,
    logoId: null,
    startsAt,
  });

  it('lists events without a date after the dated ones, keeping IGDB’s order otherwise', () => {
    expect(datedFirst([at(1, null), at(2, 300), at(3, 100), at(4, null)]).map((e) => e.id)).toEqual(
      [2, 3, 1, 4],
    );
  });

  it('says “No date” for one without a date', () => {
    expect(eventDateLine(at(1, null))).toBe('No date');
    expect(eventDateLine(at(1, Date.UTC(2026, 8, 3, 12)))).toBe('3 Sept 2026');
  });
});
