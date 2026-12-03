import { tagRow } from './search-rows';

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
