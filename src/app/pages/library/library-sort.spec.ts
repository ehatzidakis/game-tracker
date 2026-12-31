import type { GamingEvent, TrackedGame } from '../../../../api/_lib/models.js';
import {
  browseOrder,
  clockTight,
  compareBy,
  countedHours,
  EVENT_SORTS,
  eventYearGroups,
  sortEvents,
  COPY_TABS,
  DEFAULT_SORT,
  groupByYear,
  coverHltb,
  coverWidth,
  hltbFit,
  hltbHours,
  LIBRARY_TABS,
  matchesCopy,
  nextOrder,
  orderFor,
  searchLibrary,
  splitEvents,
  sortAvailable,
} from './library-sort';

const game = (name: string, extra: Partial<TrackedGame>) => ({ name, ...extra }) as TrackedGame;
const names = (games: TrackedGame[]) => games.map((g) => g.name);
const today = '2026-11-08';

describe('library sorting', () => {
  it('opens on Completed, with each tab’s own default sort', () => {
    expect(LIBRARY_TABS).toEqual(['completed', 'wishlist', 'backlog', 'shelved']);
    expect(DEFAULT_SORT).toEqual({
      completed: 'completed',
      backlog: 'release',
      wishlist: 'release',
      shelved: 'release',
    });
  });

  const games = [
    game('Old', { releaseDate: '2020-05-01' }),
    game('TBA', { releaseDate: null }),
    game('Soon', { releaseDate: '2026-11-19' }),
    game('Later', { releaseDate: '2027-05-20' }),
    game('Recent', { releaseDate: '2026-10-29' }),
  ];

  it('sorts by newest release on Backlog and Shelved, TBA last', () => {
    expect(names([...games].sort(compareBy('release', 'backlog', today)))).toEqual([
      'Later',
      'Soon',
      'Recent',
      'Old',
      'TBA',
    ]);
  });

  it('sorts the Wishlist by what comes out soonest, then no date, then already out', () => {
    expect(names([...games].sort(compareBy('release', 'wishlist', today)))).toEqual([
      'Soon',
      'Later',
      'TBA',
      'Recent',
      'Old',
    ]);
  });

  it('puts the Wishlist nearest today first: already out newest first, then soonest, then no date', () => {
    expect(names([...games].sort(compareBy('release', 'wishlist', today, 'nearest')))).toEqual([
      'Recent',
      'Old',
      'Soon',
      'Later',
      'TBA',
    ]);
    const sorted = [...games].sort(compareBy('release', 'wishlist', today, 'nearest'));
    expect(
      groupByYear('wishlist', 'release', sorted, today)!.map((g) => [g.title, names(g.games)]),
    ).toEqual([
      ['2 already out', ['Recent', 'Old']],
      ['1 in 2026', ['Soon']],
      ['1 in 2027', ['Later']],
      ['1 without a date', ['TBA']],
    ]);
  });

  it('takes the nearest-first order as the usual one for any other sort', () => {
    const rated = [game('A', { rating: 3 }), game('B', { rating: 5 })];
    expect(names(rated.sort(compareBy('rating', 'wishlist', today, 'nearest')))).toEqual([
      'B',
      'A',
    ]);
  });

  it('cycles the order button off, reversed, nearest first, where nearest first applies', () => {
    expect(nextOrder('usual', true)).toBe('reversed');
    expect(nextOrder('reversed', true)).toBe('nearest');
    expect(nextOrder('nearest', true)).toBe('usual');
    // Any other tab or sort: just on and off.
    expect(nextOrder('reversed', false)).toBe('usual');
    // A nearest-first order kept from the Wishlist's release sort counts as off elsewhere.
    expect(nextOrder('nearest', false)).toBe('reversed');
  });

  it('turns the button state into what the sort takes', () => {
    expect(orderFor('usual', true)).toBe(false);
    expect(orderFor('reversed', true)).toBe(true);
    expect(orderFor('nearest', true)).toBe('nearest');
    expect(orderFor('nearest', false)).toBe(false);
  });

  it('groups completed games by year, latest first', () => {
    const at = (y: number, m: number) => new Date(y, m, 10, 12).getTime();
    const done = [
      game('A', { completedAt: at(2025, 2) }),
      game('B', { completedAt: at(2026, 9) }),
      game('C', { completedAt: null }),
      game('D', { completedAt: at(2026, 1) }),
    ].sort(compareBy('completed', 'completed', today));
    expect(
      groupByYear('completed', 'completed', done, today)!.map((g) => [g.title, names(g.games)]),
    ).toEqual([
      ['2 in 2026', ['B', 'D']],
      ['1 in 2025', ['A']],
      ['1 without a date', ['C']],
    ]);
  });

  it('groups the Wishlist by release year, soonest first, then no date, then already out', () => {
    const sorted = [...games].sort(compareBy('release', 'wishlist', today));
    expect(
      groupByYear('wishlist', 'release', sorted, today)!.map((g) => [g.title, names(g.games)]),
    ).toEqual([
      ['1 in 2026', ['Soon']],
      ['1 in 2027', ['Later']],
      ['1 without a date', ['TBA']],
      ['2 already out', ['Recent', 'Old']],
    ]);
  });

  it('only groups Completed by date completed and Wishlist by release date', () => {
    expect(groupByYear('wishlist', 'name', games, today)).toBeNull();
    expect(groupByYear('backlog', 'release', games, today)).toBeNull();
  });

  it('sorts Completed by rating, highest first, unrated last', () => {
    const rated = [
      game('A', { rating: 7 }),
      game('B', { rating: null }),
      game('C', { rating: 8.5 }),
    ];
    expect(names(rated.sort(compareBy('rating', 'completed', today)))).toEqual(['C', 'A', 'B']);
  });

  it('sorts by playtime, most played first, none last, and flips either way', () => {
    const played = () => [
      game('A', { hoursPlayed: 12.5 }),
      game('B', { hoursPlayed: null }),
      game('C', { hoursPlayed: 40 }),
      game('D', { hoursPlayed: 0 }),
    ];
    expect(names(played().sort(compareBy('playtime', 'shelved', today)))).toEqual([
      'C',
      'A',
      'B',
      'D',
    ]);
    expect(names(played().sort(compareBy('playtime', 'shelved', today, true)))).toEqual([
      'A',
      'C',
      'B',
      'D',
    ]);
  });

  it('puts DLC last by playtime, with the games without one, A–Z either way', () => {
    const played = () => [
      game('Phantom Liberty', { parentId: 1, hoursPlayed: 137 }),
      game('Hades', { hoursPlayed: 20 }),
      game('Burning Shores', { parentId: 2, hoursPlayed: 113 }),
      game('Cyberpunk', { hoursPlayed: 137 }),
    ];
    const last = ['Burning Shores', 'Phantom Liberty'];
    const sorted = (reversed: boolean) =>
      names(played().sort(compareBy('playtime', 'completed', today, reversed)));
    expect(sorted(false)).toEqual(['Cyberpunk', 'Hades', ...last]);
    expect(sorted(true)).toEqual(['Hades', 'Cyberpunk', ...last]);
  });

  it('sorts by OpenCritic score, highest first, games without one last either way', () => {
    const scores = { 1: 88, 3: 95, 4: 88 };
    const scored = () => [
      game('B', { igdbId: 1 }),
      game('None', { igdbId: 2 }),
      game('Top', { igdbId: 3 }),
      game('A', { igdbId: 4 }),
    ];
    const sorted = (reversed: boolean) =>
      names(scored().sort(compareBy('critics', 'backlog', today, reversed, scores)));
    // The same score: A–Z.
    expect(sorted(false)).toEqual(['Top', 'A', 'B', 'None']);
    expect(sorted(true)).toEqual(['A', 'B', 'Top', 'None']);
    // Before the scores have loaded, it falls back to A–Z.
    expect(names(scored().sort(compareBy('critics', 'backlog', today)))).toEqual([
      'A',
      'B',
      'None',
      'Top',
    ]);
  });

  it('reverses each sort, keeping games without a value last', () => {
    const rated = [
      game('A', { rating: 7 }),
      game('B', { rating: null }),
      game('C', { rating: 8.5 }),
    ];
    expect(names(rated.sort(compareBy('rating', 'completed', today, true)))).toEqual([
      'A',
      'C',
      'B',
    ]);
    const byName = [game('B', {}), game('A', {}), game('C', {})];
    expect(names(byName.sort(compareBy('name', 'backlog', today, true)))).toEqual(['C', 'B', 'A']);
    const released = [
      game('Old', { releaseDate: '2020-01-01' }),
      game('TBA', { releaseDate: null }),
      game('New', { releaseDate: '2025-01-01' }),
    ];
    expect(names(released.sort(compareBy('release', 'backlog', today, true)))).toEqual([
      'Old',
      'New',
      'TBA',
    ]);
  });

  it('flips the Wishlist order and its year groups when reversed', () => {
    const wished = [
      game('Soon', { releaseDate: '2026-12-01' }),
      game('Later', { releaseDate: '2027-05-01' }),
      game('TBA', { releaseDate: null }),
      game('Out', { releaseDate: '2026-01-01' }),
    ].sort(compareBy('release', 'wishlist', today, true));
    expect(names(wished)).toEqual(['Out', 'TBA', 'Later', 'Soon']);
    expect(groupByYear('wishlist', 'release', wished, today)!.map((g) => g.title)).toEqual([
      '1 already out',
      '1 without a date',
      '1 in 2027',
      '1 in 2026',
    ]);
  });
});

