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
  buildPlatformSearchQuery,
  rankPlatforms,
  buildCharacterSearchQuery,
  rankCharacters,
  buildEngineSearchQuery,
  rankEngines,
  toPlatformDetails,
  europeanRelease,
  newestFirst,
  buildMultiquery,
  buildEngineGamesQuery,
  toCharacterPage,
  engineLinks,
  tagLinks,
  buildDetailsQuery,
  gameAwards,
  eventAwards,
  buildGameAwardsQuery,
  buildEditionsQuery,
  editionsFrom,
  buildEventAwardsQuery,
  buildEventAwardEntriesQuery,
  ceremonyOfEntries,
  awardIconId,
  awardIconUrl,
  eventAwardsFrom,
  buildPagedGamesQuery,
  filterTags,
  rankKeywords,
  buildKeywordSearchQuery,
  libraryLists,
  buildLibraryQuery,
  libraryIdBatches,
  alsoFound,
  buildAlsoFoundQuery,
  buildPricedPlatformsQuery,
  pricedPlatformRows,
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
    expect(query).toContain('where name ~ *"state of \\"play\\""*;');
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

describe('platforms, characters and engines', () => {
  const platform = (id: number, name: string, extra: object = {}) => ({ id, name, ...extra });

  it('finds a platform by its abbreviation first', () => {
    const ranked = rankPlatforms('ps5', [
      platform(1, 'PS5 Dev Kit Thing', { generation: 9 }),
      platform(167, 'PlayStation 5', { abbreviation: 'PS5', generation: 9 }),
    ]);
    expect(ranked.map((p) => p.id)).toEqual([167, 1]);
  });

  it('tidies IGDB’s type names ("Portable_console")', () => {
    const [vita] = rankPlatforms('vita', [
      platform(46, 'PlayStation Vita', { platform_type: { name: 'Portable_console' } }),
    ]);
    expect(vita.line).toBe('Portable console');
    expect(
      toPlatformDetails({
        id: 46,
        name: 'PlayStation Vita',
        platform_type: { name: 'Portable_console' },
      }).line,
    ).toBe('Portable console');
  });

  it('finds a platform by its alternative name', () => {
    const ranked = rankPlatforms('xsx', [
      platform(169, 'Xbox Series X|S', { abbreviation: 'Series X|S', alternative_name: 'XSX' }),
    ]);
    expect(ranked.map((p) => p.name)).toEqual(['Xbox Series X|S']);
  });

  it('puts newer generations first within a tier, and says what a platform is', () => {
    const ranked = rankPlatforms('playstation', [
      platform(48, 'PlayStation 4', {
        generation: 8,
        platform_type: { name: 'Console' },
        platform_family: { name: 'PlayStation' },
      }),
      platform(167, 'PlayStation 5', { generation: 9, platform_logo: { image_id: 'p5' } }),
    ]);
    expect(ranked.map((p) => p.id)).toEqual([167, 48]);
    expect(ranked[0].logoId).toBe('p5');
    expect(ranked[1].line).toBe('Console · PlayStation');
    expect(ranked[0].line).toBe('');
  });

  it('counts a character’s listed games and drops one with only DLC', () => {
    const ranked = rankCharacters('cloud', [
      {
        id: 1,
        name: 'Cloud Strife',
        games: [{ game_type: 0 }, { game_type: 8 }, { game_type: 1 }],
      },
      { id: 2, name: 'Cloudy DLC Guy', games: [{ game_type: 1 }] },
      { id: 3, name: 'Edition Cloud', mug_shot: { image_id: 'm' }, games: [{ version_parent: 9 }] },
    ]);
    expect(ranked.map((c) => [c.name, c.count])).toEqual([['Cloud Strife', 2]]);
  });

  it('ranks engines whose name starts with the words first', () => {
    const ranked = rankEngines('unreal', [
      { id: 1, name: 'The Unreal Thing' },
      {
        id: 439,
        name: 'Unreal Engine 4',
        logo: { image_id: 'u4' },
        companies: [{ name: 'Epic Games' }],
      },
    ]);
    expect(ranked.map((e) => e.name)).toEqual(['Unreal Engine 4', 'The Unreal Thing']);
    expect(ranked[0].companies).toEqual(['Epic Games']);
    expect(ranked[0].logoId).toBe('u4');
  });

  it('escapes quotes in the three name searches', () => {
    for (const build of [
      buildPlatformSearchQuery,
      buildCharacterSearchQuery,
      buildEngineSearchQuery,
    ]) {
      expect(build('a"b')).toContain('a\\"b');
    }
    expect(buildPlatformSearchQuery('ps5')).toContain('abbreviation ~ *"ps5"*');
    expect(buildPlatformSearchQuery('ps5')).toContain('alternative_name ~ *"ps5"*');
  });

  it('describes a platform: line, regions and only the hardware IGDB has', () => {
    const d = toPlatformDetails({
      id: 167,
      name: 'PlayStation 5',
      generation: 9,
      platform_type: { name: 'Console' },
      platform_family: { name: 'PlayStation' },
      versions: [
        {
          id: 273,
          name: 'Initial version',
          cpu: 'AMD Zen 2',
          memory: '16 GB',
          platform_version_release_dates: [
            { date: 1605139200, release_region: { region: 'north_america' } },
            { date: 1605744000, release_region: { region: 'europe' } },
          ],
        },
      ],
    });
    expect(d.line).toBe('Console · 9th generation · PlayStation');
    expect(d.versions[0].hardware).toEqual([
      { label: 'CPU', value: 'AMD Zen 2' },
      { label: 'Memory', value: '16 GB' },
    ]);
    expect(d.versions[0].dates.map((x) => x.region)).toEqual(['North America', 'Europe']);
    for (const [g, text] of [
      [1, '1st'],
      [2, '2nd'],
      [3, '3rd'],
      [7, '7th'],
    ] as const) {
      expect(toPlatformDetails({ id: 1, name: 'X', generation: g }).line).toBe(
        `${text} generation`,
      );
    }
  });

  it('dates the European release: Europe first, else worldwide, else none', () => {
    const v = (dates: { region: string; date: number }[]) => ({
      id: 1,
      name: 'v',
      hardware: [],
      dates,
    });
    expect(
      europeanRelease([
        v([
          { region: 'North America', date: 1 },
          { region: 'Europe', date: 5 },
        ]),
      ]),
    ).toBe(5);
    expect(
      europeanRelease([v([{ region: 'Europe', date: 9 }]), v([{ region: 'Europe', date: 7 }])]),
    ).toBe(7);
    expect(europeanRelease([v([{ region: 'Worldwide', date: 3 }])])).toBe(3);
    expect(europeanRelease([v([{ region: 'Japan', date: 3 }])])).toBeNull();
  });
});

