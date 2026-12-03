import {
  buildCompanySearchQuery,
  rankCompanies,
  buildEventQuery,
  buildEventSearchQuery,
  buildGameEventsQuery,
  buildUpcomingEventsQuery,
  remakeOf,
  buildDiscoverQuery,
  linksOf,
  seriesOf,
  buildNameQuery,
  buildSearchQuery,
  rankSearchResults,
  toSearchResult,
  FIRST_GAME_PAGE,
  needsFetch,
  nextGamePage,
  type IgdbGame,
  buildCollectionSearchQuery,
  rankCollections,
  buildCollectionGamesQuery,
  oldestFirst,
  newestFirst,
  buildMultiquery,
} from './igdb';

describe('buildSearchQuery', () => {
  it('escapes quotes so a search term cannot break out of the query', () => {
    expect(buildSearchQuery('say "hi"')).toContain('search "say \\"hi\\"";');
  });

  it('trims the term and leaves out DLC and bundles', () => {
    const query = buildSearchQuery('  zelda ');
    expect(query).toContain('search "zelda";');
    expect(query).toContain('game_type = (0,1,2,4,8,9,10,11)');
  });
});

describe('toSearchResult', () => {
  it('lists our platforms first in a fixed order, then fills up to two with others', () => {
    const result = toSearchResult({
      id: 1,
      name: 'Game',
      first_release_date: 1_748_563_200,
      platforms: [
        { id: 48, abbreviation: 'PS4', name: 'PlayStation 4' },
        { id: 6, abbreviation: 'PC', name: 'PC' },
        { id: 167, abbreviation: 'PS5', name: 'PlayStation 5' },
      ],
    });
    expect(result.platforms).toEqual(['PS5', 'PS4', 'PC']);
    expect(result.year).toBe(2025);
    expect(result.coverId).toBeNull();
  });

  it('shows other platforms when none of ours match', () => {
    const result = toSearchResult({
      id: 2,
      name: 'Old game',
      platforms: [
        { id: 18, abbreviation: 'NES', name: 'NES' },
        { id: 5, abbreviation: 'Wii', name: 'Wii' },
        { id: 41, abbreviation: 'WiiU', name: 'Wii U' },
      ],
    });
    expect(result.platforms).toEqual(['NES', 'Wii']);
    expect(result.year).toBeNull();
  });
});

describe('rankSearchResults', () => {
  const year = (y: number) => Date.UTC(y, 0, 1) / 1000;
  const names = (games: { name: string }[]) => games.map((g) => g.name);

  it('puts well-known matches first, newest first, then obscure ones, then loose matches', () => {
    const searchHits = [
      { id: 1, name: 'God of War', first_release_date: year(2005), total_rating_count: 1070 },
      { id: 2, name: 'God Wars', first_release_date: year(2025) },
      {
        id: 3,
        name: 'God of War Ragnarök',
        first_release_date: year(2022),
        total_rating_count: 1202,
      },
    ];
    const nameHits = [
      { id: 4, name: 'God of War Laufey', first_release_date: year(2027), hypes: 115 },
      { id: 5, name: 'Martial Arts: God of War', first_release_date: year(2024) },
      {
        id: 3,
        name: 'God of War Ragnarök',
        first_release_date: year(2022),
        total_rating_count: 1202,
      },
    ];
    expect(names(rankSearchResults('God of War', searchHits, nameHits))).toEqual([
      'God of War Laufey',
      'God of War Ragnarök',
      'God of War',
      'Martial Arts: God of War',
      'God Wars',
    ]);
  });

  it('matches other names, ignores accents, and sends undated and cancelled games down', () => {
    const ranked = rankSearchResults(
      'gta',
      [
        { id: 1, name: 'GTA Remake', hypes: 50 },
        { id: 2, name: 'GTA Fan Game', game_status: 6, hypes: 50, first_release_date: year(2026) },
        {
          id: 3,
          name: 'Grand Theft Auto VI',
          alternative_names: [{ name: 'GTA 6' }],
          hypes: 1129,
          first_release_date: year(2026),
        },
        {
          id: 4,
          name: 'Grand Theft Auto V',
          alternative_names: [{ name: 'GTA V' }],
          total_rating_count: 4000,
          first_release_date: year(2013),
        },
      ],
      [],
    );
    expect(names(ranked)).toEqual([
      'Grand Theft Auto VI',
      'Grand Theft Auto V',
      'GTA Remake',
      'GTA Fan Game',
    ]);
    expect(
      names(rankSearchResults('ragnarok', [{ id: 9, name: 'Ragnarök', hypes: 20 }], [])),
    ).toEqual(['Ragnarök']);
  });

  it('only matches from the start of a word', () => {
    const ranked = rankSearchResults(
      'zelda',
      [
        { id: 1, name: 'Grizelda', hypes: 50, first_release_date: year(2026) },
        { id: 2, name: 'Zelda', hypes: 50, first_release_date: year(1986) },
      ],
      [],
    );
    expect(names(ranked)).toEqual(['Zelda', 'Grizelda']);
  });
});

