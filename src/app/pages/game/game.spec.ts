import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import {
  DEFAULT_SETTINGS,
  type PsPriceView,
  type TrackedGame,
} from '../../../../api/_lib/models.js';
import { IgdbService, type Edition, type EventSummary, type GameDetails } from '../../core/igdb';
import { OpenCriticService } from '../../core/opencritic';
import { PsPriceService } from '../../core/ps-price';
import type { OpenCriticScore } from '../../../../api/_lib/opencritic-match.js';
import { LibraryService } from '../../core/library.service';
import { PageTitle } from '../../core/page-title';
import { PushService } from '../../core/push.service';
import { ToastService } from '../../core/toast.service';
import { rememberedSettingsTab, rememberSettingsTab } from '../settings/settings-tabs';
import { PageAction } from '../../core/page-action';
import { ChoiceSheet } from '../../shared/choice-sheet';
import { DetailsSheet, parsePrice } from '../../shared/details-sheet';
import {
  formatPlaytime,
  formatPlaytimeClock,
  parsePlaytime,
  splitPlaytime,
} from '../../core/playtime';
import { GamePage } from './game';

const details: GameDetails = {
  id: 7,
  name: 'Test Game',
  platforms: [{ id: 167, name: 'PlayStation 5', abbreviation: 'PS5' }],
  release_dates: [{ platform: 167, date: Date.parse('2099-03-01') / 1000, date_format: 0 }],
  screenshots: [{ image_id: 'sc1' }],
};

function tracked(overrides: Partial<TrackedGame>): TrackedGame {
  return {
    igdbId: 7,
    name: 'Test Game',
    slug: null,
    coverId: null,
    genres: [],
    developer: null,
    platforms: [167],
    releaseDate: '2099-03-01',
    releasePrecision: 'day',
    releaseLabel: '1 Mar 2099',
    igdbSyncedAt: 0,
    status: 'wishlist',
    completion: null,
    myPlatform: 'ps5',
    hoursPlayed: null,
    rating: null,
    notes: '',
    notify: false,
    addedAt: 0,
    purchasedAt: null,
    startedAt: null,
    shelvedAt: null,
    completedAt: null,
    updatedAt: 0,
    ...overrides,
  };
}

const NO_OPENCRITIC: OpenCriticScore = { status: 'none' };

/** A DLC on IGDB: Test Game's (id 1), out already. */
const dlcDetails: GameDetails = {
  ...details,
  game_type: 1,
  parent_game: { id: 1, name: 'Test Game' },
  release_dates: [{ platform: 167, date: Date.parse('2020-03-01') / 1000, date_format: 0 }],
};
/** That DLC in your library, owned. */
const ownedDlc = (extra: Partial<TrackedGame>) =>
  tracked({
    status: 'backlog',
    releaseDate: '2020-03-01',
    parentId: 1,
    parentName: 'Test Game',
    ...extra,
  });
/** Its main game, with PlayStation's trophy groups. */
const mainGame = () =>
  tracked({
    igdbId: 1,
    status: 'completed',
    releaseDate: '2019-01-01',
    playstation: {
      playSeconds: 3600,
      firstPlayedAt: null,
      lastPlayedAt: null,
      trophies: {
        earned: { bronze: 33, silver: 0, gold: 0, platinum: 0 },
        defined: { bronze: 40, silver: 0, gold: 0, platinum: 0 },
        progress: 82,
        lastEarnedAt: 5,
        platform: 'PS5',
        listId: 'L1',
      },
      groups: [
        {
          id: 'default',
          name: 'Test Game',
          earned: zero,
          defined: zero,
          progress: 0,
          lastEarnedAt: null,
        },
        {
          id: '001',
          name: 'Test Game | Lazarus',
          earned: zero,
          defined: zero,
          progress: 0,
          lastEarnedAt: null,
        },
        {
          id: '002',
          name: 'New Game+',
          earned: zero,
          defined: zero,
          progress: 0,
          lastEarnedAt: null,
        },
      ],
      syncedAt: 0,
    },
  });
const zero = { bronze: 0, silver: 0, gold: 0, platinum: 0 };