describe('character and engine pages', () => {
  it('pages an engine’s games 100 at a time, sorted by IGDB in the order picked', () => {
    const q = buildEngineGamesQuery(13, 'oldest', 200);
    expect(q).toContain(
      'where game_engines = (13) & version_parent = null & game_type = (0,4,8,9,10,11);',
    );
    expect(q).toContain('sort first_release_date asc;');
    expect(q).toContain('limit 100;');
    expect(q).toContain('offset 200;');
    expect(buildEngineGamesQuery(13, 'newest', 0)).toContain('sort first_release_date desc;');
  });

  it('keeps a character’s games by the series rule, leaving out editions and DLC', () => {
    const page = toCharacterPage({
      id: 1,
      name: 'Cloud Strife',
      description: 'A mercenary.',
      mug_shot: { image_id: 'abc' },
      games: [
        { id: 1, name: 'Final Fantasy VII', game_type: 0 },
        { id: 2, name: 'Final Fantasy VII Remake', game_type: 8 },
        { id: 3, name: 'Deluxe Edition', game_type: 0, version_parent: 2 },
        { id: 4, name: 'A DLC', game_type: 1 },
      ],
    });
    expect(page).toMatchObject({
      name: 'Cloud Strife',
      imageId: 'abc',
      image: 'mug',
      description: 'A mercenary.',
      makers: [],
      total: 2,
      complete: true,
    });
    expect(page.games.map((g) => g.id)).toEqual([1, 2]);
  });

  it('gives a character without games or a picture an empty page', () => {
    expect(toCharacterPage({ id: 2, name: 'Nobody' })).toMatchObject({
      image: null,
      games: [],
      total: 0,
    });
  });
});