describe('buildNameQuery', () => {
  it('finds names containing the term, newest first', () => {
    const query = buildNameQuery('god "of" war');
    expect(query).toContain('where name ~ *"god \\"of\\" war"*');
    expect(query).toContain('sort first_release_date desc;');
  });
});

describe('rankSearchResults with DLC', () => {
  it('puts DLC of a well-known game right after the games, and matches its main game', () => {
    const year = (y: number) => Date.UTC(y, 0, 1) / 1000;
    const ranked = rankSearchResults(
      'cronos',
      [
        {
          id: 1,
          name: 'Cronos: The New Dawn',
          total_rating_count: 69,
          first_release_date: year(2025),
        },
        {
          id: 2,
          name: 'Cronos: Lazarus',
          game_type: 1,
          hypes: 4,
          first_release_date: year(2026),
          parent_game: { id: 1, name: 'Cronos: The New Dawn', total_rating_count: 69 },
        },
        { id: 3, name: 'Escape from Cronos X', hypes: 1, first_release_date: year(2022) },
      ],
      [],
    );
    expect(ranked.map((g) => g.id)).toEqual([1, 2, 3]);
    expect(toSearchResult(ranked[1]).dlcOf).toEqual({ id: 1, name: 'Cronos: The New Dawn' });
    expect(toSearchResult(ranked[0]).dlcOf).toBeNull();
  });
});

describe('game page extras', () => {
  it('lists the rest of the series without DLC or the game itself, newest first', () => {
    const series = seriesOf({
      id: 1,
      name: 'God of War',
      collections: [
        {
          id: 5,
          name: 'God of War',
          games: [
            { id: 1, name: 'God of War', first_release_date: 100 },
            { id: 2, name: 'God of War II', first_release_date: 50 },
            { id: 3, name: 'Valhalla', game_type: 1, first_release_date: 300 },
            { id: 4, name: 'Ragnarök', first_release_date: 200 },
            // Not listed on the Series page either: an episode, and an edition of another game.
            { id: 6, name: 'Episode', game_type: 6, first_release_date: 210 },
            { id: 7, name: 'Deluxe', version_parent: 4, first_release_date: 220 },
          ],
        },
      ],
    });
    expect(series?.id).toBe(5);
    // Newest first, like the series' own page by default.
    expect(series?.games.map((g) => g.name)).toEqual(['Ragnarök', 'God of War II']);
  });

  it('links the official site and the PlayStation Store, or one other store without it', () => {
    const links = linksOf({
      id: 1,
      name: 'X',
      websites: [
        { url: 'https://store.steampowered.com/app/1', type: { type: 'Steam' } },
        { url: 'https://twitch.tv/x', type: { type: 'Twitch' } },
        { url: 'https://store.playstation.com/x', type: { type: 'Playstation' } },
      ],
    });
    expect(links.map((l) => l.label)).toEqual(['PlayStation Store']);
    const noPs = linksOf({
      id: 1,
      name: 'X',
      websites: [
        { url: 'https://x.com', type: { type: 'Official Website' } },
        { url: 'https://gog.com/x', type: { type: 'GOG' } },
        { url: 'https://store.steampowered.com/app/1', type: { type: 'Steam' } },
        { url: 'https://en.wikipedia.org/x', type: { type: 'Wikipedia' } },
      ],
    });
    expect(noPs.map((l) => l.label)).toEqual(['Official website', 'Steam']);
  });

  it('builds the Search lists for one platform', () => {
    const now = Date.UTC(2026, 10, 8);
    expect(buildDiscoverQuery('anticipated', 167, now)).toContain('sort hypes desc');
    expect(buildDiscoverQuery('soon', 167, now)).toContain('sort first_release_date asc');
    expect(buildDiscoverQuery('recent', 48, now)).toContain('platforms = (48)');
  });

  it('loads 10 for a strip, or a page of a full list after the ones already loaded', () => {
    const now = Date.UTC(2026, 10, 8);
    expect(buildDiscoverQuery('anticipated', 167, now)).toContain('limit 10; offset 0;');
    expect(buildDiscoverQuery('anticipated', 167, now, 40, 20)).toContain('limit 20; offset 40;');
  });
});