describe('library search', () => {
  const library = [
    game('God of War', {}),
    game('God of War Ragnarök', {}),
    game("Marvel's Spider-Man 2", {}),
    game('Doom Eternal', {}),
    game('Astro Bot', {}),
  ];
  const find = (q: string) => names(searchLibrary(library, q));

  it('matches titles ignoring case, accents and punctuation', () => {
    expect(find('ragnarok')).toEqual(['God of War Ragnarök']);
    expect(find('marvels')).toEqual(["Marvel's Spider-Man 2"]);
    expect(find('spider man')).toEqual(["Marvel's Spider-Man 2"]);
    expect(find('god ragnarok')).toEqual(['God of War Ragnarök']);
  });

  it('puts titles starting with what you typed first, then word starts, then the rest', () => {
    expect(find('god')).toEqual(['God of War', 'God of War Ragnarök']);
    // 'r': Ragnarök has a word starting with it, the rest just contain it.
    expect(find('r')).toEqual([
      'God of War Ragnarök',
      'Astro Bot',
      'Doom Eternal',
      'God of War',
      "Marvel's Spider-Man 2",
    ]);
    expect(find('')).toEqual([]);
    expect(find('zelda')).toEqual([]);
  });
});

describe('physical, digital, subscription and rented copies', () => {
  it('filters the owned tabs by disc, download, subscription or rent', () => {
    const disc = { name: 'Disc', copy: 'physical' } as TrackedGame;
    const oldDisc = { name: 'Old disc', physical: true } as TrackedGame;
    const download = { name: 'Download', copy: 'digital' } as TrackedGame;
    const unsaid = { name: 'Unsaid' } as TrackedGame;
    const pass = { name: 'Pass', copy: 'subscription', physical: false } as TrackedGame;
    const rented = { name: 'Rented', copy: 'rent', physical: false } as TrackedGame;
    const all = [disc, oldDisc, download, unsaid, pass, rented];
    expect(all.filter((g) => matchesCopy(g, 'physical'))).toEqual([disc, oldDisc]);
    expect(all.filter((g) => matchesCopy(g, 'digital'))).toEqual([download, unsaid]);
    expect(all.filter((g) => matchesCopy(g, 'subscription'))).toEqual([pass]);
    expect(all.filter((g) => matchesCopy(g, 'rent'))).toEqual([rented]);
    expect(all.filter((g) => matchesCopy(g, 'all'))).toHaveLength(6);
    expect(COPY_TABS).toEqual(['completed', 'backlog', 'shelved']);
  });

  it('filters DLC by its own kind, apart from Digital', () => {
    const dlc = { name: 'DLC', parentId: 1 } as TrackedGame;
    const unsaid = { name: 'Unsaid' } as TrackedGame;
    expect(matchesCopy(dlc, 'dlc')).toBe(true);
    expect(matchesCopy(dlc, 'digital')).toBe(false);
    expect(matchesCopy(unsaid, 'digital')).toBe(true);
    expect(matchesCopy(unsaid, 'dlc')).toBe(false);
  });
});