describe('tagLinks', () => {
  it('links a game’s genres and themes to their pages', () => {
    expect(buildDetailsQuery(1)).toContain('genres.id');
    expect(buildDetailsQuery(1)).toContain('themes.id');
    expect(tagLinks({ genres: [{ id: 31, name: 'Adventure' }] }, 'genres')).toEqual([
      { name: 'Adventure', link: ['/genre', 31] },
    ]);
    expect(tagLinks({ themes: [{ id: 19, name: 'Horror' }] }, 'themes')).toEqual([
      { name: 'Horror', link: ['/theme', 19] },
    ]);
  });

  it('names one without an id (details cached before ids were asked for) unlinked', () => {
    expect(tagLinks({ genres: [{ name: 'Adventure' }] }, 'genres')).toEqual([
      { name: 'Adventure', link: null },
    ]);
    expect(tagLinks({}, 'themes')).toEqual([]);
  });
});

describe('engineLinks', () => {
  it('links each of a game’s engines to its page', () => {
    expect(buildDetailsQuery(1)).toContain('game_engines.id');
    expect(engineLinks({ game_engines: [{ id: 982, name: 'Unreal Engine 5' }] })).toEqual([
      { name: 'Unreal Engine 5', link: ['/engine', 982] },
    ]);
  });

  it('names an engine without an id (details cached before ids were asked for) unlinked', () => {
    expect(engineLinks({ game_engines: [{ name: 'Dantelion' }] })).toEqual([
      { name: 'Dantelion', link: null },
    ]);
    expect(engineLinks({})).toEqual([]);
  });
});

describe('genres, themes and keywords', () => {
  it('pages a genre best rated: only games with at least 10 ratings, best first', () => {
    const q = buildPagedGamesQuery('genres', 31, 'rated', 100);
    expect(q).toContain(
      'where genres = (31) & version_parent = null & game_type = (0,4,8,9,10,11) & total_rating_count >= 10;',
    );
    expect(q).toContain('sort total_rating desc;');
    expect(q).toContain('limit 100;');
    expect(q).toContain('offset 100;');
    expect(q).toMatch(/fields [^;]*total_rating/);
    const newest = buildPagedGamesQuery('genres', 31, 'newest', 0);
    expect(newest).not.toContain('total_rating_count');
    expect(newest).toContain('sort first_release_date desc;');
  });

  it('keeps the engine query as it was', () => {
    const q = buildEngineGamesQuery(13, 'oldest', 0);
    expect(q).toContain('where game_engines = (13) & version_parent = null');
    expect(q).toContain('sort first_release_date asc;');
  });

  it('filters genres or themes by name, A to Z among equals', () => {
    const tags = [
      { id: 1, name: 'Horror' },
      { id: 2, name: 'Error' },
      { id: 3, name: 'Action' },
    ];
    expect(filterTags('ror', tags).map((t) => t.id)).toEqual([2, 1]);
    expect(filterTags('', tags).map((t) => t.id)).toEqual([3, 2, 1]);
  });

  it('ranks keywords: exact, then starting with, then containing', () => {
    const hits = [
      { id: 1, name: 'space time' },
      { id: 2, name: 'time travel' },
      { id: 3, name: 'time' },
    ];
    expect(rankKeywords('time', hits).map((t) => t.id)).toEqual([3, 2, 1]);
  });

  it('escapes a keyword search', () => {
    const q = buildKeywordSearchQuery('say "hi"');
    expect(q).toContain('\\"hi\\"');
    expect(q).toContain('limit 500;');
  });
});