describe('remakeOf', () => {
  const original = { id: 481, name: 'Silent Hill 2', first_release_date: 1_001_289_600 };

  it('names the original of a remake or remaster, with its year', () => {
    expect(remakeOf({ game_type: 8, parent_game: original })).toEqual({
      id: 481,
      label: 'Remake of Silent Hill 2 (2001)',
    });
    expect(remakeOf({ game_type: 9, parent_game: { id: 1, name: 'Old' } })).toEqual({
      id: 1,
      label: 'Remaster of Old',
    });
  });

  it('is nothing for main games and DLC, which also have a parent game', () => {
    expect(remakeOf({ game_type: 0 })).toBeNull();
    expect(remakeOf({ game_type: 1, parent_game: original })).toBeNull();
    expect(remakeOf({ game_type: 8 })).toBeNull();
  });
});

describe('event queries', () => {
  it('searches events by name, newest first, escaping the term', () => {
    const query = buildEventSearchQuery(' state of "play" ');
    expect(query).toContain('where name ~ *"state of \\"play\\""* & start_time != null;');
    expect(query).toContain('sort start_time desc;');
  });

  it('asks for events that are not over, soonest first', () => {
    const query = buildUpcomingEventsQuery(1_794_441_600_000);
    expect(query).toContain('where end_time > 1794441600 | start_time > 1794441600;');
    expect(query).toContain('sort start_time asc;');
  });

  it('asks for the events a game was shown at, earliest first', () => {
    const query = buildGameEventsQuery(119133.9);
    expect(query).toContain('where games = (119133) & start_time != null;');
    expect(query).toContain('sort start_time asc;');
  });

  it('asks for one event with the games shown at it', () => {
    const query = buildEventQuery(1170);
    expect(query).toContain('games.name, games.cover.image_id');
    expect(query).toContain('where id = 1170;');
  });
});

describe('company search', () => {
  it('matches the name, only companies with games, escaping the term', () => {
    const query = buildCompanySearchQuery(' from "soft" ');
    expect(query).toContain(
      'where name ~ *"from \\"soft\\""* & (developed != null | published != null);',
    );
  });

  it('puts names starting with the term first, then the biggest companies, once per name', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
    const ranked = rankCompanies('santa monica', [
      { id: 1, name: 'SCE Santa Monica Studio', developed: ids(30) },
      { id: 2, name: 'Santa Monica Studio', developed: ids(2) },
      { id: 3, name: 'Santa Monica Studio', developed: ids(20), published: ids(1), country: 840 },
      { id: 4, name: 'Santa Monica Indie', published: ids(1), logo: { image_id: 'cl9' } },
    ]);
    expect(ranked.map((c) => c.id)).toEqual([3, 4, 1]);
    expect(ranked[0]).toEqual({
      id: 3,
      name: 'Santa Monica Studio',
      logoId: null,
      country: 840,
      role: 'Developer and publisher',
    });
    expect(ranked.map((c) => c.role)).toEqual([
      'Developer and publisher',
      'Publisher',
      'Developer',
    ]);
  });
});

