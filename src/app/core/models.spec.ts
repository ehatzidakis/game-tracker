import {
  COMPLETIONS,
  COPY_TYPES,
  cardArt,
  completedOn,
  copyLabel,
  copyOf,
  storeOf,
  completionsFor,
  normalizeGame,
  preorderArrived,
  shownInLibrary,
  type TrackedGame,
} from '../../../api/_lib/models.js';

describe('a game’s copy', () => {
  it('makes every DLC the DLC kind, whatever was saved', () => {
    expect(copyOf({ parentId: 1 })).toBe('dlc');
    expect(copyOf({ parentId: 1, copy: 'physical' })).toBe('dlc');
    expect(copyOf({ copy: 'digital' })).toBe('digital');
    expect(copyLabel('dlc')).toBe('DLC');
    expect(copyLabel('rent')).toBe('Rent');
    expect(COPY_TYPES.map((c) => c.key)).not.toContain('dlc');
  });
});

describe('where a game was bought', () => {
  it('is the PlayStation Store for every DLC, whatever was typed', () => {
    expect(storeOf({ parentId: 1, boughtFrom: 'Amazon' })).toBe('PlayStation Store');
    expect(storeOf({ boughtFrom: 'Amazon' })).toBe('Amazon');
    expect(storeOf({})).toBeNull();
  });
});

describe('a card’s art', () => {
  it('is your pick of IGDB’s artworks, else IGDB’s cover', () => {
    expect(cardArt({ coverId: 'c1' })).toEqual({ id: 'c1', artwork: false, frame: null });
    expect(cardArt({ coverId: 'c1', artworkId: 'a9' })).toEqual({
      id: 'a9',
      artwork: true,
      frame: null,
    });
    // Back on the cover: IGDB's, whatever it is now.
    expect(cardArt({ coverId: 'c2', artworkId: null })).toEqual({
      id: 'c2',
      artwork: false,
      frame: null,
    });
  });
});

describe('shownInLibrary', () => {
  it('lists games and DLC alike, owned or not', () => {
    expect(shownInLibrary({ status: 'completed', parentId: null })).toBe(true);
    expect(shownInLibrary({ status: 'wishlist', parentId: 5 })).toBe(true);
    expect(shownInLibrary({ status: 'backlog', parentId: 5 })).toBe(true);
    expect(shownInLibrary({ status: 'completed', parentId: 5 })).toBe(true);
  });
});

describe('completionsFor', () => {
  it('offers DLC no Platinum (its trophy group has none)', () => {
    expect(completionsFor(true).map((c) => c.key)).toEqual(['main', 'main_sides']);
    expect(completionsFor(false)).toEqual(COMPLETIONS);
  });
});

describe('preorderArrived', () => {
  const game = (extra: object) =>
    ({
      status: 'wishlist',
      preordered: true,
      releaseDate: '2026-11-19',
      releasePrecision: 'day',
      ...extra,
    }) as Parameters<typeof preorderArrived>[0];

  it('is due from the release day on, only for wishlisted pre-orders with an exact day', () => {
    expect(preorderArrived(game({}), '2026-11-18')).toBe(false);
    expect(preorderArrived(game({}), '2026-11-19')).toBe(true);
    expect(preorderArrived(game({}), '2026-11-25')).toBe(true);
    expect(preorderArrived(game({ preordered: false }), '2026-11-19')).toBe(false);
    expect(preorderArrived(game({ status: 'backlog' }), '2026-11-19')).toBe(false);
    expect(preorderArrived(game({ releasePrecision: 'month' }), '2026-12-01')).toBe(false);
  });

  it('never arrives for a cancelled game, whose old date IGDB often keeps', () => {
    expect(preorderArrived(game({ cancelled: true }), '2026-11-25')).toBe(false);
  });
});

describe('normalizeGame', () => {
  it('reads the old Playing status as Backlog with Playing on', () => {
    const old = { igdbId: 1, status: 'playing' } as unknown as TrackedGame;
    expect(normalizeGame(old)).toMatchObject({ status: 'backlog', playing: true });
    const fine = { igdbId: 2, status: 'shelved' } as TrackedGame;
    expect(normalizeGame(fine)).toBe(fine);
  });
});

describe('completedOn', () => {
  const now = Date.parse('2026-11-14T12:00:00Z');
  const ps = (lastPlayedAt: number | null, lastEarnedAt: number | null) => ({
    playstation: {
      playSeconds: 0,
      firstPlayedAt: null,
      lastPlayedAt,
      trophies: lastEarnedAt
        ? {
            earned: { bronze: 1, silver: 0, gold: 0, platinum: 0 },
            defined: { bronze: 1, silver: 0, gold: 0, platinum: 0 },
            progress: 100,
            lastEarnedAt,
            platform: 'PS5',
          }
        : null,
      syncedAt: 0,
    },
  });

  it('is the last time you played it on PlayStation, else its last trophy, else now', () => {
    expect(completedOn(ps(1000, 2000), now)).toBe(1000);
    expect(completedOn(ps(null, 2000), now)).toBe(2000);
    expect(completedOn(ps(null, null), now)).toBe(now);
    expect(completedOn({}, now)).toBe(now);
  });
});