describe('your library’s lists', () => {
  const nintendo = { id: 70, name: 'Nintendo', logo: { image_id: 'nin' } };
  const game = (id: number, extra: object) => ({ id, ...extra });

  it('is empty for an empty library', () => {
    expect(libraryLists([])).toEqual({
      companies: [],
      franchises: [],
      series: [],
      engines: [],
      keywords: [],
      characters: [],
    });
  });

  describe('characters', () => {
    const kratos = (games: number[]) => ({
      id: 1,
      name: 'Kratos',
      mug_shot: { image_id: 'kr' },
      games,
    });

    it('counts only your games, most first, then A–Z', () => {
      const lists = libraryLists(
        [game(1, {}), game(2, {}), game(3, {})],
        [
          { id: 2, name: 'Zeus', mug_shot: { image_id: 'ze' }, games: [1, 900] },
          { id: 3, name: 'Athena', mug_shot: { image_id: 'at' }, games: [2] },
          kratos([1, 2, 901]),
        ],
      );
      expect(lists.characters).toEqual([
        { id: 1, name: 'Kratos', logoId: 'kr', count: 2 },
        { id: 3, name: 'Athena', logoId: 'at', count: 1 },
        { id: 2, name: 'Zeus', logoId: 'ze', count: 1 },
      ]);
    });

    it('counts a character found in two batches once', () => {
      const lists = libraryLists([game(1, {}), game(2, {})], [kratos([1, 2]), kratos([1, 2])]);
      expect(lists.characters.map((c) => c.count)).toEqual([2]);
    });

    it('leaves out characters without a picture', () => {
      const lists = libraryLists([game(1, {})], [{ id: 4, name: 'Soldier', games: [1] }]);
      expect(lists.characters).toEqual([]);
    });
  });

  it('counts developers and publishers by your games, most first', () => {
    const lists = libraryLists([
      game(1, {
        involved_companies: [
          { developer: true, company: nintendo },
          { developer: false, publisher: false, company: { id: 9, name: 'Porting House' } },
        ],
      }),
      game(2, {
        involved_companies: [
          { developer: true, publisher: true, company: nintendo },
          { publisher: true, company: { id: 10, name: 'Sony' } },
        ],
      }),
    ]);
    expect(lists.companies).toEqual([
      { id: 70, name: 'Nintendo', logoId: 'nin', count: 2 },
      { id: 10, name: 'Sony', logoId: undefined, count: 1 },
    ]);
  });

  it('leaves out bookkeeping keywords', () => {
    const lists = libraryLists([
      game(1, {
        keywords: [
          { id: 1, name: 'achievements' },
          { id: 2, name: 'time travel' },
        ],
      }),
      game(2, { keywords: [{ id: 1, name: 'achievements' }] }),
    ]);
    expect(lists.keywords).toEqual([{ id: 2, name: 'time travel', logoId: undefined, count: 1 }]);
  });

  it('leaves out award nominations, which say nothing about what a game is', () => {
    const lists = libraryLists([
      game(1, {
        keywords: [
          { id: 3, name: 'the game awards - game of the year - nominee' },
          { id: 4, name: 'The Game Awards - Best Score or Music - Winner' },
          { id: 5, name: 'exploration' },
        ],
      }),
    ]);
    expect(lists.keywords.map((k) => k.name)).toEqual(['exploration']);
  });

  it('counts a franchise once per game', () => {
    const zelda = { id: 5, name: 'The Legend of Zelda' };
    const lists = libraryLists([
      game(1, { franchises: [zelda, zelda] }),
      game(2, { franchises: [zelda] }),
    ]);
    expect(lists.franchises.map((f) => f.count)).toEqual([2]);
  });

  it('asks for the batch’s games and their pictured characters in one request', () => {
    const q = buildLibraryQuery([12, 34]);
    expect(q).toContain('query games "games" {');
    expect(q).toContain('query characters "characters" {');
    expect(q).toContain('where games = (12,34) & mug_shot != null;');
    expect(q).toContain('where id = (12,34);');
  });

  it('never puts more ids in a batch than IGDB answers in one request (500)', () => {
    const ids = Array.from({ length: 600 }, (_, i) => 1000 + i);
    const batches = libraryIdBatches(ids, 3000);
    expect(batches.flat()).toEqual(ids);
    for (const b of batches) expect(b.length).toBeLessThanOrEqual(500);
  });

  it('splits a big library into id lists that fit a query', () => {
    const ids = Array.from({ length: 1000 }, (_, i) => 100_000 + i);
    const batches = libraryIdBatches(ids, 3000);
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toEqual(ids);
    for (const b of batches) expect(b.join(',').length).toBeLessThanOrEqual(3000);
  });
});