describe('sorting past events', () => {
  const ev = (id: string, title: string, startsAt: string) =>
    ({ id, title, kind: 'other', igdbId: 1, startsAt: Date.parse(startsAt) }) as GamingEvent;
  const events = [
    ev('a', 'Nintendo Direct', '2026-06-10T14:00:00Z'),
    ev('b', 'The Game Awards 2025', '2025-12-12T01:00:00Z'),
    ev('c', 'State of Play', '2026-09-03T13:00:00Z'),
    ev('d', 'Nintendo Direct Mini', '2025-03-27T14:00:00Z'),
  ];
  const ids = (list: GamingEvent[]) => list.map((e) => e.id);

  it('by air date: latest first, or oldest first reversed', () => {
    expect(ids(sortEvents(events, 'airdate'))).toEqual(['c', 'a', 'b', 'd']);
    expect(ids(sortEvents(events, 'airdate', true))).toEqual(['d', 'b', 'a', 'c']);
  });

  it('by company: A–Z, each company’s latest first, events without one last either way', () => {
    expect(ids(sortEvents(events, 'company'))).toEqual(['a', 'd', 'c', 'b']);
    expect(ids(sortEvents(events, 'company', true))).toEqual(['c', 'a', 'd', 'b']);
  });

  it('by year: in groups, latest year first', () => {
    const groups = eventYearGroups(sortEvents(events, 'year'));
    expect(groups.map((g) => [g.title, ids(g.events)])).toEqual([
      ['2 in 2026', ['c', 'a']],
      ['2 in 2025', ['b', 'd']],
    ]);
    expect(EVENT_SORTS.map((s) => s.label)).toEqual(['Air date', 'Company', 'Year']);
  });
});