async function render(
  game: TrackedGame | null,
  igdb: GameDetails = details,
  openCritic: OpenCriticScore = NO_OPENCRITIC,
  others: TrackedGame[] = [],
  shownAt: EventSummary[] = [],
  openCriticExtra: object = {},
  /** Its awards, asked for on their own (by default, any on `igdb`). */
  awards: () => Promise<Pick<GameDetails, 'award_entries'>> = async () => ({
    award_entries: igdb.award_entries,
  }),
  /** Shown beside another game's page while swiping to it. */
  preview = false,
  /** IGDB's details arrive when this settles (at once by default). */
  igdbLoaded: Promise<unknown> = Promise.resolve(),
  /** Its editions (none by default). */
  editions: Edition[] = [],
  /** Its PS Store price (none by default). */
  psPrice: PsPriceView | Promise<PsPriceView> = {
    conceptId: null,
    defaultProductId: null,
    editions: [],
    storeUrl: null,
  },
) {
  const games = signal(game ? [game, ...others] : others);
  const settings = signal(DEFAULT_SETTINGS);
  const edits: unknown[] = [];
  const refreshed: true[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideTanStackQuery(new QueryClient()),
      {
        provide: IgdbService,
        useValue: {
          game: async () => {
            await igdbLoaded;
            return { ...igdb, award_entries: undefined };
          },
          eventsOf: async () => shownAt,
          awardsOfGame: awards,
          editionsOf: async () => editions,
        },
      },
      { provide: PsPriceService, useValue: { price: async () => psPrice } },
      {
        provide: OpenCriticService,
        useValue: {
          score: async () => openCritic,
          cachedScore: () => undefined,
          ...openCriticExtra,
        },
      },
      { provide: PushService, useValue: { enabledHere: () => false } },
      {
        provide: LibraryService,
        useValue: {
          games,
          byId: computed(() => new Map(games().map((g) => [g.igdbId, g]))),
          stores: computed(() => ['PlayStation Store', 'Amazon']),
          settings,
          refresh: () => refreshed.push(true),
          edit: (t: TrackedGame, e: Partial<TrackedGame>) => {
            edits.push(e);
            games.update((all) => all.map((g) => (g.igdbId === t.igdbId ? { ...g, ...e } : g)));
          },
          setPreordered: (_: TrackedGame, preordered: boolean) => edits.push({ preordered }),
          add: (_: unknown, status: string, __: unknown, parent: unknown, extras?: unknown) =>
            edits.push({ add: status, parent, ...(extras ? { extras } : {}) }),
          remove: () => edits.push({ removed: true }),
          setPlaying: (g: TrackedGame, playing: boolean) => edits.push({ playing, game: g.igdbId }),
          setStatus: (_: TrackedGame, status: unknown, completion?: unknown) =>
            edits.push(completion ? { status, completion } : { status }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(GamePage);
  fixture.componentRef.setInput('id', '7');
  if (preview) fixture.componentRef.setInput('preview', true);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r, 20));
  await fixture.whenStable();
  return {
    el: fixture.nativeElement as HTMLElement,
    edits,
    refreshed,
    fixture,
    settings,
    sheet: TestBed.inject(ChoiceSheet),
    sheet2: TestBed.inject(DetailsSheet),
  };
}

/** A card's values with their captions: "Completed / 4 Mar 2026". */
const stats = (el: HTMLElement, card: string) =>
  [...el.querySelectorAll(`section[aria-label=${card}] .grid > div`)].map((d) =>
    [...d.querySelectorAll('p')].map((p) => p.textContent!.replace(/\s+/g, ' ').trim()).join(' / '),
  );

/** HowLongToBeat's times with their captions: "23h / Main story". */
const hltbTimes = (el: HTMLElement) =>
  [...el.querySelectorAll('section[aria-label=HowLongToBeat] .grid > div')].map((d) =>
    [...d.querySelectorAll('p')].map((p) => p.textContent!.replace(/\s+/g, ' ').trim()).join(' / '),
  );

/** What the three dots in the top bar do on this page: "Edit my data" (null: no dots). */
const dots = () => TestBed.inject(PageAction).action();

describe('GamePage', () => {
  it('gives the top bar its edit action, and takes it back when you leave', async () => {
    const { el, fixture, sheet2 } = await render(tracked({}));
    expect(dots()?.label).toBe('Edit my data');
    // No pencil on the page itself.
    expect(el.querySelector('button[aria-label="Edit my data"]')).toBeNull();
    dots()!.run();
    expect(sheet2.request()?.title).toBe('Your data for ');
    fixture.destroy();
    expect(dots()).toBeNull();
  });

  it('leaves the top bar’s action alone as a preview, coming and going', async () => {
    const { fixture } = await render(
      tracked({}),
      details,
      NO_OPENCRITIC,
      [],
      [],
      {},
      undefined,
      true,
    );
    expect(dots()).toBeNull();
    const mine = { label: 'Edit my data', run: () => undefined };
    TestBed.inject(PageAction).action.set(mine);
    fixture.destroy();
    expect(dots()).toBe(mine);
  });

  it('as a preview beside another game, shows the page without touching anything', async () => {
    let asked = 0;
    const score = async () => {
      asked++;
      return NO_OPENCRITIC;
    };
    const awards = async () => ({ award_entries: undefined });
    const { el, edits, refreshed } = await render(
      tracked({ igdbId: 7, name: 'Old name' }),
      details,
      NO_OPENCRITIC,
      [],
      [],
      { score },
      awards,
      true,
    );
    expect(el.querySelector('h1')!.textContent).toContain('Test Game');
    expect(TestBed.inject(PageTitle).override()).toBeNull();
    expect(edits).toEqual([]);
    expect(refreshed).toEqual([]);
    expect(asked).toBe(0);
  });

  it('names the top bar and keeps your copy current on its own page', async () => {
    const { refreshed } = await render(tracked({}));
    expect(TestBed.inject(PageTitle).override()).toBe('Test Game');
    expect(refreshed.length).toBeGreaterThan(0);
  });

  it('lists the awards it won first under IGDB data, each opening the show’s Awards tab', async () => {
    const { el } = await render(tracked({}), {
      ...details,
      award_entries: [
        {
          winner: true,
          award_category: {
            name: 'Game of the Year',
            award_ceremony: {
              award_series: { name: 'The Game Awards' },
              event: { id: 753, start_time: Date.UTC(2023, 11, 8) / 1000 },
            },
          },
        },
        {
          winner: true,
          award_category: { name: 'Best Art', award_ceremony: { award_series: { name: 'BAFTA' } } },
        },
        { winner: false, award_category: { name: 'Best Score' } },
      ],
    });
    const section = el.querySelector('section[aria-label="Awards"]')!;
    expect(section.textContent).toContain('Awards · 2 won · 1 nominated');
    const rows = [...section.querySelectorAll('.row')].map((r) =>
      [...r.querySelectorAll('p')].map((p) => p.textContent!.trim()).join(' '),
    );
    expect(rows).toEqual([
      'Game of the Year The Game Awards 2023 · Won',
      'Best Art BAFTA · Won',
      'Best Score Nominated',
    ]);
    const links = section.querySelectorAll('a');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('/event/igdb-753?tab=awards');
    // First under the title.
    const title = [...el.querySelectorAll('h2')].find(
      (h) => h.textContent!.trim() === 'IGDB data',
    )!;
    expect(title.nextElementSibling).toBe(section);
  });

  it('shows the rest of the page when its awards can’t be loaded', async () => {
    const { el } = await render(tracked({}), details, NO_OPENCRITIC, [], [], {}, async () => {
      throw new Error('IGDB: Invalid Field');
    });
    expect(el.querySelector('section[aria-label="Awards"]')).toBeNull();
    expect(el.querySelector('section[aria-label="Screenshots"]')).not.toBeNull();
  });

  it('lists nominations alone when it won nothing', async () => {
    const { el } = await render(tracked({}), {
      ...details,
      award_entries: [{ winner: false, award_category: { name: 'Best Score' } }],
    });
    const section = el.querySelector('section[aria-label="Awards"]')!;
    expect(section.textContent).toContain('Awards · 1 nominated');
    expect(section.textContent).not.toContain('won');
  });

  it('shows a category’s icon, else a trophy for a win and an award for a nomination', async () => {
    const { el } = await render(tracked({}), {
      ...details,
      award_entries: [
        { winner: true, award_category: { name: 'GOTY', award_category_icon: { image_id: 'c1' } } },
        { winner: true, award_category: { name: 'Best Art' } },
        { award_category: { name: 'Best Score' } },
      ],
    });
    const row = (name: string) =>
      [...el.querySelectorAll('section[aria-label="Awards"] .row')].find((r) =>
        r.textContent!.includes(name),
      )!;
    expect(row('GOTY').querySelector('img')!.getAttribute('src')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_logo_med/c1.png',
    );
    expect(row('GOTY').querySelector('svg[lucidetrophy]')).toBeNull();
    expect(row('Best Art').querySelector('img')).toBeNull();
    expect(row('Best Art').querySelector('svg[lucidetrophy]')).not.toBeNull();
    expect(row('Best Score').querySelector('svg[lucideaward]')).not.toBeNull();
  });

  it('marks a Backlog game as Playing, asking which to stop when 3 already are', async () => {
    const playing = [11, 12, 13].map((id) => ({
      ...tracked({ status: 'backlog', playing: true }),
      igdbId: id,
      name: `Game ${id}`,
    }));
    const { el, edits, sheet, fixture } = await render(
      tracked({ status: 'backlog', releaseDate: '2020-01-01' }),
      details,
      NO_OPENCRITIC,
      playing,
    );
    const toggle = el.querySelector('button[aria-labelledby=playing-label]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    toggle.click();
    await fixture.whenStable();
    expect(sheet.request()?.choices.map((c) => c.label)).toEqual(['Game 11', 'Game 12', 'Game 13']);
    sheet.finish('12');
    await new Promise((r) => setTimeout(r));
    expect(edits).toEqual([
      { playing: false, game: 12 },
      { playing: true, game: 7 },
    ]);
  });

  it('only offers Playing on Backlog games, and shows the status without buttons', async () => {
    const { el } = await render(tracked({ status: 'wishlist' }));
    expect(el.querySelector('button[aria-labelledby=playing-label]')).toBeNull();
    // The status is changed in Edit my data only.
    expect(el.querySelector('[aria-label=Status]')).toBeNull();
    expect(stats(el, 'Progress')).toEqual(['Wishlist / Status']);
  });
  it('shows the events the game was shown at as cards, each opening its page', async () => {
    const { el } = await render(
      tracked({}),
      details,
      NO_OPENCRITIC,
      [],
      [
        {
          id: 481,
          name: 'Xbox E3 2019 Briefing',
          logoId: 'el1',
          startsAt: Date.parse('2019-06-09T20:00:00Z'),
        },
        {
          id: 753,
          name: 'The Game Awards 2021',
          logoId: null,
          startsAt: Date.parse('2021-12-10T01:00:00Z'),
        },
      ],
    );
    // Cards, earliest first, with the month under each; filters by year and by company.
    const rows = [...el.querySelectorAll('[aria-label="Shown at"] li a')] as HTMLAnchorElement[];
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Xbox E3 2019 Briefing, Jun 2019',
      'The Game Awards 2021, Dec 2021',
    ]);
    const options = [...el.querySelectorAll('[aria-label="Shown at"] option')].map((o) =>
      o.textContent!.trim(),
    );
    expect(options).toEqual(['All · 2', '2021 · 1', '2019 · 1', 'Xbox Game Studios · 1']);
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['/event/igdb-481', '/event/igdb-753']);
    // Picking events by hand is gone.
    expect(el.textContent).not.toContain('First shown');
  });

  it('says when OpenCritic’s daily limit is reached for a game not looked up yet', async () => {
    const { el } = await render(tracked({}), details, {
      status: 'later',
      limit: true,
      retryAt: Date.now() + 4.5 * 3_600_000,
    });
    const text = el.querySelector('[aria-label=Scores]')?.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('OpenCritic in about 5 hours');
  });
  it('shows nothing for OpenCritic when it just could not be reached', async () => {
    const { el } = await render(tracked({}), details, {
      status: 'later',
      limit: false,
      retryAt: null,
    });
    expect(el.querySelector('[aria-label=OpenCritic]')).toBeNull();
  });

  it('hides Shown at when IGDB lists no events for the game', async () => {
    const { el } = await render(tracked({}));
    expect(el.querySelector('[aria-label="Shown at"]')).toBeNull();
  });

  it('lists the release dates the game had before, latest change first', async () => {
    const { el } = await render(
      tracked({
        releaseHistory: [
          {
            date: '2098-12-31',
            precision: 'year',
            label: '2098',
            changedAt: Date.parse('2026-03-02T10:00:00Z'),
          },
          {
            date: '2098-09-05',
            precision: 'day',
            label: '5 Sep 2098',
            changedAt: Date.parse('2026-06-10T10:00:00Z'),
          },
        ],
      }),
    );
    const rows = [...el.querySelectorAll('[aria-label="Earlier release dates"] li')].map((li) =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );
    // Two exact days say how far it moved; a vague date ("2098") just says what it was.
    expect(rows).toEqual([
      'Was 5 Sep 2098 · delayed 177 days · changed 10 Jun 2026',
      'Was 2098 · changed 2 Mar 2026',
    ]);
  });

  it('shows no earlier dates for a game whose date never moved', async () => {
    const { el } = await render(tracked({}));
    expect(el.querySelector('[aria-label="Earlier release dates"]')).toBeNull();
  });

  it('links a remake to the original', async () => {
    const { el } = await render(null, {
      ...details,
      game_type: 8,
      parent_game: {
        id: 481,
        name: 'Silent Hill 2',
        first_release_date: Date.parse('2001-09-24') / 1000,
      },
    });
    const remake = [...el.querySelectorAll('a')].find((a) => a.textContent!.includes('Remake of'));
    expect(remake?.textContent?.trim()).toBe('Remake of Silent Hill 2 (2001)');
    expect(remake?.getAttribute('href')).toBe('/game/481');
  });

  it('links to the PlayStation Store under the makers, when IGDB has the store page', async () => {
    const url = 'https://store.playstation.com/en-gb/concept/1';
    const { el } = await render(tracked({}), {
      ...details,
      websites: [{ url, type: { type: 'Playstation' } }],
    });
    const link = el.querySelector('header a[aria-label="PlayStation Store"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(url);
    expect(link.target).toBe('_blank');
  });

  it('shows the PlayStation Store logo from your library copy before IGDB loads', async () => {
    const url = 'https://store.playstation.com/en-gb/concept/1';
    const { el } = await render(
      tracked({ psStoreUrl: url }),
      details,
      NO_OPENCRITIC,
      [],
      [],
      {},
      undefined,
      false,
      new Promise(() => {}),
    );
    const link = el.querySelector('header a[aria-label="PlayStation Store"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(url);
  });

  it('keeps the logo’s room while IGDB loads, for a PlayStation game not copied yet', async () => {
    const pending = (game: TrackedGame) =>
      render(game, details, NO_OPENCRITIC, [], [], {}, undefined, false, new Promise(() => {}));
    const room = (el: HTMLElement) => el.querySelector('header div.size-9[aria-hidden="true"]');
    expect(room((await pending(tracked({}))).el)).not.toBeNull();
    TestBed.resetTestingModule();
    // Known to have no store page, or not on PlayStation: no room kept.
    expect(room((await pending(tracked({ psStoreUrl: null }))).el)).toBeNull();
    TestBed.resetTestingModule();
    expect(room((await pending(tracked({ platforms: [130] }))).el)).toBeNull();
  });

  it('keeps no room once IGDB says there’s no store page', async () => {
    const { el } = await render(tracked({}));
    expect(el.querySelector('header div.size-9[aria-hidden="true"]')).toBeNull();
  });

  it('shows no Editions section for a game without editions', async () => {
    const { el } = await render(tracked({}));
    expect(el.querySelector('section[aria-label="Editions"]')).toBeNull();
  });

  it('lists editions folded, and opens one to show what it includes', async () => {
    const editions: Edition[] = [
      { id: 1, name: 'Deluxe Edition', summary: 'Includes the base game\n• The expansion' },
      { id: 2, name: 'Launch Edition', summary: null },
    ];
    const { el, fixture } = await render(
      tracked({}),
      details,
      NO_OPENCRITIC,
      [],
      [],
      {},
      undefined,
      false,
      Promise.resolve(),
      editions,
    );
    const section = el.querySelector('section[aria-label="Editions"]')!;
    const heading = section.querySelector('h2 button') as HTMLButtonElement;
    expect(heading.textContent!.replace(/\s+/g, ' ').trim()).toBe('Editions · 2');
    expect(section.querySelectorAll('.row')).toHaveLength(0);

    heading.click();
    fixture.detectChanges();
    const rows = [...section.querySelectorAll('.grouped > .row')];
    expect(rows.map((r) => r.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'Deluxe Edition',
      'Launch Edition',
    ]);
    const open = rows[0] as HTMLButtonElement;
    expect(open.tagName).toBe('BUTTON');
    expect(open.getAttribute('aria-expanded')).toBe('false');
    expect(rows[1].tagName).not.toBe('BUTTON');

    open.click();
    fixture.detectChanges();
    expect(open.getAttribute('aria-expanded')).toBe('true');
    // Exactly the description: its line breaks are kept, so no stray ones around it.
    expect(section.querySelector('.grouped > p')!.textContent).toBe(
      'Includes the base game\n• The expansion',
    );
  });

  it('starts its editions closed again when the page comes back to the game', async () => {
    const editions: Edition[] = [
      { id: 1, name: 'Deluxe Edition', summary: 'Includes the base game' },
      { id: 2, name: 'Launch Edition', summary: null },
    ];
    const { el, fixture } = await render(
      tracked({}),
      details,
      NO_OPENCRITIC,
      [],
      [],
      {},
      undefined,
      false,
      Promise.resolve(),
      editions,
    );
    const unfold = () => {
      const heading = el.querySelector(
        'section[aria-label="Editions"] h2 button',
      ) as HTMLButtonElement;
      if (heading.getAttribute('aria-expanded') !== 'true') heading.click();
      fixture.detectChanges();
      return el.querySelector(
        'section[aria-label="Editions"] .grouped > .row',
      ) as HTMLButtonElement;
    };
    unfold().click();
    fixture.detectChanges();

    // Off to one of its DLC on the same screen, then back.
    for (const id of ['8', '7']) {
      fixture.componentRef.setInput('id', id);
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r, 20));
      await fixture.whenStable();
    }
    expect(unfold().getAttribute('aria-expanded')).toBe('false');
  });

  it('shows a lone edition already open, and still lets it close', async () => {
    const editions: Edition[] = [
      { id: 1, name: 'Deluxe Edition', summary: 'Includes the base game' },
    ];
    const { el, fixture } = await render(
      tracked({}),
      details,
      NO_OPENCRITIC,
      [],
      [],
      {},
      undefined,
      false,
      Promise.resolve(),
      editions,
    );
    const section = el.querySelector('section[aria-label="Editions"]')!;
    (section.querySelector('h2 button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const row = section.querySelector('.grouped > .row') as HTMLButtonElement;
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(section.querySelector('.grouped > p')!.textContent).toBe('Includes the base game');

    row.click();
    fixture.detectChanges();
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(section.querySelector('.grouped > p')).toBeNull();
  });

  it('shows no Editions section when IGDB cannot list them', async () => {
    TestBed.overrideProvider(IgdbService, {
      useValue: {
        game: async () => ({ ...details, award_entries: undefined }),
        eventsOf: async () => [],
        awardsOfGame: async () => ({}),
        editionsOf: async () => {
          throw new Error('IGDB is down');
        },
      },
    });
    const { el } = await render(tracked({}));
    expect(el.querySelector('section[aria-label="Editions"]')).toBeNull();
    expect(el.querySelector('h1')).not.toBeNull();
  });

  it('shows no PlayStation Store logo for a game without a store page', async () => {
    const { el } = await render(tracked({}));
    expect(el.querySelector('header a[aria-label="PlayStation Store"]')).toBeNull();
  });

  describe('PS Store price', () => {
    const offer = { base: 5999, final: 3899, discount: '-35%', endsAt: Date.UTC(2026, 11, 31, 12) };
    const priced = (
      over: Partial<NonNullable<PsPriceView['editions'][number]['current']>> = {},
    ): PsPriceView => ({
      conceptId: '10000333',
      storeUrl: 'https://store.playstation.com/en-gr/concept/10000333',
      defaultProductId: 'EP1',
      editions: [
        {
          productId: 'EP1',
          current: {
            conceptId: '10000333',
            productId: 'EP1',
            edition: 'ELDEN RING PS4 & PS5',
            free: false,
            price: { base: 5999, final: 5999, discount: null, endsAt: null },
            plusPrice: offer,
            launch: { price: 6999, at: Date.UTC(2022, 1, 25, 12) },
            lowest30: 5999,
            ...over,
          },
          history: [{ at: Date.UTC(2026, 11, 18, 12), final: 5999, plusFinal: 3899 }],
        },
      ],
    });
    const pill = (el: HTMLElement) =>
      el.querySelector('header button[aria-expanded]') as HTMLButtonElement | null;
    const withPrice = (psPrice: PsPriceView | Promise<PsPriceView>, game = tracked({})) =>
      render(game, details, NO_OPENCRITIC, [], [], {}, undefined, false, undefined, [], psPrice);

    it('shows the price beside the store button, which opens its history on a tap', async () => {
      const url = 'https://store.playstation.com/en-gb/concept/1';
      const { el, fixture } = await withPrice(priced(), tracked({ psStoreUrl: url }));
      const button = pill(el)!;
      expect(button.textContent).toContain('€38.99');
      expect(button.textContent).toContain('€59.99');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(el.querySelector('section[aria-label="PS Store price"]')).toBeNull();
      button.click();
      fixture.detectChanges();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      const panel = el.querySelector('section[aria-label="PS Store price"]')!;
      const text = panel.textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('ELDEN RING PS4 & PS5');
      expect(text).toContain('-35% with PS Plus');
      expect(text).toContain('ends 31 Dec');
      expect(text).toContain('Lowest in 30 days');
      expect(text).toContain('18 Dec 2026');
      expect(text).toContain('Launch · Feb 2022');
      button.click();
      fixture.detectChanges();
      expect(el.querySelector('section[aria-label="PS Store price"]')).toBeNull();
    });

    it('greys the Plus price for someone without PS Plus', async () => {
      const r = await withPrice(priced());
      r.settings.set({
        ...DEFAULT_SETTINGS,
        psn: { onlineId: 'T', accountId: '1', games: true, trophies: true, plus: false },
      } as typeof DEFAULT_SETTINGS);
      r.fixture.detectChanges();
      const button = pill(r.el)!;
      expect(button.textContent).toContain('€59.99');
      expect(button.textContent).toContain('PS Plus only');
      expect(button.querySelector('.text-faint')?.textContent).toContain('€38.99');
      const icon = button.querySelector('app-ps-plus-icon [data-part=face]');
      expect(icon?.getAttribute('fill')).toBe('currentColor');
    });

    it('switches the price history to a graph and remembers it', async () => {
      localStorage.removeItem('price-view');
      const { el, fixture } = await withPrice(priced());
      pill(el)!.click();
      fixture.detectChanges();
      const panel = () => el.querySelector('section[aria-label="PS Store price"]')!;
      const graphButton = [...panel().querySelectorAll('[role=tab]')].find(
        (b) => b.textContent!.trim() === 'Graph',
      ) as HTMLButtonElement;
      expect(graphButton.getAttribute('aria-selected')).toBe('false');
      expect(panel().querySelector('app-price-graph')).toBeNull();
      graphButton.click();
      fixture.detectChanges();
      expect(graphButton.getAttribute('aria-selected')).toBe('true');
      expect(panel().querySelector('app-price-graph svg')).not.toBeNull();
      expect(panel().textContent).not.toContain('18 Dec 2026');
      // Still there in both: the lowest price of the last 30 days, when on sale.
      expect(panel().textContent).toContain('Lowest in 30 days');
      expect(localStorage.getItem('price-view')).toBe('graph');
      localStorage.removeItem('price-view');
    });

    it("marks a member's Plus price with the gold PS Plus icon", async () => {
      const { el } = await withPrice(priced());
      const icon = pill(el)!.querySelector('app-ps-plus-icon [data-part=face]');
      expect(icon?.getAttribute('fill')).toBe('#fdb913');
      expect(pill(el)!.textContent).toContain('PS Plus price');
    });

    const plusLine = (r: Awaited<ReturnType<typeof withPrice>>) => {
      pill(r.el)!.click();
      r.fixture.detectChanges();
      const lines = [...r.el.querySelectorAll('section[aria-label="PS Store price"] p')];
      return lines.find((p) => p.textContent!.includes('with PS Plus'))!;
    };

    it('greys the Plus sale line in the panel for someone without PS Plus', async () => {
      const r = await withPrice(priced());
      r.settings.set({
        ...DEFAULT_SETTINGS,
        psn: { onlineId: 'T', accountId: '1', games: true, trophies: true, plus: false },
      } as typeof DEFAULT_SETTINGS);
      r.fixture.detectChanges();
      expect(plusLine(r).classList.contains('text-faint')).toBe(true);
    });

    it('leaves the Plus sale line as it is when membership is unknown', async () => {
      const r = await withPrice(priced());
      const line = plusLine(r);
      expect(line.classList.contains('text-faint')).toBe(false);
      expect(line.classList.contains('text-muted')).toBe(true);
    });

    describe('with Prices for owned games off', () => {
      const url = 'https://store.playstation.com/en-gr/concept/10000333';
      const turnOff = (r: Awaited<ReturnType<typeof withPrice>>) => {
        r.settings.set({ ...DEFAULT_SETTINGS, ownedPrices: false } as typeof DEFAULT_SETTINGS);
        r.fixture.detectChanges();
      };

      it('hides the price of a library game outside the Wishlist, keeping the store button', async () => {
        const r = await withPrice(priced(), tracked({ status: 'backlog', psStoreUrl: url }));
        expect(pill(r.el)).not.toBeNull();
        turnOff(r);
        expect(pill(r.el)).toBeNull();
        expect(r.el.querySelector('header a[aria-label="PlayStation Store"]')).not.toBeNull();
      });

      it('still shows the price of a Wishlist game', async () => {
        const r = await withPrice(priced(), tracked({ status: 'wishlist' }));
        turnOff(r);
        expect(pill(r.el)).not.toBeNull();
      });

      it('still shows the price of a game not in the library', async () => {
        const r = await render(
          null,
          details,
          NO_OPENCRITIC,
          [],
          [],
          {},
          undefined,
          false,
          undefined,
          [],
          priced(),
        );
        // Its details load first, then its price.
        await new Promise((res) => setTimeout(res, 20));
        await r.fixture.whenStable();
        r.fixture.detectChanges();
        turnOff(r);
        expect(pill(r.el)).not.toBeNull();
      });
    });

    it('leaves nothing beside the button when there is no price', async () => {
      const url = 'https://store.playstation.com/en-gb/concept/1';
      const { el } = await render(tracked({}), {
        ...details,
        websites: [{ url, type: { type: 'Playstation' } }],
      });
      expect(el.querySelector('header a[aria-label="PlayStation Store"]')).not.toBeNull();
      expect(pill(el)).toBeNull();
    });

    it('reserves the button row for a PS5 game while its price loads, so nothing moves', async () => {
      let arrive!: (v: PsPriceView) => void;
      const r = await withPrice(new Promise<PsPriceView>((res) => (arrive = res)));
      const row = r.el.querySelector('header div.min-h-9') as HTMLElement;
      expect(row).not.toBeNull();
      expect(row.querySelector('a')).toBeNull();
      arrive(priced());
      await new Promise((res) => setTimeout(res, 20));
      await r.fixture.whenStable();
      r.fixture.detectChanges();
      expect(r.el.querySelector('header div.min-h-9')).toBe(row);
      expect(row.querySelector('a[aria-label="PlayStation Store"]')).not.toBeNull();
      expect(row.querySelector('button[aria-expanded]')).not.toBeNull();
    });

    it('lets the price wrap inside its pill instead of overflowing', async () => {
      const { el } = await withPrice(priced());
      const classes = pill(el)!.classList;
      expect(classes.contains('flex-wrap')).toBe(true);
      expect(classes.contains('min-h-9')).toBe(true);
      expect(classes.contains('whitespace-nowrap')).toBe(false);
    });

    describe('editions', () => {
      const edition = (id: string, name: string, final: number | null, plusFinal?: number) => ({
        productId: id,
        current:
          final === null
            ? null
            : {
                conceptId: '10000333',
                productId: id,
                edition: name,
                free: false,
                price: { base: final, final, discount: null, endsAt: null },
                plusPrice: plusFinal
                  ? { base: final, final: plusFinal, discount: '-35%', endsAt: null }
                  : null,
                launch: null,
                lowest30: null,
              },
        history: [],
      });
      const many = (): PsPriceView => ({
        conceptId: '10000333',
        storeUrl: 'https://store.playstation.com/en-gr/concept/10000333',
        defaultProductId: 'A',
        editions: [
          edition('A', 'Test Game PS4 & PS5', 5999, 3899),
          edition('B', 'Test Game Shadow of the Erdtree Edition PS4 & PS5', 7999),
          edition('C', 'Test Game Deluxe', null),
        ],
      });
      /** Not in your library: the price waits for IGDB to say it's on PlayStation. */
      const outside = async () => {
        const r = await withPrice(many(), null as unknown as TrackedGame);
        await new Promise((res) => setTimeout(res, 20));
        await r.fixture.whenStable();
        r.fixture.detectChanges();
        return r;
      };
      const open = (r: Awaited<ReturnType<typeof withPrice>>) => {
        pill(r.el)!.click();
        r.fixture.detectChanges();
        return r.el.querySelector('section[aria-label="PS Store price"]')!;
      };
      const radios = (panel: Element) => [
        ...panel.querySelectorAll('[role="radiogroup"] [role="radio"]'),
      ];
      const tapB = (r: Awaited<ReturnType<typeof withPrice>>) => {
        (radios(open(r))[1] as HTMLButtonElement).click();
        r.fixture.detectChanges();
      };

      it('shows the editions in the price panel and marks yours', async () => {
        // No edition on sale: A without its PS Plus price.
        const view = many();
        view.editions[0] = edition('A', 'Test Game PS4 & PS5', 5999);
        const r = await withPrice(view, tracked({ psEdition: 'B' }));
        const panel = open(r);
        const rows = radios(panel);
        expect(rows.length).toBe(2);
        expect(rows.map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true']);
        expect(rows[1].textContent).toContain('Shadow of the Erdtree Edition');
        expect(rows[1].textContent).toContain('€79.99');
        expect(panel.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(
          'Edition',
        );
      });

      it('makes each edition row at least 44px tall and divides the list from what follows', async () => {
        const r = await withPrice(many(), tracked({}));
        const panel = open(r);
        for (const row of radios(panel)) expect(row.classList).toContain('min-h-11');
        const group = panel.querySelector('[role="radiogroup"]');
        expect(group?.classList).toContain('border-b');
        expect(group?.classList).toContain('border-sep');
      });

      it('shows the edition on sale while yours isn’t, without changing your pick', async () => {
        // A is -35% with PS Plus; your pick, B, is at full price.
        const r = await withPrice(many(), tracked({ psEdition: 'B' }));
        expect(pill(r.el)!.textContent).toContain('€38.99');
        const rows = radios(open(r));
        expect(rows.map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
        expect(r.edits).toEqual([]);
      });

      it('keeps your pick for someone without PS Plus when the sale is PS Plus only', async () => {
        const r = await withPrice(many(), tracked({ psEdition: 'B' }));
        r.settings.set({
          ...DEFAULT_SETTINGS,
          psn: { onlineId: 'T', accountId: '1', games: true, trophies: true, plus: false },
        } as typeof DEFAULT_SETTINGS);
        r.fixture.detectChanges();
        expect(pill(r.el)!.textContent).toContain('€79.99');
      });

      it('an edition you tap still wins over the one on sale', async () => {
        const r = await withPrice(many(), tracked({ psEdition: 'B' }));
        tapB(r);
        expect(pill(r.el)!.textContent).toContain('€79.99');
        expect(r.edits).toContainEqual({ psEdition: 'B' });
      });

      it('tapping an edition on a library game saves it and switches the header price', async () => {
        const r = await withPrice(many(), tracked({}));
        tapB(r);
        expect(r.edits).toContainEqual({ psEdition: 'B' });
        expect(pill(r.el)!.textContent).toContain('€79.99');
      });

      it('tapping an edition on a game outside the library switches the price without saving', async () => {
        const r = await outside();
        tapB(r);
        expect(r.edits).toEqual([]);
        expect(pill(r.el)!.textContent).toContain('€79.99');
      });

      it("saves the page's pick when the game is added on that visit", async () => {
        const r = await outside();
        tapB(r);
        [...r.el.querySelectorAll('button')]
          .find((b) => b.textContent!.includes('Add to Library'))!
          .click();
        r.sheet.finish('backlog');
        await new Promise((res) => setTimeout(res));
        expect(r.edits).toContainEqual(
          expect.objectContaining({ add: 'backlog', extras: { psEdition: 'B' } }),
        );
      });

      it('shows the default for a saved pick that has no price now', async () => {
        const r = await withPrice(many(), tracked({ psEdition: 'C' }));
        expect(pill(r.el)!.textContent).toContain('€38.99');
        const rows = radios(open(r));
        expect(rows.map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
      });

      it('shows no edition list with one edition, and keeps the edition name line', async () => {
        const r = await withPrice(priced());
        const panel = open(r);
        expect(panel.querySelector('[role="radiogroup"]')).toBeNull();
        expect(panel.textContent).toContain('ELDEN RING PS4 & PS5');
      });

      it("greys a non-member's Plus price in the edition rows", async () => {
        const r = await withPrice(many(), tracked({}));
        r.settings.set({
          ...DEFAULT_SETTINGS,
          psn: { onlineId: 'T', accountId: '1', games: true, trophies: true, plus: false },
        } as typeof DEFAULT_SETTINGS);
        r.fixture.detectChanges();
        const first = radios(open(r))[0];
        expect(first.querySelector('.text-faint')?.textContent).toContain('€38.99');
      });

      it('lets a long edition row wrap', async () => {
        const r = await withPrice(many(), tracked({}));
        const row = radios(open(r))[1];
        expect(row.classList.contains('flex-wrap')).toBe(true);
        expect(row.classList.contains('min-w-0') || !!row.querySelector('.min-w-0')).toBe(true);
        expect(row.classList.contains('whitespace-nowrap')).toBe(false);
        expect(row.querySelector('.truncate, .whitespace-nowrap')).toBeNull();
      });
    });

    const storeLink = (el: HTMLElement) =>
      el.querySelector('header a[aria-label="PlayStation Store"]') as HTMLAnchorElement | null;
    const withDlcPrice = (
      psPrice: PsPriceView | Promise<PsPriceView>,
      main: TrackedGame = mainGame(),
    ) =>
      render(
        ownedDlc({}),
        dlcDetails,
        NO_OPENCRITIC,
        [main],
        [],
        {},
        undefined,
        false,
        undefined,
        [],
        psPrice,
      );

    it("a game's button prefers the price's storeUrl over IGDB's link", async () => {
      const igdb = 'https://store.playstation.com/en-gb/concept/1';
      const { el } = await render(
        tracked({ psStoreUrl: igdb }),
        { ...details, websites: [{ url: igdb, type: { type: 'Playstation' } }] },
        NO_OPENCRITIC,
        [],
        [],
        {},
        undefined,
        false,
        undefined,
        [],
        priced(),
      );
      expect(storeLink(el)!.getAttribute('href')).toBe(
        'https://store.playstation.com/en-gr/concept/10000333',
      );
    });

    it('a DLC page links its store button to the add-on page from the price', async () => {
      const { el } = await withDlcPrice({
        ...priced(),
        storeUrl: 'https://store.playstation.com/en-gr/product/EP9000-PPSA1_00-ADDON',
      });
      expect(storeLink(el)!.getAttribute('href')).toBe(
        'https://store.playstation.com/en-gr/product/EP9000-PPSA1_00-ADDON',
      );
      expect(pill(el)!.textContent).toContain('€38.99');
    });

    it("a DLC whose add-on wasn't found links to the main game's Greek page", async () => {
      const { el } = await withDlcPrice({
        conceptId: '10000333',
        storeUrl: 'https://store.playstation.com/en-gr/concept/10000333',
        defaultProductId: null,
        editions: [],
      });
      expect(storeLink(el)!.getAttribute('href')).toBe(
        'https://store.playstation.com/en-gr/concept/10000333',
      );
      expect(pill(el)).toBeNull();
    });

    it("while the price loads, a DLC page links to its main game's store page from the library", async () => {
      const main = {
        ...mainGame(),
        psStoreUrl: 'https://store.playstation.com/en-gb/concept/777',
      };
      const { el } = await withDlcPrice(new Promise<PsPriceView>(() => {}), main);
      expect(storeLink(el)!.getAttribute('href')).toBe(
        'https://store.playstation.com/en-gb/concept/777',
      );
    });
  });

  it('shows no remake link on an ordinary game', async () => {
    const { el } = await render(null);
    expect([...el.querySelectorAll('a')].some((a) => a.textContent!.includes('Remake of'))).toBe(
      false,
    );
  });

  it('offers to add a game that is not in the library', async () => {
    const { el } = await render(null);
    expect(el.textContent).toContain('Add to Library');
    expect(el.textContent).toContain('1 Mar 2099');
    // Unreleased, no scores yet: no scores card, no HowLongToBeat.
    expect(el.textContent).not.toContain('HowLongToBeat');
    // Nothing to edit: the game isn't yours.
    expect(dots()).toBeNull();
  });

  it('shows the release alert for an upcoming wishlist game', async () => {
    const { el, edits } = await render(tracked({}));
    expect(el.textContent).toContain('Release alert');
    expect(el.textContent).toContain('1 day before');
    expect(el.querySelector('[aria-label=Completion]')).toBeNull();
    (el.querySelector('button[aria-labelledby=alert-label]') as HTMLButtonElement).click();
    expect(edits).toEqual([{ notify: true }]);
  });

  describe('turning a bell on', () => {
    const bell = (el: HTMLElement) =>
      el.querySelector('button[aria-labelledby=alert-label]') as HTMLButtonElement;

    it('points to Settings when push is off on this phone, and opens it on Alerts', async () => {
      rememberSettingsTab('sync');
      const { el } = await render(tracked({}));
      bell(el).click();
      expect(TestBed.inject(ToastService).current()?.message).toBe(
        'Alert saved. Turn on notifications in Settings to get it on this phone.',
      );
      expect(rememberedSettingsTab()).toBe('alerts');
    });

    it('says so when Games with alerts is off in Settings', async () => {
      rememberSettingsTab('sync');
      const r = await render(tracked({}));
      (TestBed.inject(PushService) as unknown as { enabledHere: () => boolean }).enabledHere = () =>
        true;
      r.settings.set({ ...DEFAULT_SETTINGS, releaseAlerts: false } as typeof DEFAULT_SETTINGS);
      bell(r.el).click();
      expect(TestBed.inject(ToastService).current()?.message).toBe(
        'Alert saved. Turn on Games with alerts in Settings to get it.',
      );
      expect(rememberedSettingsTab()).toBe('alerts');
    });

    it('stays quiet when push and Games with alerts are both on', async () => {
      rememberSettingsTab('sync');
      const r = await render(tracked({}));
      (TestBed.inject(PushService) as unknown as { enabledHere: () => boolean }).enabledHere = () =>
        true;
      bell(r.el).click();
      expect(TestBed.inject(ToastService).current()).toBeNull();
      expect(rememberedSettingsTab()).toBe('sync');
    });

    it('stays quiet when turning a bell off', async () => {
      const r = await render(tracked({ notify: true }));
      r.settings.set({ ...DEFAULT_SETTINGS, releaseAlerts: false } as typeof DEFAULT_SETTINGS);
      bell(r.el).click();
      expect(TestBed.inject(ToastService).current()).toBeNull();
    });
  });

  it('shows how far you got in your data, and a trophy by the name for Platinum', async () => {
    const main = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', completion: 'main', rating: 8 }),
    );
    expect(main.el.textContent).toContain('Main story');
    expect(main.el.textContent).toContain('8/10');
    expect(main.el.textContent).not.toContain('Release alert');
    // No Completion buttons on the page: it's changed in Edit my data.
    expect(main.el.querySelector('[aria-label=Completion]')).toBeNull();
    expect(main.el.querySelector('h1 [aria-label=Platinum]')).toBeNull();
    TestBed.resetTestingModule();

    const platinum = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', completion: 'platinum' }),
    );
    expect(platinum.el.querySelector('h1 [aria-label=Platinum]')).not.toBeNull();
    expect(platinum.el.textContent).not.toContain('Platinum ');
  });

  describe('the page background', () => {
    const shots = { ...details, screenshots: [{ image_id: 'sc1' }, { image_id: 'sc2' }] };
    const hero = (el: HTMLElement) => el.querySelector('.hero-art img')?.getAttribute('src');

    it('is the first screenshot until you pick one', async () => {
      const { el } = await render(tracked({}), shots);
      expect(hero(el)).toContain('/sc1.jpg');
    });

    it('is the screenshot you picked', async () => {
      const { el } = await render(tracked({ backgroundId: 'sc2' }), shots);
      expect(hero(el)).toContain('/sc2.jpg');
    });

    it('frames the background with your framing, sharper when zoomed', async () => {
      const { el } = await render(
        tracked({ backgroundFrame: { id: 'sc1', x: 0.25, y: 0.5, zoom: 2 } }),
        shots,
      );
      expect(hero(el)).toContain('t_screenshot_huge/sc1.jpg');
      const img = el.querySelector<HTMLImageElement>('.hero-art img')!;
      expect(img.style.transform).toBe('scale(2)');
    });

    it('drops a framing for another screenshot', async () => {
      const { el } = await render(
        tracked({ backgroundId: 'sc2', backgroundFrame: { id: 'sc1', x: 0.25, y: 0.5, zoom: 2 } }),
        shots,
      );
      expect(hero(el)).toContain('t_screenshot_big/sc2.jpg');
      expect(el.querySelector<HTMLImageElement>('.hero-art img')!.style.transform).toBe('');
    });

    it('frames the header cover with your artwork framing', async () => {
      const { el } = await render(
        tracked({ artworkId: 'a1', artworkFrame: { id: 'a1', x: 0.5, y: 0.5, zoom: 1.5 } }),
        shots,
      );
      expect(el.querySelector<HTMLImageElement>('header app-cover img')!.style.transform).toBe(
        'scale(1.5)',
      );
    });

    it('offers the screenshots in Edit my data and saves your pick', async () => {
      const { el, edits, sheet2 } = await render(tracked({ backgroundId: 'sc2' }), shots);
      dots()!.run();
      expect(sheet2.request()?.extras?.backgrounds).toEqual({
        choices: ['sc1', 'sc2'],
        current: 'sc2',
        frame: null,
      });
      sheet2.finish({ backgroundId: 'sc1' });
      await Promise.resolve();
      expect(edits).toEqual([{ backgroundId: 'sc1' }]);
    });

    it('offers your framings in Edit my data', async () => {
      const F1 = { id: 'a1', x: 0.3, y: 0.5, zoom: 1.5 };
      const F2 = { id: 'sc2', x: 0.5, y: 0.25, zoom: 2 };
      const { el, sheet2 } = await render(
        tracked({ backgroundId: 'sc2', backgroundFrame: F2, artworkFrame: F1 }),
        shots,
      );
      dots()!.run();
      expect(sheet2.request()?.extras?.backgrounds?.frame).toEqual(F2);
      expect(sheet2.request()?.extras?.artworks?.frame).toEqual(F1);
    });
  });

  it('changes how far you got in Edit my data', async () => {
    const { el, edits, sheet2 } = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', completion: 'main' }),
    );
    dots()!.run();
    expect(sheet2.request()?.initial.completion).toBe('main');
    expect(sheet2.request()?.statusEdit?.status).toBe('completed');
    sheet2.finish({ status: 'completed', completion: 'platinum' });
    await Promise.resolve();
    // Same status: only the edit.
    expect(edits).toEqual([{ completion: 'platinum' }]);
  });
  it('completes a game in Edit my data, with how far you got and a rating', async () => {
    const { el, edits, sheet2 } = await render(
      tracked({ status: 'backlog', playing: true, releaseDate: '2020-01-01' }),
    );
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toEqual({
      status: 'backlog',
      rating: null,
      released: true,
      hoursFromPsn: false,
      preordered: false,
      dlc: false,
      completedAtManual: false,
      trophyDated: false,
    });
    sheet2.finish({ status: 'completed', completion: 'main_sides', rating: 8 });
    await Promise.resolve();
    expect(edits).toEqual([
      { status: 'completed', completion: 'main_sides' },
      { completion: 'main_sides', rating: 8 },
    ]);
  });
  it('marks an upcoming game as pre-ordered and asks for the details', async () => {
    const { el, edits, sheet2 } = await render(tracked({}));
    expect(el.textContent).toContain('Pre-ordered');
    expect(el.textContent).not.toContain('playtime');
    const toggle = el.querySelector('button[aria-labelledby=preorder-label]') as HTMLButtonElement;

    toggle.click();
    expect(edits).toEqual([{ preordered: true }]);
    expect(sheet2.request()?.name).toBe('Test Game');
    expect(sheet2.request()?.dateLabel).toBe('Preordered on');
    expect(sheet2.request()?.fields).toEqual({ purchase: true, hours: false, completed: false });
    expect(sheet2.request()?.stores).toContain('PlayStation Store');
    const data = {
      pricePaid: 79.99,
      boughtFrom: 'Amazon',
      orderedOn: '2026-11-07',
      physical: true,
    };
    sheet2.finish(data);
    await Promise.resolve();
    expect(edits[1]).toEqual(data);
  });

  it('shows your data in cards at the top, skipping what is empty', async () => {
    const { el } = await render(
      tracked({
        status: 'completed',
        releaseDate: '2020-01-01',
        completion: 'main_sides',
        hoursPlayed: 34.35,
        completedAt: new Date(2026, 2, 4, 12).getTime(),
        pricePaid: 69.9,
        boughtFrom: 'Germanos',
        orderedOn: '2026-01-10',
        physical: true,
      }),
    );
    expect(stats(el, 'Progress')).toEqual([
      '4 Mar 2026 / Completed',
      'Main + sides / Completion',
      '34h 21m / Playtime',
    ]);
    expect(stats(el, 'Purchase')).toEqual([
      '€69.90 / Paid',
      'Germanos / Store',
      '10 Jan 2026 / Bought',
      'Physical / Copy',
    ]);
    // The other platforms line is gone, and so is last played.
    expect(el.textContent).not.toContain('On PS5');
    expect(el.textContent).not.toContain('Last played');
  });
  const sold = (soldFor: number | null) =>
    tracked({
      status: 'completed',
      releaseDate: '2020-01-01',
      completion: 'main',
      sold: true,
      soldFor,
    });
  it('shows a sold game and what it went for', async () => {
    const { el } = await render(sold(25));
    expect(stats(el, 'Purchase')).toEqual(['Digital / Copy', '€25.00 / Sold for']);
  });
  it('shows a sold game without an amount as a dash', async () => {
    const { el } = await render(sold(null));
    expect(stats(el, 'Purchase')).toEqual(['Digital / Copy', '– / Sold for']);
  });
  it('shows PlayStation’s playtime and trophies, and keeps the hours out of the sheet', async () => {
    const { el, sheet2 } = await render(
      tracked({
        status: 'completed',
        releaseDate: '2020-01-01',
        completion: 'main',
        hoursPlayed: 45.5,
        playstation: {
          playSeconds: 45.5 * 3600,
          firstPlayedAt: Date.UTC(2026, 9, 1),
          lastPlayedAt: Date.UTC(2026, 10, 3, 12),
          trophies: {
            earned: { bronze: 30, silver: 6, gold: 1, platinum: 0 },
            defined: { bronze: 40, silver: 10, gold: 3, platinum: 1 },
            progress: 72,
            lastEarnedAt: Date.UTC(2026, 10, 3, 13),
            platform: 'PS5',
          },
          syncedAt: 0,
        },
      }),
    );
    expect(stats(el, 'Progress')).toContain('45h 30m / Playtime');
    expect(
      el.querySelector('[aria-label=Progress] [aria-label="From PlayStation"]'),
    ).not.toBeNull();
    const trophies = el.querySelector('[aria-label=Trophies]')!;
    const text = trophies.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('37/54');
    expect(text).toContain('72%');
    // The bar is as full as the progress.
    expect((trophies.querySelector('[style]') as HTMLElement).style.width).toBe('72%');
    // Grades as icons with counts, Platinum first.
    expect(
      [...trophies.querySelectorAll('[aria-label]')].map((s) => s.getAttribute('aria-label')),
    ).toEqual(['0 platinum', '1 gold', '6 silver', '30 bronze']);
    dots()!.run();
    expect(sheet2.request()?.fields).toEqual({ purchase: true, hours: false, completed: true });
    expect(sheet2.request()?.statusEdit?.hoursFromPsn).toBe(true);
  });
  it('says a playtime includes the DLC you played, and shows none on the DLC', async () => {
    const hours = {
      hoursPlayed: 137.85,
      playstation: {
        playSeconds: 137.85 * 3600,
        firstPlayedAt: null,
        lastPlayedAt: null,
        trophies: null,
        syncedAt: 0,
      },
    };
    const main = tracked({ status: 'completed', releaseDate: '2020-01-01', ...hours });
    const dlc = (extra: Partial<TrackedGame>) =>
      ownedDlc({ igdbId: 900, parentId: main.igdbId, ...hours, ...extra });
    const progress = async (game: TrackedGame, others: TrackedGame[]) => {
      TestBed.resetTestingModule();
      return stats((await render(game, details, NO_OPENCRITIC, others)).el, 'Progress');
    };
    const time = '137h 51m / Playtime';
    expect(await progress(main, [dlc({ status: 'completed' })])).toContain(`${time}, incl. DLC`);
    // Not started: the time can't include it.
    expect(await progress(main, [dlc({ status: 'backlog' })])).toContain(time);
    expect((await progress(dlc({ igdbId: main.igdbId, parentId: 1 }), [])).join()).not.toContain(
      'Playtime',
    );
  });

  it('keeps your own hours when PlayStation has no playtime for the game', async () => {
    const { el } = await render(
      tracked({
        status: 'completed',
        releaseDate: '2020-01-01',
        hoursPlayed: 12,
        playstation: {
          playSeconds: 0,
          firstPlayedAt: null,
          lastPlayedAt: null,
          trophies: {
            earned: { bronze: 10, silver: 1, gold: 0, platinum: 0 },
            defined: { bronze: 30, silver: 5, gold: 2, platinum: 0 },
            progress: 25,
            lastEarnedAt: Date.UTC(2019, 4, 2, 12),
            platform: 'PS4',
          },
          syncedAt: 0,
        },
      }),
    );
    // No Platinum in the game: no Platinum icon.
    expect(el.querySelector('[aria-label="0 platinum"]')).toBeNull();
    // Hours still yours to edit: PlayStation has none.
    expect(stats(el, 'Progress')).toContain('12h / Playtime');
    expect(el.querySelector('[aria-label="From PlayStation"]')).toBeNull();
  });
  it('edits hours, completed date and purchase details in a sheet', async () => {
    const { el, edits, sheet2 } = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', hoursPlayed: 10 }),
    );
    dots()!.run();
    expect(sheet2.request()?.fields).toEqual({ purchase: true, hours: true, completed: true });
    expect(sheet2.request()?.initial.hoursPlayed).toBe(10);
    sheet2.finish({ hoursPlayed: 12.5 });
    await Promise.resolve();
    expect(edits).toEqual([{ hoursPlayed: 12.5 }]);
  });
  it('offers only purchase details for an upcoming pre-order', async () => {
    const { el, sheet2 } = await render(tracked({ preordered: true, pricePaid: 80 }));
    expect(el.textContent).toContain('80.00');
    dots()!.run();
    expect(sheet2.request()?.fields).toEqual({ purchase: true, hours: false, completed: false });
    sheet2.finish(null);
  });
  it('moves a released wishlist game to Backlog in Edit my data, with what you paid', async () => {
    const { el, edits, sheet2 } = await render(
      tracked({ releaseDate: '2020-01-01', releaseLabel: '1 Jan 2020' }),
    );
    // A wishlist game with nothing filled in still has the pencil: the status is edited there.
    dots()!.run();
    expect(sheet2.request()?.statusEdit?.status).toBe('wishlist');
    sheet2.finish({ status: 'backlog', pricePaid: 59.99 });
    await Promise.resolve();
    expect(edits).toEqual([{ status: 'backlog' }, { pricePaid: 59.99 }]);
  });
  it('says Cancelled instead of the date for a cancelled game', async () => {
    const { el } = await render(tracked({ cancelled: true }));
    const header = el.querySelector('header')!.textContent!;
    expect(header).toContain('Cancelled');
    expect(header).not.toContain('1 Mar 2099');
    expect(header).not.toMatch(/in \d+ days/);
  });
  it('offers no pre-order or release alert for a cancelled game', async () => {
    const { el } = await render(tracked({ cancelled: true, notify: true }));
    expect(el.textContent).not.toContain('Pre-ordered');
    expect(el.textContent).not.toContain('Release alert');
  });
  it('keeps a game cancelled after it came out (early access) released, with its hours', async () => {
    const { el, sheet2 } = await render(
      tracked({ status: 'backlog', releaseDate: '2020-01-01', cancelled: true }),
    );
    expect(el.querySelector('header')!.textContent).toContain('Cancelled');
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toMatchObject({ released: true });
  });
  it('keeps a pre-ordered game on the wishlist', async () => {
    const { el } = await render(tracked({ status: 'wishlist', preordered: true, pricePaid: 80 }));
    expect(stats(el, 'Progress')).toEqual(['Wishlist / Status']);
    expect(stats(el, 'Purchase')).toEqual(['€80.00 / Paid', 'Digital / Copy']);
  });
  it('lists DLC on the main game, and adds a DLC like a game, with its main game', async () => {
    const main = await render(null, {
      ...details,
      dlcs: [{ id: 99, name: 'Test Game: Lazarus', first_release_date: 4_000_000_000 }],
    });
    expect(main.el.textContent).toContain('DLC and expansions');
    expect(main.el.textContent).toContain('Test Game: Lazarus');
    TestBed.resetTestingModule();

    const dlc = await render(null, { ...dlcDetails, release_dates: [] });
    expect(dlc.el.textContent).toContain('DLC for Test Game');
    expect(dlc.el.querySelector('button[aria-labelledby=dlc-owned-label]')).toBeNull();
    const add = [...dlc.el.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Add to Library'),
    )!;
    add.click();
    dlc.sheet.finish('completed');
    await Promise.resolve();
    // How far you got in a DLC: no Platinum.
    expect(dlc.sheet.request()!.choices.map((c) => c.key)).toEqual(['main', 'main_sides']);
    dlc.sheet.finish('main');
    await new Promise((r) => setTimeout(r));
    expect(dlc.edits).toEqual([{ add: 'completed', parent: { id: 1, name: 'Test Game' } }]);
  });

  it('gives a DLC you own the game’s controls: your data, Playing, Edit my data', async () => {
    const { el, sheet2 } = await render(ownedDlc({}), dlcDetails, NO_OPENCRITIC, [mainGame()]);
    expect(el.querySelector('button[aria-labelledby=playing-label]')).not.toBeNull();
    expect(el.querySelector('button[aria-labelledby=dlc-owned-label]')).toBeNull();
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toMatchObject({ dlc: true });
  });

  it('shows a DLC the full trophies of its main game, its own group in the row', async () => {
    const { el, edits, sheet } = await render(
      ownedDlc({
        playstation: {
          playSeconds: 3600,
          firstPlayedAt: null,
          lastPlayedAt: null,
          trophies: {
            earned: { bronze: 3, silver: 0, gold: 0, platinum: 0 },
            defined: { bronze: 10, silver: 0, gold: 0, platinum: 0 },
            progress: 30,
            lastEarnedAt: 5,
            platform: 'PS5',
            listId: 'L1',
            groupId: '001',
          },
          syncedAt: 0,
        },
      }),
      dlcDetails,
      NO_OPENCRITIC,
      [mainGame()],
    );
    const card = el.querySelector('a[aria-label=Trophies]')!;
    expect(card.textContent!.replace(/\s+/g, '')).toContain('33/40');
    // Its own Trophies page: its main game's lists, its group first.
    expect(card.getAttribute('href')).toBe('/game/7/trophies');

    const row = el.querySelector('button[aria-label="Trophy group"]') as HTMLButtonElement;
    expect(row.textContent!.replace(/\s+/g, ' ')).toContain('Test Game | Lazarus · 3/10');
    row.click();
    expect(sheet.request()!.choices.map((c) => [c.key, c.label, c.group])).toEqual([
      ['L1/001', 'Test Game | Lazarus', undefined],
      ['L1/002', 'New Game+', undefined],
      ['none', 'None', undefined],
    ]);
    expect(sheet.request()!.current).toBe('L1/001');
    sheet.finish('L1/002');
    await Promise.resolve();
    expect(edits).toEqual([
      { trophyGroupId: '002', trophyGroupList: 'L1', trophyGroupBy: 'manual' },
    ]);
  });

  it('says release dates and trophies follow My platform', async () => {
    const { el } = await render(tracked({}));
    expect(el.textContent).toContain('Release dates and trophies follow this platform.');
  });

  it('offers a DLC the groups of every list, under their platforms', async () => {
    const main = mainGame();
    const ps4Groups = main.playstation!.groups!.map((g) =>
      g.id === '001' ? { ...g, name: 'Shadows of Rose' } : g,
    );
    const withPs4 = {
      ...main,
      playstation: {
        ...main.playstation!,
        otherLists: [
          {
            trophies: { ...main.playstation!.trophies!, listId: 'P4', platform: 'PS4' },
            groups: ps4Groups,
          },
          // A list whose groups weren't read: nothing to pick from it.
          { trophies: { ...main.playstation!.trophies!, listId: 'X', platform: 'PS3' } },
        ],
      },
    };
    const { el, edits, sheet } = await render(
      ownedDlc({ trophyGroupId: '001', trophyGroupList: 'P4', trophyGroupBy: 'manual' }),
      dlcDetails,
      NO_OPENCRITIC,
      [withPs4],
    );
    const row = el.querySelector('button[aria-label="Trophy group"]') as HTMLButtonElement;
    expect(row.textContent!.replace(/\s+/g, ' ')).toContain('Shadows of Rose');
    row.click();
    expect(sheet.request()!.choices.map((c) => [c.key, c.label, c.group])).toEqual([
      ['L1/001', 'Test Game | Lazarus', 'PS5'],
      ['L1/002', 'New Game+', 'PS5'],
      ['P4/001', 'Shadows of Rose', 'PS4'],
      ['P4/002', 'New Game+', 'PS4'],
      ['none', 'None', undefined],
    ]);
    expect(sheet.request()!.current).toBe('P4/001');
    sheet.finish('none');
    await Promise.resolve();
    expect(edits).toEqual([
      { trophyGroupId: null, trophyGroupList: null, trophyGroupBy: 'manual' },
    ]);
  });

  it('shows the main game’s trophies before a DLC’s group is matched', async () => {
    const { el } = await render(ownedDlc({}), dlcDetails, NO_OPENCRITIC, [mainGame()]);
    const card = el.querySelector('a[aria-label=Trophies]')!;
    expect(card.textContent!.replace(/\s+/g, '')).toContain('33/40');
  });

  it('names a DLC’s group from the list it’s on', async () => {
    const main = mainGame();
    const ps5Groups = main.playstation!.groups!.map((g) =>
      g.id === '001' ? { ...g, name: 'Shadows of Rose' } : g,
    );
    const withPs5 = {
      ...main,
      playstation: {
        ...main.playstation!,
        otherLists: [
          {
            trophies: { ...main.playstation!.trophies!, listId: 'P5' },
            groups: ps5Groups,
          },
        ],
      },
    };
    const { el } = await render(
      ownedDlc({
        playstation: {
          playSeconds: 3600,
          firstPlayedAt: null,
          lastPlayedAt: null,
          trophies: {
            earned: { bronze: 10, silver: 0, gold: 0, platinum: 0 },
            defined: { bronze: 10, silver: 0, gold: 0, platinum: 0 },
            progress: 100,
            lastEarnedAt: 5,
            platform: 'PS5',
            listId: 'P5',
            groupId: '001',
          },
          syncedAt: 0,
        },
      }),
      dlcDetails,
      NO_OPENCRITIC,
      [withPs5],
    );
    const row = el.querySelector('button[aria-label="Trophy group"]')!;
    expect(row.textContent!.replace(/\s+/g, ' ')).toContain('Shadows of Rose · 10/10');
  });

  it('says a DLC was bought on the PlayStation Store', async () => {
    const { el } = await render(ownedDlc({ boughtFrom: 'Amazon', pricePaid: 9.99 }), dlcDetails);
    expect(stats(el, 'Purchase')).toContain('PlayStation Store / Store');
  });

  it('shows a DLC’s copy as DLC', async () => {
    const { el } = await render(ownedDlc({ pricePaid: 9.99 }), dlcDetails);
    expect(stats(el, 'Purchase')).toContain('DLC / Copy');
  });

  it('tells you to add the main game when a DLC you own can’t get PlayStation data', async () => {
    const note = 'Add Test Game to your Library to get its PlayStation trophies.';
    const linked = async (others: TrackedGame[]) => {
      const r = await render(ownedDlc({}), dlcDetails, NO_OPENCRITIC, others);
      r.settings.set({
        ...DEFAULT_SETTINGS,
        psn: { onlineId: 'Tester', accountId: '1', games: true, trophies: true },
      } as typeof DEFAULT_SETTINGS);
      r.fixture.detectChanges();
      return r.el;
    };
    expect((await linked([])).textContent).toContain(note);
    TestBed.resetTestingModule();
    // Its main game is in your library already (not on PlayStation): adding it again won't help.
    const unlinkedMain = tracked({ igdbId: 1, status: 'completed', releaseDate: '2019-01-01' });
    expect((await linked([unlinkedMain])).textContent).not.toContain(note);
    TestBed.resetTestingModule();
    // No PlayStation account linked: nothing to say about PlayStation.
    const { el } = await render(ownedDlc({}), dlcDetails);
    expect(el.textContent).not.toContain(note);
  });

  /** A Completed game whose trophy groups give it a date (300), or none when nothing's earned. */
  const trophyDated = (extra: Partial<TrackedGame>, earned = 1) =>
    tracked({
      status: 'completed',
      completion: 'main',
      releaseDate: '2020-01-01',
      completedAt: 100,
      playstation: {
        playSeconds: 0,
        firstPlayedAt: null,
        lastPlayedAt: null,
        trophies: {
          earned: { bronze: earned, silver: 0, gold: 0, platinum: 0 },
          defined: { bronze: 2, silver: 0, gold: 0, platinum: 0 },
          progress: 50 * earned,
          lastEarnedAt: 300,
          platform: 'PS5',
        },
        groups: [
          {
            id: 'default',
            name: 'Test Game',
            earned: { bronze: earned, silver: 0, gold: 0, platinum: 0 },
            defined: { bronze: 2, silver: 0, gold: 0, platinum: 0 },
            progress: 50 * earned,
            lastEarnedAt: 300,
          },
        ],
        syncedAt: 0,
      },
      ...extra,
    });

  it('puts back PlayStation’s date at once when you ask for it', async () => {
    const { el, edits, sheet2 } = await render(trophyDated({ completedAtManual: true }));
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toMatchObject({
      completedAtManual: true,
      trophyDated: true,
    });
    sheet2.finish({ completedAtManual: false });
    await new Promise((r) => setTimeout(r));
    expect(edits).toEqual([{ completedAtManual: false, completedAt: 300 }]);
  });

  it('doesn’t say a date is from PlayStation when its trophies give none', async () => {
    const { el, sheet2 } = await render(trophyDated({}, 0));
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toMatchObject({ trophyDated: false });
  });

  it('opens Edit my data with where the Completed date came from, and saves yours', async () => {
    const { el, edits, sheet2 } = await render(trophyDated({}));
    dots()!.run();
    expect(sheet2.request()?.statusEdit).toMatchObject({
      dlc: false,
      completedAtManual: false,
      trophyDated: true,
    });
    sheet2.finish({ completedAt: 200, completedAtManual: true });
    await new Promise((r) => setTimeout(r));
    expect(edits).toEqual([{ completedAt: 200, completedAtManual: true }]);
  });

  it('shows OpenCritic, the players’ score and yours in one card, HowLongToBeat under it, then details and links', async () => {
    const { el, fixture } = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', completion: 'main_sides' }),
      {
        ...details,
        rating: 93.4,
        rating_count: 2333,
        themes: [{ name: 'Fantasy' }],
        game_engines: [{ name: 'Dantelion' }],
        age_ratings: [{ organization: { name: 'PEGI' }, rating_category: { rating: '16' } }],
        websites: [{ url: 'https://store.playstation.com/x', type: { type: 'Playstation' } }],
      },
      {
        status: 'found',
        url: 'https://opencritic.com/game/12090/elden-ring',
        tier: 'Mighty',
        topCriticScore: 95,
        percentRecommended: 97,
        numReviews: 219,
        numTopCriticReviews: 139,
        manual: false,
        playerScore: null,
        playerCount: null,
      },
    );
    const text = el.textContent!.replace(/\s+/g, ' ');
    const scores = el.querySelector('[aria-label=Scores]')!;
    const labels = [...scores.querySelectorAll('.grid > [aria-label]')].map((x) =>
      x.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'OpenCritic 95, 139 critics',
      'Players 93, 2,333 players',
      'Not rated yet',
    ]);
    const links = [...scores.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://opencritic.com/game/12090/elden-ring']);
    // No HowLongToBeat card until times are typed in (its link is in Edit my data).
    expect(el.querySelector('section[aria-label=HowLongToBeat]')).toBeNull();
    expect(el.querySelector('a[href*="howlongtobeat"]')).toBeNull();
    // The old sections are gone.
    expect(el.querySelector('section[aria-label=OpenCritic]')).toBeNull();
    expect(el.querySelector('section[aria-label="Time to beat"]')).toBeNull();
    // Screenshots, Details and Links start folded; their headings open them.
    expect(text).not.toContain('PEGI 16');
    expect(el.querySelector('[aria-label=Screenshots] img')).toBeNull();
    for (const name of ['Screenshots', 'Details', 'Links']) {
      const heading = el.querySelector(`[aria-label=${name}] h2 button`) as HTMLButtonElement;
      expect(heading.getAttribute('aria-expanded')).toBe('false');
      heading.click();
    }
    await fixture.whenStable();
    const opened = el.textContent!.replace(/\s+/g, ' ');
    expect(opened).toContain('PEGI 16');
    expect(opened).toContain('EngineDantelion');
    expect(opened).toContain('PlayStation Store');
    expect(el.querySelector('[aria-label=Screenshots] img')!.getAttribute('src')).toContain('sc1');
  });

  it('hides the scores and HowLongToBeat without a critic or players’ score', async () => {
    const { el } = await render(
      tracked({ status: 'backlog', releaseDate: '2026-11-19' }),
      details,
      {
        status: 'found',
        url: 'https://opencritic.com/game/1/gta-vi',
        tier: null,
        topCriticScore: null,
        percentRecommended: null,
        numReviews: 0,
        numTopCriticReviews: 0,
        manual: false,
        playerScore: null,
        playerCount: null,
      },
    );
    expect(el.querySelector('section[aria-label=Scores]')).toBeNull();
    expect(el.querySelector('section[aria-label=HowLongToBeat]')).toBeNull();
  });

  it('shows the players’ score without OpenCritic, and HowLongToBeat’s times typed in', async () => {
    const { el } = await render(
      tracked({
        status: 'backlog',
        releaseDate: '2020-01-01',
        hltb: { main: 23.5, extra: null, completionist: 80 },
      }),
      { ...details, rating: 81.2, rating_count: 40 },
    );
    expect(stats(el, 'Scores')).toEqual(['81 / 40']);
    expect(el.querySelector('section[aria-label=HowLongToBeat] a')).toBeNull();
    expect(hltbTimes(el)).toEqual([
      '23h 30m / Main story',
      '– / Main + extra',
      '80h / Completionist',
    ]);
  });

  it('shows scores typed in by hand like OpenCritic’s, without the count or the link', async () => {
    const { el } = await render(
      tracked({ status: 'backlog', releaseDate: '2009-01-01' }),
      { ...details, rating: 60, rating_count: 12 },
      {
        status: 'found',
        url: null,
        tier: 'Mighty',
        topCriticScore: 88,
        percentRecommended: null,
        numReviews: 0,
        numTopCriticReviews: 0,
        manual: true,
        playerScore: 81,
        playerCount: null,
      },
    );
    // Without how many: "Critics" and "Players" as captions.
    const scores = el.querySelector('[aria-label=Scores]')!;
    const labels = [...scores.querySelectorAll('.grid > [aria-label]')].map((x) =>
      x.getAttribute('aria-label'),
    );
    expect(labels).toEqual(['Critic score 88', 'User score 81']);
    expect(scores.querySelector('a')!.hasAttribute('href')).toBe(false);
    expect(scores.textContent).toContain('Critics');
    expect(scores.textContent).toContain('Players');
    expect(scores.textContent).not.toContain('12');
  });

  it('shows how many critics and users typed-in scores are from', async () => {
    const { el } = await render(
      tracked({ status: 'backlog', releaseDate: '2009-01-01' }),
      details,
      {
        status: 'found',
        url: null,
        tier: 'Strong',
        topCriticScore: 80,
        percentRecommended: null,
        numReviews: 45,
        numTopCriticReviews: 45,
        manual: true,
        playerScore: 74,
        playerCount: 1520,
      },
    );
    const scores = el.querySelector('[aria-label=Scores]')!;
    const labels = [...scores.querySelectorAll('.grid > [aria-label]')].map((x) =>
      x.getAttribute('aria-label'),
    );
    expect(labels).toEqual(['Critic score 80, 45 critics', 'User score 74, 1,520 players']);
    expect(scores.textContent).toContain('45 critics');
    expect(scores.textContent).toContain('1,520');
  });

  it('edits the scores and HowLongToBeat’s times in Edit my data', async () => {
    const saved: unknown[] = [];
    const { el, edits, sheet2 } = await render(
      tracked({ status: 'backlog', releaseDate: '2020-01-01' }),
      { ...details, rating: 81.2, rating_count: 40 },
      undefined,
      [],
      [],
      {
        setOwnScores: async (id: number, own: object) => {
          saved.push({ id, ...own });
          return { status: 'none' };
        },
      },
    );
    dots()!.run();
    const extras = sheet2.request()!.extras!;
    expect(extras.scores).toEqual({
      own: { critic: null, critics: null, players: null, users: null },
      shown: { critic: null, critics: null, players: 81, users: 40 },
    });
    expect(extras.hltbUrl).toBe('https://howlongtobeat.com/?q=Test%20Game');
    sheet2.finish({
      scores: { critic: 77, critics: 30, players: null, users: null },
      hltb: { main: 12, extra: 20, completionist: null },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(saved).toEqual([{ id: 7, critic: 77, critics: 30, players: null, users: null }]);
    expect(edits).toEqual([{ hltb: { main: 12, extra: 20, completionist: null } }]);
  });

  it('keeps Screenshots and Videos folded until opened; a video plays in place', async () => {
    const { el, fixture } = await render(tracked({ status: 'backlog' }), {
      ...details,
      videos: [{ video_id: 'abcDEF12345', name: 'Launch Trailer' }],
    });
    const heading = el.querySelector('[aria-label=Videos] h2 button') as HTMLButtonElement;
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    heading.click();
    await fixture.whenStable();
    const play = el.querySelector('button[aria-label="Play Launch Trailer"]') as HTMLButtonElement;
    expect(play.querySelector('img')!.getAttribute('src')).toContain('abcDEF12345');
    play.click();
    await fixture.whenStable();
    expect(el.querySelector('[aria-label=Videos] iframe')!.getAttribute('src')).toContain(
      'youtube-nocookie.com/embed/abcDEF12345',
    );
  });
  it('shows your rating in the scores card; it is changed in Edit my data only', async () => {
    const { el, sheet2 } = await render(
      tracked({ status: 'completed', releaseDate: '2020-01-01', rating: 8 }),
    );
    expect(el.querySelector('[role=slider]')).toBeNull();
    expect(el.querySelector('[aria-label=Scores] [aria-label="My rating 8/10"]')).not.toBeNull();
    // Not by the release date any more.
    expect(el.querySelector('header')!.textContent).not.toContain('8/10');
    dots()!.run();
    expect(sheet2.request()?.statusEdit?.rating).toBe(8);
    sheet2.finish(null);
    // The release date stands without your platform (the My platform setting below has it).
    expect(el.textContent).not.toContain('· PS5');
  });
});

describe('parsePrice', () => {
  it('reads commas and dots, and rejects junk', () => {
    expect(parsePrice('69,99')).toBe(69.99);
    expect(parsePrice(' €70 ')).toBe(70);
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('abc')).toBeUndefined();
    expect(parsePrice('-5')).toBeUndefined();
  });
});

describe('playtime', () => {
  it('shows hours and minutes, leaving out a zero part', () => {
    expect(formatPlaytime(34.35)).toBe('34h 21m');
    expect(formatPlaytime(12.5)).toBe('12h 30m');
    expect(formatPlaytime(34)).toBe('34h');
    expect(formatPlaytime(0.35)).toBe('21m');
    expect(formatPlaytime(null)).toBe('');
    expect(splitPlaytime(34.35)).toEqual({ hours: 34, minutes: 21 });
    expect(formatPlaytimeClock(34.35)).toBe('34h 21m');
    expect(formatPlaytimeClock(5.1)).toBe('5h 06m');
    expect(formatPlaytimeClock(0)).toBe('');
  });

  it('reads the hours and minutes fields, and rejects junk', () => {
    expect(splitPlaytime(parsePlaytime('34', '21')!)).toEqual({ hours: 34, minutes: 21 });
    expect(parsePlaytime('34', '')).toBe(34);
    expect(parsePlaytime('', '45')).toBe(0.75);
    expect(parsePlaytime('', '')).toBeNull();
    expect(parsePlaytime('0', '0')).toBeNull();
    expect(parsePlaytime('12.5', '')).toBeUndefined();
    expect(parsePlaytime('3', '60')).toBeUndefined();
    expect(parsePlaytime('x', '')).toBeUndefined();
  });
});