describe('also found in', () => {
  const listed = [{ game_type: 0 }];
  const answer = [
    { name: 'events', count: 3 },
    {
      name: 'companies',
      result: [
        { id: 1, name: 'Nintendo', developed: [1] },
        { id: 2, name: 'NINTENDO', published: [2] },
        { id: 3, name: 'Nintendo EPD', developed: [3] },
      ],
    },
    // A franchise with no game the page would list is left out, as on its tab.
    { name: 'franchises', result: [{ id: 4, name: 'Nintendo Land', games: [{ game_type: 3 }] }] },
    {
      name: 'series',
      result: [
        { id: 5, name: 'Nintendo Labo', games: listed },
        { id: 6, name: 'Nintendo Switch Sports', games: listed },
      ],
    },
    { name: 'platforms', count: 0 },
    {
      name: 'characters',
      result: [
        { id: 7, name: 'Nintendo Guy', games: listed },
        { id: 8, name: 'Nintendo Fan', games: [] },
      ],
    },
    { name: 'engines', count: 0 },
    { name: 'keywords', count: 0 },
    {
      name: 'genres',
      result: [
        { id: 1, name: 'Fighting' },
        { id: 2, name: 'Racing' },
      ],
    },
    { name: 'themes', result: [{ id: 3, name: 'Horror' }] },
  ];

  it('lists the other kinds with matches, in tab order, counted as their tabs list them', () => {
    expect(alsoFound(answer, 'nintendo')).toEqual([
      { kind: 'events', count: 3 },
      { kind: 'companies', count: 2 },
      { kind: 'series', count: 2 },
      { kind: 'characters', count: 1 },
    ]);
  });

  it('counts genres and themes from their lists in the same answer, after engines', () => {
    const found = alsoFound(
      [
        ...answer.slice(0, 6),
        { name: 'engines', count: 600 },
        { name: 'keywords', count: 4 },
        ...answer.slice(8),
      ],
      'fight',
    );
    expect(found.slice(-3)).toEqual([
      { kind: 'engines', count: 600 },
      { kind: 'genres', count: 1 },
      { kind: 'keywords', count: 4 },
    ]);
  });

  it('asks for every other kind in one multiquery, listing the ones whose tabs leave some out', () => {
    const query = buildAlsoFoundQuery('mario');
    // Genres and themes ride along, so a pause in typing on Games stays at 3 requests.
    expect(query.match(/query /g)).toHaveLength(10);
    expect(query).toContain('query genres "genres" { fields name; sort name asc; limit 500; };');
    expect(query).toContain('query themes "themes"');
    expect(query).toContain('query events/count "events"');
    expect(query).toContain('query characters "characters"');
    expect(query).toContain('query collections "series"');
    expect(query).toContain('query game_engines/count "engines"');
    // Events are counted as the Events tab lists them, undated ones too.
    expect(query).not.toContain('start_time != null');
  });
});

describe('the consoles with prices', () => {
  it('asks for the price table’s consoles', () => {
    expect(buildPricedPlatformsQuery()).toContain('where id = (9,48,167,12,49,169,5,41,130,508);');
  });

  it('lists them newest first by their European launch, as Search rows', () => {
    const rows = pricedPlatformRows([
      { id: 9, name: 'PlayStation 3', platform_family: { name: 'PlayStation' } },
      { id: 130, name: 'Nintendo Switch', platform_type: { name: 'Console' } },
    ]);
    expect(rows.map((r) => r.id)).toEqual([130, 9]);
    expect(rows[1].line).toBe('PlayStation');
    const all = pricedPlatformRows(
      [9, 48, 167, 12, 49, 169, 5, 41, 130, 508].map((id) => ({ id, name: String(id) })),
    );
    // Switch 2, PS5, Series X|S, Switch, PS4, Xbox One, Wii U, PS3, Wii, Xbox 360.
    expect(all.map((r) => r.id)).toEqual([508, 167, 169, 130, 48, 49, 41, 9, 5, 12]);
  });
});