describe('HowLongToBeat on the Backlog', () => {
  const hltb = (main: number | null, extra: number | null, completionist: number | null) => ({
    hltb: { main, extra, completionist },
  });
  const games = [
    game('Long', hltb(40, 60, 120)),
    game('None', {}),
    game('Short', hltb(5, 8, 15)),
    game('No extra', hltb(10, null, 30)),
  ];

  it('sorts by each of its times, shortest first, games without that time last', () => {
    expect(names([...games].sort(compareBy('hltb-main', 'backlog', today)))).toEqual([
      'Short',
      'No extra',
      'Long',
      'None',
    ]);
    expect(names([...games].sort(compareBy('hltb-extra', 'backlog', today)))).toEqual([
      'Short',
      'Long',
      'No extra',
      'None',
    ]);
    expect(names([...games].sort(compareBy('hltb-completionist', 'backlog', today)))).toEqual([
      'Short',
      'No extra',
      'Long',
      'None',
    ]);
  });

  it('reversed, longest first, still with games without that time last', () => {
    expect(names([...games].sort(compareBy('hltb-main', 'backlog', today, true)))).toEqual([
      'Long',
      'No extra',
      'Short',
      'None',
    ]);
  });

  it('on the Wishlist counts only games already out, the rest last', () => {
    const wishlist = [
      game('Coming', { releaseDate: '2027-03-01', ...hltb(2, 3, 4) }),
      game('Out long', { releaseDate: '2025-01-10', ...hltb(30, 40, 50) }),
      game('Out short', { releaseDate: '2026-11-08', ...hltb(6, 9, 12) }),
      game('Out, no times', { releaseDate: '2026-02-01' }),
    ];
    expect(names([...wishlist].sort(compareBy('hltb-main', 'wishlist', today)))).toEqual([
      'Out short',
      'Out long',
      'Coming',
      'Out, no times',
    ]);
  });

  it('shows the three times in whole hours on the cover, "–" for one not typed in', () => {
    expect(hltbHours({ main: 23.5, extra: 40.2, completionist: 80 })).toEqual(['24', '40', '80']);
    expect(hltbHours({ main: 12, extra: null, completionist: 45 })).toEqual(['12', '–', '45']);
    expect(hltbHours({ main: 0.25, extra: 1, completionist: null })).toEqual(['<1', '1', '–']);
    expect(hltbHours({ main: null, extra: null, completionist: null })).toEqual([]);
    expect(hltbHours(null)).toEqual([]);
    expect(hltbHours(undefined)).toEqual([]);
  });
});

