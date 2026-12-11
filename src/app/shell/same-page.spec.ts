import { samePage } from './same-page';

describe('samePage', () => {
  it('is the same page when only the query or the fragment changes (a tab, say)', () => {
    expect(samePage('/event/igdb-753', '/event/igdb-753?tab=games')).toBe(true);
    expect(samePage('/event/igdb-753?tab=games', '/event/igdb-753?tab=awards')).toBe(true);
    expect(samePage('/search?q=zelda', '/search#top')).toBe(true);
  });

  it('is another page when the path changes', () => {
    expect(samePage('/event/igdb-753?tab=awards', '/game/4')).toBe(false);
    expect(samePage('/game/1', '/game/12')).toBe(false);
  });
});