describe('editions', () => {
  it('asks for a game’s editions', () => {
    expect(buildEditionsQuery(119133)).toBe(
      'fields name, version_title, summary, first_release_date; where version_parent = 119133; limit 50;',
    );
  });

  it('names editions by their edition title, oldest first, undated last', () => {
    expect(
      editionsFrom([
        {
          id: 3,
          name: 'Elden Ring: Deluxe Edition',
          version_title: 'Deluxe Edition',
          first_release_date: 200,
        },
        { id: 2, name: 'Elden Ring Undated' },
        {
          id: 1,
          name: 'Elden Ring: Launch Edition',
          version_title: 'Launch Edition',
          summary: 'It includes: a SteelBook',
          first_release_date: 100,
        },
      ]),
    ).toEqual([
      { id: 1, name: 'Launch Edition', summary: 'It includes: a SteelBook' },
      { id: 3, name: 'Deluxe Edition', summary: null },
      { id: 2, name: 'Elden Ring Undated', summary: null },
    ]);
  });
});

describe('awards', () => {
  it('asks for a game’s award entries, through to the show and its event, on their own', () => {
    const q = buildGameAwardsQuery(1);
    expect(q).toContain('award_entries.winner');
    expect(q).toContain('award_entries.award_category.name');
    expect(q).toContain('award_entries.award_category.award_ceremony.award_series.name');
    expect(q).toContain('award_entries.award_category.award_ceremony.event.start_time');
    expect(q).toContain('award_entries.award_category.award_ceremony.event.name');
    expect(q).toContain('where id = 1;');
    // Kept out of the page's own query: a field IGDB rejects fails only the awards.
    expect(buildDetailsQuery(1)).not.toContain('award_');
  });

  it('asks for an event’s categories with each nominee’s name and cover, on their own', () => {
    const q = buildEventAwardsQuery(1);
    expect(q).toContain('award_ceremony.award_categories.name');
    expect(q).toContain('award_ceremony.award_categories.award_entries.winner');
    expect(q).toContain('award_ceremony.award_categories.award_entries.game.name');
    expect(q).toContain('award_ceremony.award_categories.award_entries.game.cover.image_id');
    expect(q).toContain('where id = 1;');
    expect(buildEventQuery(1)).not.toContain('award_');
  });

  const won = { won: true, iconId: null };
  const nominated = { won: false, iconId: null };
  const tga = (year: number, id: number) => ({
    award_series: { name: 'The Game Awards' },
    event: { id, start_time: Date.UTC(year, 11, 8) / 1000 },
  });

  it('asks for each category’s icon and its type’s icon', () => {
    for (const [q, prefix] of [
      [buildGameAwardsQuery(1), 'award_entries.award_category.'],
      [buildEventAwardEntriesQuery(1), 'award_category.'],
      [buildEventAwardsQuery(1), 'award_ceremony.award_categories.'],
    ] as const) {
      expect(q).toContain(`${prefix}award_category_icon.image_id`);
      expect(q).toContain(`${prefix}award_category_type.award_category_type_icon.image_id`);
    }
  });

  it('picks the category’s icon, else its type’s', () => {
    expect(
      awardIconId({
        award_category_icon: { image_id: 'c1' },
        award_category_type: { award_category_type_icon: { image_id: 't1' } },
      }),
    ).toBe('c1');
    expect(
      awardIconId({ award_category_type: { award_category_type_icon: { image_id: 't1' } } }),
    ).toBe('t1');
    expect(awardIconId({})).toBeNull();
    expect(awardIconUrl('c1')).toBe('https://images.igdb.com/igdb/image/upload/t_logo_med/c1.png');
  });

  it('lists wins first, then nominations, each newest show first, with icons', () => {
    const at = (name: string, year: number, extra = {}) => ({
      name,
      award_ceremony: tga(year, year),
      ...extra,
    });
    expect(
      gameAwards({
        award_entries: [
          { award_category: at('Best Score', 2023, { award_category_icon: { image_id: 'i1' } }) },
          { winner: true, award_category: at('Best RPG', 2022) },
          { award_category: at('Best Art', 2024) },
          { winner: true, award_category: at('Game of the Year', 2023) },
        ],
      }).map((a) => [a.category, a.won, a.iconId]),
    ).toEqual([
      ['Game of the Year', true, null],
      ['Best RPG', true, null],
      ['Best Art', false, null],
      ['Best Score', false, 'i1'],
    ]);
  });

  it('keeps a game entered twice in one category once, as a win', () => {
    const category = { name: 'Best Indie', award_ceremony: tga(2023, 6) };
    expect(
      gameAwards({
        award_entries: [{ award_category: category }, { winner: true, award_category: category }],
      }),
    ).toEqual([
      { category: 'Best Indie', show: 'The Game Awards 2023', eventId: 6, won: true, iconId: null },
    ]);
  });

  it('carries each category’s icon onto the event’s awards, from either lookup', () => {
    const icon = { award_category_icon: { image_id: 'c1' } };
    const viaEntries = ceremonyOfEntries([
      {
        winner: true,
        game: { id: 1, name: 'A' },
        award_category: { id: 2, name: 'GOTY', ...icon },
      },
    ]);
    expect(eventAwards(viaEntries)[0].iconId).toBe('c1');
    expect(
      eventAwards({
        award_ceremony: {
          award_categories: [
            {
              id: 2,
              name: 'GOTY',
              ...icon,
              award_entries: [{ winner: true, game: { id: 1, name: 'A' } }],
            },
          ],
        },
      })[0].iconId,
    ).toBe('c1');
  });

  it('lists a game’s wins, newest show first, then by category, with the show and year', () => {
    expect(
      gameAwards({
        award_entries: [
          { winner: true, award_category: { name: 'Best RPG', award_ceremony: tga(2022, 5) } },
          { winner: false, award_category: { name: 'Best Score', award_ceremony: tga(2023, 6) } },
          {
            winner: true,
            award_category: { name: 'Game of the Year', award_ceremony: tga(2023, 6) },
          },
          {
            winner: true,
            award_category: { name: 'Best Narrative', award_ceremony: tga(2023, 6) },
          },
        ],
      }),
    ).toEqual([
      { category: 'Best Narrative', show: 'The Game Awards 2023', eventId: 6, ...won },
      { category: 'Game of the Year', show: 'The Game Awards 2023', eventId: 6, ...won },
      { category: 'Best RPG', show: 'The Game Awards 2022', eventId: 5, ...won },
      // Then what it was only nominated for.
      { category: 'Best Score', show: 'The Game Awards 2023', eventId: 6, ...nominated },
    ]);
  });

  it('names the show alone without a date, and puts undated wins last', () => {
    expect(
      gameAwards({
        award_entries: [
          {
            winner: true,
            award_category: {
              name: 'Best Art',
              award_ceremony: { award_series: { name: 'BAFTA' } },
            },
          },
          { winner: true, award_category: { name: 'Best RPG', award_ceremony: tga(2020, 5) } },
          { winner: true, award_category: { name: 'Best Indie' } },
        ],
      }),
    ).toEqual([
      { category: 'Best RPG', show: 'The Game Awards 2020', eventId: 5, ...won },
      { category: 'Best Art', show: 'BAFTA', eventId: null, ...won },
      { category: 'Best Indie', show: null, eventId: null, ...won },
    ]);
  });

  it('names a show without a date by its event, which may carry the year', () => {
    expect(
      gameAwards({
        award_entries: [
          {
            winner: true,
            award_category: {
              name: 'Best Audio Design',
              award_ceremony: {
                award_series: { name: 'Golden Joystick Awards' },
                event: { id: 9, name: 'Golden Joystick Awards 2025' },
              },
            },
          },
        ],
      }),
    ).toEqual([
      { category: 'Best Audio Design', show: 'Golden Joystick Awards 2025', eventId: 9, ...won },
    ]);
  });

  it('has no wins without award entries', () => {
    expect(gameAwards({})).toEqual([]);
  });

  const game = (id: number, name: string) => ({ id, name });

  it('lists an event’s categories by id, winners first then A–Z, each game once', () => {
    expect(
      eventAwards({
        award_ceremony: {
          award_categories: [
            {
              id: 9,
              name: 'Best Score',
              award_entries: [{ winner: true, game: game(3, 'Celeste') }],
            },
            {
              id: 2,
              name: 'Game of the Year',
              award_entries: [
                { game: game(2, 'Zelda') },
                { game: game(1, 'Alan Wake 2') },
                { winner: true, game: game(4, 'Baldur’s Gate 3') },
                { game: game(1, 'Alan Wake 2') },
                { winner: true, game: game(5, 'Tied Game') },
              ],
            },
          ],
        },
      }).map((c) => [c.name, c.nominees.map((n) => `${n.game.name}${n.winner ? ' 🏆' : ''}`)]),
    ).toEqual([
      ['Game of the Year', ['Baldur’s Gate 3 🏆', 'Tied Game 🏆', 'Alan Wake 2', 'Zelda']],
      ['Best Score', ['Celeste 🏆']],
    ]);
  });

  it('keeps a game nominated twice once, as the winner when either entry won', () => {
    const [category] = eventAwards({
      award_ceremony: {
        award_categories: [
          {
            id: 1,
            name: 'Best Indie',
            award_entries: [
              { game: game(3, 'Celeste') },
              { winner: true, game: game(3, 'Celeste') },
            ],
          },
        ],
      },
    });
    expect(category.nominees).toEqual([{ game: game(3, 'Celeste'), winner: true }]);
  });

  it('leaves out entries without a game and categories without nominees', () => {
    expect(
      eventAwards({
        award_ceremony: {
          award_categories: [
            { id: 1, name: 'Empty' },
            { id: 2, name: 'No games', award_entries: [{ winner: true }] },
          ],
        },
      }),
    ).toEqual([]);
    expect(eventAwards({})).toEqual([]);
  });
});