describe('HowLongToBeat on the covers', () => {
  const times = { hltb: { main: 12, extra: 24, completionist: 31 } };

  it('puts your time over the time that matches how far you got (a Platinum is Completionist)', () => {
    const done = (completion: TrackedGame['completion']) =>
      coverHltb(
        game('Done', { status: 'completed', hoursPlayed: 34.4, completion, ...times }),
        today,
      );
    expect(done('platinum')).toEqual({
      cells: ['12', '24', '31'],
      mine: '34',
      platinum: true,
      mineColumn: 6,
      dlc: 0,
    });
    expect(done('main_sides')?.mineColumn).toBe(4);
    expect(done('main_sides')?.platinum).toBe(false);
    expect(done('main')?.mineColumn).toBe(2);
  });

  it('puts your time over the logo without a completion style', () => {
    const playing = game('Playing', {
      status: 'backlog',
      playing: true,
      hoursPlayed: 5,
      completion: null,
      ...times,
    });
    expect(coverHltb(playing, today)).toEqual({
      cells: ['12', '24', '31'],
      mine: '5',
      platinum: false,
      mineColumn: 1,
      dlc: 0,
    });
  });

  it('shows no time of yours where the cover never shows it, or without one', () => {
    const notPlaying = game('Backlog', { status: 'backlog', hoursPlayed: 3, ...times });
    expect(coverHltb(notPlaying, today)?.mine).toBeNull();
    const unplayed = game('Shelved', { status: 'shelved', hoursPlayed: null, ...times });
    expect(coverHltb(unplayed, today)?.mine).toBeNull();
  });

  it('puts a Platinum’s trophy over Completionist, even without a time of yours', () => {
    const plat = game('Plat', {
      status: 'completed',
      completion: 'platinum',
      hoursPlayed: null,
      ...times,
    });
    expect(coverHltb(plat, today)).toEqual({
      cells: ['12', '24', '31'],
      mine: null,
      platinum: true,
      mineColumn: 6,
      dlc: 0,
    });
  });

  it('says how many DLC your time includes, only next to a time of yours', () => {
    const done = { status: 'completed', completion: 'main', ...times } as const;
    expect(coverHltb(game('Main', { ...done, hoursPlayed: 34 }), today, 2)?.dlc).toBe(2);
    expect(coverHltb(game('Main', { ...done, hoursPlayed: null }), today, 2)?.dlc).toBe(0);
  });

  it('shows a DLC its own times to beat, without a time of yours', () => {
    const dlc = game('DLC', { status: 'completed', parentId: 1, hoursPlayed: 137, ...times });
    expect(coverHltb(dlc, today)).toMatchObject({ cells: ['12', '24', '31'], mine: null });
  });

  it('shows nothing without any time, or on a Wishlist game not out yet', () => {
    expect(coverHltb(game('None', { status: 'completed', hoursPlayed: 10 }), today)).toBeNull();
    const coming = game('Coming', { status: 'wishlist', releaseDate: '2027-01-01', ...times });
    expect(coverHltb(coming, today)).toBeNull();
    const out = game('Out', { status: 'wishlist', releaseDate: '2026-01-01', ...times });
    expect(coverHltb(out, today)?.cells).toEqual(['12', '24', '31']);
  });
});

describe('the Events tab', () => {
  const now = Date.parse('2026-11-20T12:00:00Z');
  const hour = 3_600_000;
  const event = (title: string, startsAt: number, extra: Partial<GamingEvent> = {}) =>
    ({ id: title, title, startsAt, durationMinutes: 60, ...extra }) as GamingEvent;

  it('splits the events into the ones to come, soonest first, the ones that are over, and archived', () => {
    const { upcoming, past, archived } = splitEvents(
      [
        event('Over', now - 48 * hour),
        event('Later', now + 300 * hour),
        event('On now', now - 0.5 * hour),
        event('Soon', now + 20 * hour),
        event('Archived', now + 10 * hour, { archived: true }),
        event('Archived past', now - 10 * hour, { archived: true }),
      ],
      now,
    );
    expect(upcoming.map((e) => e.title)).toEqual(['On now', 'Soon', 'Later']);
    expect(past.map((e) => e.title)).toEqual(['Over']);
    expect(archived.map((e) => e.title)).toEqual(['Archived', 'Archived past']);
  });
});

describe('browseOrder', () => {
  const g = (igdbId: number) => ({ igdbId }) as TrackedGame;
  it('is the games in the order shown, leaving out folded years', () => {
    const groups = [
      { key: '2026', title: '', games: [g(1), g(2)] },
      { key: '2025', title: '', games: [g(3)] },
      { key: '2024', title: '', games: [g(4), g(5)] },
    ];
    expect(browseOrder(groups, [], (key) => key === '2025')).toEqual([1, 2, 4, 5]);
    expect(browseOrder(null, [g(9), g(8)], () => true)).toEqual([9, 8]);
  });
});