describe('search paging', () => {
  const hit = (id: number, extra: Partial<IgdbGame> = {}) =>
    ({
      id,
      name: `Zelda ${id}`,
      total_rating_count: 500,
      first_release_date: 1_600_000_000 - id,
      ...extra,
    }) as IgdbGame;
  const many = (from: number, n: number) => Array.from({ length: n }, (_, i) => hit(from + i));

  it('adds offsets to both game searches after the first page', () => {
    expect(buildSearchQuery('zelda', 50)).toContain('offset 50;');
    expect(buildNameQuery('zelda', 100)).toContain('offset 100;');
    expect(buildSearchQuery('zelda')).not.toContain('offset');
  });

  it('shows 30, keeps the rest for the next page, and never repeats a game', () => {
    const first = nextGamePage('zelda', FIRST_GAME_PAGE, {
      search: many(1, 50),
      name: many(40, 50),
    });
    expect(first.games).toHaveLength(30);
    expect(first.next).toMatchObject({ offset: 50, exhausted: false });
    // 89 different games, 30 shown.
    expect(first.next!.carry).toHaveLength(59);
    expect(needsFetch(first.next!)).toBe(false);

    const second = nextGamePage('zelda', first.next!, null);
    const ids = [...first.games, ...second.games].map((g) => g.id);
    expect(new Set(ids).size).toBe(60);
    expect(second.next!.offset).toBe(50);
  });

  it('drops games already shown when a later page brings them again', () => {
    const param = { offset: 50, carry: [], shown: [1, 2], exhausted: false };
    const page = nextGamePage('zelda', param, { search: [hit(1), hit(3)], name: [hit(2)] });
    expect(page.games.map((g) => g.id)).toEqual([3]);
  });

  it('ends when both searches came back short and nothing is left over', () => {
    const page = nextGamePage('zelda', FIRST_GAME_PAGE, {
      search: many(1, 10),
      name: many(5, 10),
    });
    expect(page.games).toHaveLength(14);
    expect(page.next).toBeNull();
  });

  it('pages events 30 at a time and asks for up to 500 companies', () => {
    expect(buildEventSearchQuery('state', 30)).toContain('limit 30;');
    expect(buildEventSearchQuery('state', 30)).toContain('offset 30;');
    expect(buildCompanySearchQuery('sony')).toContain('limit 500;');
  });

  it('ranks every company it is given, not just 20', () => {
    const hits = Array.from({ length: 45 }, (_, i) => ({
      id: i,
      name: `Studio ${i}`,
      developed: [1],
    }));
    expect(rankCompanies('studio', hits)).toHaveLength(45);
  });
});

describe('series and franchises', () => {
  const g = (game_type = 0, version_parent?: number) => ({ game_type, version_parent });

  it('searches by name for up to 500, with each game’s type', () => {
    const q = buildCollectionSearchQuery(' final "fantasy" ');
    expect(q).toContain('where name ~ *"final \\"fantasy\\""*;');
    expect(q).toContain('games.game_type, games.version_parent');
    expect(q).toContain('limit 500;');
  });

  it('counts only the games the page lists, leaves out empty ones, ranks like companies', () => {
    const ranked = rankCollections('final fantasy', 'series', [
      { id: 1, name: 'Dissidia Final Fantasy', games: [g(), g(), g()] },
      { id: 2, name: 'Final Fantasy', games: [g(), g(8), g(1), g(0, 99), g(5)] },
      { id: 3, name: 'Final Fantasy DLC pack', games: [g(1), g(2)] },
      { id: 4, name: 'Final Fantasy', games: [g()] },
    ]);
    expect(ranked).toEqual([
      { id: 2, name: 'Final Fantasy', kind: 'series', count: 2 },
      { id: 1, name: 'Dissidia Final Fantasy', kind: 'series', count: 3 },
    ]);
  });

  it('asks for a series’ or a franchise’s games, oldest first, without DLC or editions', () => {
    expect(buildCollectionGamesQuery('series', 7.9)).toContain(
      'where collections = (7) & version_parent = null & game_type = (0,4,8,9,10,11);',
    );
    expect(buildCollectionGamesQuery('franchise', 12)).toContain('where franchises = (12)');
  });

  it('puts undated games after dated ones and cancelled ones last', () => {
    const games = [
      { id: 1, name: 'C', game_status: 6, first_release_date: 100 },
      { id: 2, name: 'U' },
      { id: 3, name: 'B', first_release_date: 300 },
      { id: 4, name: 'A', first_release_date: 200 },
    ];
    expect(oldestFirst(games).map((x) => x.id)).toEqual([4, 3, 2, 1]);
  });

  it('newest first: undated (still to come) on top, then newest to oldest, cancelled last', () => {
    const games = [
      { id: 1, name: 'C', game_status: 6, first_release_date: 100 },
      { id: 2, name: 'U' },
      { id: 3, name: 'B', first_release_date: 300 },
      { id: 4, name: 'A', first_release_date: 200 },
      { id: 5, name: 'C2', game_status: 6 },
    ];
    expect(newestFirst(games).map((x) => x.id)).toEqual([2, 3, 4, 1, 5]);
  });

  it('bundles several queries into one multiquery', () => {
    expect(
      buildMultiquery([
        { endpoint: 'events', name: 'events', query: 'fields name;' },
        { endpoint: 'franchises', name: 'franchises', query: 'fields name;' },
      ]),
    ).toBe(
      'query events "events" { fields name; };\nquery franchises "franchises" { fields name; };',
    );
  });
});