describe('an event’s awards, found from its award entries', () => {
  it('asks for the entries whose ceremony is held at the event', () => {
    const q = buildEventAwardEntriesQuery(753);
    expect(q).toContain('fields winner, game.name, game.cover.image_id, award_category.name,');
    expect(q).toContain('where award_category.award_ceremony.event = 753;');
    expect(q).toContain('limit 500;');
  });

  it('groups the entries by category', () => {
    expect(
      ceremonyOfEntries([
        { winner: true, game: { id: 1, name: 'A' }, award_category: { id: 2, name: 'GOTY' } },
        { game: { id: 3, name: 'B' }, award_category: { id: 2, name: 'GOTY' } },
        { game: { id: 4, name: 'C' }, award_category: { id: 5, name: 'Best Score' } },
        { game: { id: 6, name: 'D' } },
      ]),
    ).toEqual({
      award_ceremony: {
        award_categories: [
          {
            id: 2,
            name: 'GOTY',
            award_entries: [
              { winner: true, game: { id: 1, name: 'A' } },
              { winner: undefined, game: { id: 3, name: 'B' } },
            ],
          },
          {
            id: 5,
            name: 'Best Score',
            award_entries: [{ winner: undefined, game: { id: 4, name: 'C' } }],
          },
        ],
      },
    });
  });

  const viaEvent = { award_ceremony: { award_categories: [{ id: 9, name: 'Via event' }] } };
  const entry = { game: { id: 1, name: 'A' }, award_category: { id: 2, name: 'GOTY' } };

  it('uses the entries when there are some', async () => {
    const got = await eventAwardsFrom(
      async () => [entry],
      async () => viaEvent,
    );
    expect(got.award_ceremony?.award_categories?.[0].name).toBe('GOTY');
  });

  it('falls back to the event’s own ceremony when no entries come back, or IGDB refuses', async () => {
    expect(
      await eventAwardsFrom(
        async () => [],
        async () => viaEvent,
      ),
    ).toEqual(viaEvent);
    expect(
      await eventAwardsFrom(
        async () => {
          throw new Error('IGDB request failed (400)');
        },
        async () => viaEvent,
      ),
    ).toEqual(viaEvent);
  });
});

describe('event search', () => {
  it('finds events without a date too', () => {
    const q = buildEventSearchQuery('golden joystick');
    expect(q).toContain('where name ~ *"golden joystick"*;');
    expect(q).not.toContain('start_time != null');
  });
});