describe('HowLongToBeat’s badge fits its cover', () => {
  const badge = (
    cells: string[],
    mine: string | null = null,
    platinum = false,
    mineColumn = 1,
    dlc = 0,
  ) => ({
    cells,
    mine,
    platinum,
    mineColumn,
    dlc,
  });
  // Each cover's width on phones 360, 375, 390 and 430 wide.
  const phones = [360, 375, 390, 430];

  it('knows a cover’s width at three and four a row, and the frame stops growing at 448', () => {
    expect(coverWidth(390, false)).toBeCloseTo(111.33, 1);
    expect(coverWidth(390, true)).toBeCloseTo(83.5, 1);
    expect(coverWidth(1920, true)).toBe(coverWidth(448, true));
  });

  it('is left alone when there’s room', () => {
    expect(hltbFit(badge(['8', '12', '20']), coverWidth(390, false), false)).toEqual({
      compact: false,
      size: 11,
      gap: 5,
    });
    // Compact, but with room left over: the gaps stay the usual ones.
    expect(
      hltbFit(badge(['60', '101', '134'], '142', true, 6), coverWidth(390, false), false),
    ).toEqual({ compact: true, size: 11, gap: 5 });
    expect(hltbFit(badge(['8', '12', '20']), coverWidth(430, true), true).compact).toBe(false);
  });

  it('makes room for the DLC your time includes', () => {
    const times = ['8', '12', '20'];
    const wide = coverWidth(430, true);
    expect(hltbFit(badge(times, '9', false, 4), wide, true).compact).toBe(false);
    expect(hltbFit(badge(times, '9', false, 4, 2), wide, true).compact).toBe(true);
    // Compact, the row over the times reaches past its column, so the figures stay as big.
    const width = coverWidth(390, true);
    const long = ['60', '101', '134'];
    expect(hltbFit(badge(long, '142', false, 2, 2), width, true)).toEqual(
      hltbFit(badge(long, null), width, true),
    );
  });

  it('tightens for three-digit times at four a row', () => {
    const fit = hltbFit(badge(['60', '101', '134'], '142', true, 6), coverWidth(390, true), true);
    expect(fit.compact).toBe(true);
    expect(fit.size).toBeGreaterThanOrEqual(8);
    expect(fit.size).toBeLessThanOrEqual(11);
  });

  it('allows for a trophy and your time being wider than the time under them', () => {
    const width = coverWidth(390, true);
    const cells = ['9', '9', '9'];
    expect(hltbFit(badge(cells), width, true).compact).toBe(false);
    expect(hltbFit(badge(cells, '142', true, 6), width, true).compact).toBe(true);
  });

  it('stays readable: never under 8px, on any phone, with every time in three digits', () => {
    for (const phone of phones) {
      for (const dense of [true, false]) {
        const fit = hltbFit(
          badge(['160', '201', '334'], '342', true, 6),
          coverWidth(phone, dense),
          dense,
        );
        expect(fit.size).toBeGreaterThanOrEqual(8);
      }
    }
  });
});

describe('cancelled Wishlist games', () => {
  const keysTitles = (groups: ReturnType<typeof groupByYear>) =>
    groups!.map((g) => [g.key, g.title, names(g.games)]);

  it('puts cancelled Wishlist games in a group at the bottom', () => {
    const sorted = [
      game('A', { releaseDate: '2026-12-01' }),
      game('Gone', { releaseDate: '2026-12-02', cancelled: true }),
      game('B', { releaseDate: '2027-03-01' }),
    ];
    expect(keysTitles(groupByYear('wishlist', 'release', sorted, today))).toEqual([
      ['2026', '1 in 2026', ['A']],
      ['2027', '1 in 2027', ['B']],
      ['cancelled', '1 cancelled', ['Gone']],
    ]);
  });

  it('groups cancelled games at the bottom in any Wishlist sort', () => {
    const sorted = [game('A', {}), game('Gone', { cancelled: true }), game('B', {})];
    expect(keysTitles(groupByYear('wishlist', 'name', sorted, today))).toEqual([
      ['all', '', ['A', 'B']],
      ['cancelled', '1 cancelled', ['Gone']],
    ]);
  });

  it('leaves out the empty group when every game is cancelled', () => {
    const sorted = [game('Gone', { cancelled: true }), game('Also gone', { cancelled: true })];
    expect(keysTitles(groupByYear('wishlist', 'name', sorted, today))).toEqual([
      ['cancelled', '2 cancelled', ['Gone', 'Also gone']],
    ]);
  });

  it('keeps other sorts ungrouped without cancelled games', () => {
    expect(groupByYear('wishlist', 'name', [game('A', {}), game('B', {})], today)).toBeNull();
  });
});

describe('hours in Completed’s year totals', () => {
  const psn = (hours: number) => ({
    hoursPlayed: hours,
    playstation: {
      playSeconds: hours * 3600,
      firstPlayedAt: null,
      lastPlayedAt: null,
      trophies: null,
      syncedAt: 0,
    },
  });
  const main = game('Doom', { igdbId: 1, status: 'completed', completedAt: 100, ...psn(100) });
  const dlc = (igdbId: number, completedAt: number, extra: Partial<TrackedGame> = psn(100)) =>
    game(`DLC ${igdbId}`, { igdbId, parentId: 1, status: 'completed', completedAt, ...extra });

  it('adds up main games only, as their covers show: a DLC never adds its hours', () => {
    const phantom = dlc(2, 200);
    expect(countedHours([main, phantom])).toBe(100);
    // Its main game not in the group, or not Completed: still none of its own.
    expect(countedHours([phantom])).toBe(0);
    // Hours typed in for a DLC don't show either.
    expect(countedHours([main, dlc(4, 400, { hoursPlayed: 5 })])).toBe(100);
  });
});

describe('sale and HowLongToBeat sorts', () => {
  it('offers HowLongToBeat’s sorts only with its times shown, the sale ones only with On sale', () => {
    expect(sortAvailable('hltb-main', { hltb: false, sale: false })).toBe(false);
    expect(sortAvailable('hltb-completionist', { hltb: true, sale: false })).toBe(true);
    expect(sortAvailable('discount', { hltb: true, sale: false })).toBe(false);
    expect(sortAvailable('price', { hltb: false, sale: true })).toBe(true);
    expect(sortAvailable('name', { hltb: false, sale: false })).toBe(true);
  });

  const a = game('A', { igdbId: 1 });
  const b = game('B', { igdbId: 2 });
  const c = game('C', { igdbId: 3 });
  const sales = { 1: { cents: 2000, percent: 50 }, 2: { cents: 1000, percent: 75 } };

  it('sorts by the biggest sale first, games without one last', () => {
    const sorted = [c, a, b].sort(compareBy('discount', 'wishlist', today, false, {}, sales));
    expect(names(sorted)).toEqual(['B', 'A', 'C']);
    const reversed = [c, a, b].sort(compareBy('discount', 'wishlist', today, true, {}, sales));
    expect(names(reversed)).toEqual(['A', 'B', 'C']);
  });

  it('sorts by the cheapest first', () => {
    expect(names([a, c, b].sort(compareBy('price', 'backlog', today, false, {}, sales)))).toEqual([
      'B',
      'A',
      'C',
    ]);
    expect(names([a, c, b].sort(compareBy('price', 'backlog', today, true, {}, sales)))).toEqual([
      'A',
      'B',
      'C',
    ]);
  });
});

describe('your time’s badge fits its cover', () => {
  const tight = (clock: string, phone: number, dense: boolean, platinum: boolean, dlc: number) =>
    clockTight(clock, { platinum, dlc, cover: coverWidth(phone, dense), dense });

  it('is drawn tighter only when a trophy and the DLC marker make it too wide', () => {
    // As on every cover before the marker.
    for (const phone of [360, 375, 390, 430]) {
      expect(tight('137h 51m', phone, false, true, 0)).toBe(false);
      expect(tight('138h', phone, true, true, 0)).toBe(false);
    }
    expect(tight('137h 51m', 360, false, true, 1)).toBe(false);
    expect(tight('137h 51m', 360, false, true, 2)).toBe(true);
    expect(tight('137h 51m', 390, false, true, 2)).toBe(false);
    expect(tight('138h', 360, true, true, 2)).toBe(true);
  });
});
