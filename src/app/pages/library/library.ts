import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import {
  LucideArrowDownToLine,
  LucideArrowUpDown,
  LucideBadgePercent,
  LucideCheck,
  LucideChevronDown,
  LucideChevronRight,
  LucideCircleCheck,
  LucideCloud,
  LucideCoins,
  LucideDisc3,
  LucideHandshake,
  LucidePuzzle,
  LucideTicket,
  LucideGrid3x3,
  LucideHourglass,
  LucideLibraryBig,
  LucideStar,
  LucideTrophy,
} from '@lucide/angular';
import {
  cardArt,
  copyLabel,
  copyOf,
  type CopyType,
  eventEnd,
  type GamingEvent,
  isDlc,
  shownInLibrary,
  statusLabel,
  type Status,
  type TrackedGame,
} from '../../../../api/_lib/models.js';
import { countdown, today } from '../../core/dates';
import { localDate, nextReleaseIds } from '../calendar/calendar-groups';
import {
  formatPlaytime,
  formatPlaytimeClock,
  formatPlaytimeHours,
  playedDlc,
  playedHours,
  showsPlaytime,
} from '../../core/playtime';
import { eventCompany } from '../../../../api/_lib/igdb-events.js';
import { BrowseService } from '../../core/browse';
import { EventsService } from '../../core/events.service';
import { LibraryService } from '../../core/library.service';
import { NamesService } from '../../core/names';
import { OpenCriticService } from '../../core/opencritic';
import { cardSale, type CardSale, PsPriceService } from '../../core/ps-price';
import { SaleCartService } from '../../core/sale-cart';
import { checkOrder, countLine, runSaleCheck, withChecked } from '../../core/sale-check';
import type { SaleOffers } from '../../../../api/_lib/ps-price-record.js';
import { remember, remembered } from '../../core/remembered';
import { Cover } from '../../shared/cover';
import { EventArt } from '../../shared/event-art';
import { PsPlusIcon } from '../../shared/ps-plus-icon';
import { ScoreRing } from '../../shared/score-ring';
import { SearchButton } from '../../shared/search-button';
import { SearchField } from '../../shared/search-field';
import { cardMeta, cardRating, type CardMeta } from './card-meta';
import {
  DEFAULT_EVENT_SORT,
  EVENT_SORTS,
  eventYearGroups,
  sortEvents,
  type EventSort,
  browseOrder,
  compareBy,
  nextOrder,
  orderFor,
  type OrderState,
  COPY_TABS,
  matchesCopy,
  type CopyFilter,
  DEFAULT_SORT,
  groupByYear,
  coverHltb,
  clockTight,
  coverWidth,
  hltbFit,
  isPlatinum,
  type CoverHltb,
  LIBRARY_TABS,
  searchLibrary,
  splitEvents,
  type Sort,
  sortAvailable,
  countedHours,
} from './library-sort';
import {
  openingTab,
  rememberedLibraryTab,
  rememberLibraryTab,
  tabLabel,
  tabOrder,
  type LibraryTab,
} from './library-tabs';
import { PinnedTop } from '../../shared/pinned-top';
import { SheetPicker } from '../../shared/sheet-picker';
import { TabTitle } from '../../shared/tab-title';

/**
 * A sort: its name in the menu, a shorter one for the pill where the full one is long, and
 * where it goes in the A–Z menu when that isn't by its name.
 */
interface SortOption {
  key: Sort;
  label: string;
  short?: string;
  sortAs?: string;
}
const SORTS: SortOption[] = [
  // Recent (last changed first), taken off the menu on 2026-11-21; kept for if it comes back.
  // { key: 'recent', label: 'Recent' },
  { key: 'name', label: 'Name' },
  { key: 'release', label: 'Release date', short: 'Release' },
  { key: 'critics', label: 'OpenCritic' },
];
/** What a screen reader says for the puzzle piece after a time. */
const includingDlc = (count: number) =>
  count ? `including ${count} ${count === 1 ? 'DLC' : 'DLCs'}` : '';
const PLAYTIME = { key: 'playtime', label: 'Playtime' } as const;
/** HowLongToBeat's three times, together in the menu in its own order. */
const HLTB_SORTS: SortOption[] = [
  { key: 'hltb-main', label: 'HLTB: Main story', short: 'Main story', sortAs: 'HLTB 1' },
  { key: 'hltb-extra', label: 'HLTB: Main + extra', short: 'Main + extra', sortAs: 'HLTB 2' },
  {
    key: 'hltb-completionist',
    label: 'HLTB: Completionist',
    short: 'Completionist',
    sortAs: 'HLTB 3',
  },
];
/** Only while the On sale filter is on. */
const SALE_SORT_OPTIONS: SortOption[] = [
  { key: 'discount', label: 'Sale %' },
  { key: 'price', label: 'Price' },
];
/** Extra sorts where they make sense: Completed also by when you finished (its default). */
const TAB_SORTS: Partial<Record<Status, SortOption[]>> = {
  completed: [
    // The pill says just "Date": the Completed tab's toolbar has the most buttons.
    { key: 'completed', label: 'Date completed', short: 'Date' },
    { key: 'rating', label: 'Rating' },
    PLAYTIME,
    ...SORTS,
  ],
  shelved: [...SORTS, PLAYTIME],
  // Backlog (and the Wishlist's games already out) also by how long HowLongToBeat says each
  // game takes.
  backlog: [...SORTS, ...HLTB_SORTS],
  wishlist: [...SORTS, ...HLTB_SORTS],
};
/**
 * A tab's sorts, in the menu A–Z ("Date completed", "Name", "OpenCritic", "Playtime"…), with the
 * sale ones while On sale is on.
 */
const sortsFor = (tab: Status, sale = false): SortOption[] =>
  [...(TAB_SORTS[tab] ?? SORTS), ...(sale ? SALE_SORT_OPTIONS : [])].sort((a, b) =>
    (a.sortAs ?? a.label).localeCompare(b.sortAs ?? b.label),
  );
/** Each tab's sort while On sale is on, until you pick another one: the biggest sale first. */
const DEFAULT_SALE_SORT: Sort = 'discount';

/** The four game tabs, plus the gaming events in your calendar (to come, then over). */
type Tab = LibraryTab;

const EVENT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Bump to reset everyone's remembered sorts to the defaults (2: per-tab defaults, 2026-11-08). */
const SORT_KEY = 'library.sort.v2';

/** What's in the search field, kept while the app is open (so coming back from a game keeps it). */
let currentQuery = '';
/** Completed tab showing only Platinum games, kept while the app is open. */
let platinumOnlyNow = false;
/** One copy kind only (owned tabs; DLC included), kept while the app is open. */
let copyNow: CopyFilter = 'all';
/** Only games on sale on the PS Store, kept while the app is open. */
let saleOnlyNow = false;

const COPY_OPTIONS: { key: CopyFilter; label: string }[] = [
  { key: 'all', label: 'All copies' },
  { key: 'physical', label: 'Physical only' },
  { key: 'digital', label: 'Digital only' },
  { key: 'subscription', label: 'Subscription only' },
  { key: 'rent', label: 'Rented only' },
  { key: 'dlc', label: 'DLC only' },
];
/** Year groups you've folded ("completed:2025"), kept while the app is open. */
const collapsedGroups = new Set<string>();

const EMPTY: Record<Status, { title: string; text: string }> = {
  backlog: { title: 'No backlog', text: 'Games you own but haven’t started go here.' },
  wishlist: {
    title: 'Wishlist is empty',
    text: 'Upcoming games you add show up here and in the Calendar.',
  },
  shelved: { title: 'Nothing shelved', text: 'Games you’ve put aside for now go here.' },
  completed: { title: 'No completed games yet', text: 'Finished games and your ratings go here.' },
};

@Component({
  selector: 'app-library',
  imports: [
    SheetPicker,
    TabTitle,
    PinnedTop,
    RouterLink,
    NgTemplateOutlet,
    Cover,
    EventArt,
    ScoreRing,
    PsPlusIcon,
    SearchField,
    SearchButton,
    LucideArrowDownToLine,
    LucideArrowUpDown,
    LucideBadgePercent,
    LucideCheck,
    LucideChevronDown,
    LucideChevronRight,
    LucideCircleCheck,
    LucideCloud,
    LucideCoins,
    LucideDisc3,
    LucideHandshake,
    LucidePuzzle,
    LucideTicket,
    LucideGrid3x3,
    LucideHourglass,
    LucideLibraryBig,
    LucideStar,
    LucideTrophy,
  ],
  templateUrl: './library.html',
  host: { '(window:resize)': 'onResize()' },
})
export class LibraryPage {
  protected readonly library = inject(LibraryService);
  private readonly browse = inject(BrowseService);
  private readonly router = inject(Router);
  private readonly events = inject(EventsService);
  /** Settings → Game names: hidden, what's under them moves onto the covers. */
  protected readonly names = inject(NamesService);
  private readonly openCritic = inject(OpenCriticService);
  private readonly psPrices = inject(PsPriceService);
  private readonly queryClient = inject(QueryClient);
  protected readonly cart = inject(SaleCartService);
  /** In your order (Settings → Library → Tab order). */
  protected readonly tabs = computed(() =>
    tabOrder(this.library.settings().libraryTabs).map((key) => ({ key, label: tabLabel(key) })),
  );
  /** The tab you picked while the app is open; until then, the first in your order. */
  private readonly chosenTab = signal<Tab | null>(rememberedLibraryTab());
  protected readonly tab = computed(() =>
    openingTab(
      this.chosenTab(),
      this.tabs().map((t) => t.key),
    ),
  );
  /** The Events tab lists gaming events instead of games. */
  protected readonly showEvents = computed(() => this.tab() === 'events');
  /** The game tab you're on (Completed while you're on Events, where it isn't used). */
  protected readonly filter = computed<Status>(() => {
    const tab = this.tab();
    return tab === 'events' ? 'completed' : tab;
  });

  /**
   * Gaming events in your calendar: the ones to come (or on now), soonest first, which lead
   * the tab whatever its sort, and the ones that are over; archived ones in a group at the end.
   */
  private readonly splitEvents = computed(() => splitEvents(this.events.events(), Date.now()));
  protected readonly upcomingEvents = computed(() => this.splitEvents().upcoming);
  protected readonly pastEvents = computed(() => this.splitEvents().past);
  protected readonly eventCount = computed(() => this.events.events().length);
  /** "3 Sep 2026" */
  protected eventDate(event: GamingEvent): string {
    return EVENT_DATE.format(event.startsAt);
  }

  // The Events tab's own sorts (air date, company, year), remembered on this device.
  protected readonly eventSorts = EVENT_SORTS;
  protected readonly eventSort = signal<EventSort>(
    remembered(
      `${SORT_KEY}.events`,
      DEFAULT_EVENT_SORT,
      EVENT_SORTS.map((s) => s.key),
    ),
  );
  protected readonly eventReversed = signal(
    remembered(`${SORT_KEY}.events.reversed`, '0', ['0', '1']) === '1',
  );
  protected readonly eventSortLabel = computed(
    () => EVENT_SORTS.find((s) => s.key === this.eventSort())?.label ?? '',
  );
  /** The past events in the chosen order. */
  private readonly sortedPast = computed(() =>
    sortEvents(this.pastEvents(), this.eventSort(), this.eventReversed()),
  );
  /**
   * The tab's groups. By year: "2 upcoming" first, then "3 in 2026", that year's events, then the
   * next. Otherwise one untitled group, upcoming then past. Either way "2 archived" last (greyed
   * out, in the same order). Each titled group folds away.
   */
  protected readonly eventGroups = computed(() => {
    const upcoming = this.upcomingEvents();
    const archived = sortEvents(
      this.splitEvents().archived,
      this.eventSort(),
      this.eventReversed(),
    );
    const main: { key: string; title: string | null; events: GamingEvent[]; dim?: boolean }[] =
      this.eventSort() === 'year'
        ? [
            ...(upcoming.length
              ? [{ key: 'upcoming', title: `${upcoming.length} upcoming`, events: upcoming }]
              : []),
            ...eventYearGroups(this.sortedPast()),
          ]
        : [{ key: 'all', title: null, events: [...upcoming, ...this.sortedPast()] }];
    return [
      ...main.filter((g) => g.events.length),
      ...(archived.length
        ? [{ key: 'archived', title: `${archived.length} archived`, events: archived, dim: true }]
        : []),
    ];
  });

  /** On an upcoming event's card, bottom left, as in the Calendar: "9 days", "Tomorrow", "Today". */
  protected eventBadge(event: GamingEvent): string | null {
    if (eventEnd(event) <= Date.now()) return null;
    const left = countdown({ releaseDate: localDate(event.startsAt), releasePrecision: 'day' });
    return left?.replace(/^in /, '').replace('Out today', 'Today') ?? null;
  }

  /** Under an event's card: the company when sorted by company, else the date. */
  protected eventCaption(event: GamingEvent): string {
    if (this.eventSort() !== 'company') return this.eventDate(event);
    return eventCompany(event)?.name ?? 'No company';
  }

  protected setEventSort(event: Event): void {
    const sort = (event.target as HTMLSelectElement).value as EventSort;
    this.eventSort.set(sort);
    remember(`${SORT_KEY}.events`, sort);
  }

  protected toggleEventReversed(): void {
    const reversed = !this.eventReversed();
    this.eventReversed.set(reversed);
    remember(`${SORT_KEY}.events.reversed`, reversed ? '1' : '0');
  }
  protected readonly statusLabel = statusLabel;
  /** Searching looks through the whole library, every tab, by title. */
  protected readonly query = signal(currentQuery);
  protected readonly searching = computed(() => this.query().trim() !== '');
  protected readonly matches = computed(() => searchLibrary(this.listed(), this.query()));
  /**
   * The sorts you can pick now: HowLongToBeat's only while its times are on the covers (and On
   * sale, which shows prices in their place, is off); Sale % and Price only while On sale is on.
   */
  protected readonly sorts = computed(() => {
    const sale = this.saleActive();
    const o = { hltb: this.hltbShown() && !sale, sale };
    return sortsFor(this.filter(), sale).filter((s) => sortAvailable(s.key, o));
  });
  /** Each tab remembers its own sort on this device. */
  private readonly sortByTab = signal<Record<Status, Sort>>(
    Object.fromEntries(
      LIBRARY_TABS.map((tab) => {
        const options = sortsFor(tab).map((o) => o.key);
        return [tab, remembered(`${SORT_KEY}.${tab}`, DEFAULT_SORT[tab], options)];
      }),
    ) as Record<Status, Sort>,
  );
  /** And its own sort while On sale is on (the biggest sale first, until you pick another). */
  private readonly saleSortByTab = signal<Record<Status, Sort>>(
    Object.fromEntries(
      LIBRARY_TABS.map((tab) => {
        const options = sortsFor(tab, true).map((o) => o.key);
        return [tab, remembered(`${SORT_KEY}.${tab}.sale`, DEFAULT_SALE_SORT, options)];
      }),
    ) as Record<Status, Sort>,
  );
  /**
   * The tab's sort: the one you picked, or, while it can't be picked (HowLongToBeat's with the
   * times off), the tab's usual one. Your pick is kept, and comes back with the times.
   */
  protected readonly sort = computed<Sort>(() => {
    const tab = this.filter();
    const sale = this.saleActive();
    const picked = (sale ? this.saleSortByTab() : this.sortByTab())[tab];
    if (this.sorts().some((s) => s.key === picked)) return picked;
    return sale ? DEFAULT_SALE_SORT : DEFAULT_SORT[tab];
  });
  protected readonly sortLabel = computed(() => {
    const s: { label: string; short?: string } | undefined = this.sorts().find(
      (s) => s.key === this.sort(),
    );
    return s?.short ?? s?.label ?? '';
  });
  /**
   * Each tab remembers its order button too: off, flipped, or (the Wishlist by release date)
   * nearest today first. Kept as '0', '1' and '2'.
   */
  private readonly orderTabs = signal<ReadonlyMap<Status, OrderState>>(
    new Map(
      LIBRARY_TABS.map((tab) => {
        const kept = remembered(`${SORT_KEY}.${tab}.reversed`, '0', ['0', '1', '2']);
        return [tab, kept === '2' ? 'nearest' : kept === '1' ? 'reversed' : 'usual'];
      }),
    ),
  );
  /** Nearest first is an order of the Wishlist by release date only. */
  private readonly nearestApplies = computed(
    () => this.filter() === 'wishlist' && this.sort() === 'release',
  );
  private readonly orderState = computed(() => this.orderTabs().get(this.filter()) ?? 'usual');
  /** What the sort takes: false, true (flipped) or 'nearest'. */
  private readonly order = computed(() => orderFor(this.orderState(), this.nearestApplies()));
  protected readonly reversed = computed(() => this.order() === true);
  protected readonly nearest = computed(() => this.order() === 'nearest');
  /** Every game in the Library, DLC included. */
  private readonly listed = computed(() => this.library.games().filter(shownInLibrary));

  /**
   * OpenCritic's Top Critic Average for the games that have one, by IGDB id: the ring on each
   * cover. One request for the whole library, read from what the server already has.
   */
  private readonly scoreIds = computed(() =>
    this.listed()
      .map((g) => g.igdbId)
      .sort((a, b) => a - b),
  );
  private readonly scoresQuery = injectQuery(() => ({
    queryKey: ['opencritic-scores', this.scoreIds().join(',')],
    queryFn: () => this.openCritic.scores(this.scoreIds()),
    enabled: this.scoreIds().length > 0,
    staleTime: 6 * 60 * 60_000,
    retry: false,
    // While asking, the last scores (or, on opening the app, the ones kept on this phone), so the
    // rings and the OpenCritic sort are there at once.
    placeholderData: (previous?: Record<string, number>) =>
      previous ?? this.openCritic.cachedScores(),
  }));
  protected readonly scores = computed<Record<string, number>>(() => this.scoresQuery.data() ?? {});

  protected readonly counts = computed(() => {
    const counts = new Map<Status, number>();
    for (const g of this.listed()) counts.set(g.status, (counts.get(g.status) ?? 0) + 1);
    return counts;
  });

  /** Completed tab: only the games you got the Platinum trophy in. */
  protected readonly platinumOnly = signal(platinumOnlyNow);
  private readonly onlyPlatinum = computed(
    () => this.filter() === 'completed' && this.platinumOnly(),
  );

  /** Physical or digital only, on the tabs of games you own. */
  protected readonly copy = signal<CopyFilter>(copyNow);
  protected readonly copyOptions = COPY_OPTIONS;
  protected readonly copyShown = computed(() => COPY_TABS.includes(this.filter()));
  private readonly copyActive = computed<CopyFilter>(() =>
    this.copyShown() ? this.copy() : 'all',
  );

  /** On sale on the PS Store only: the Wishlist's alone. */
  protected readonly saleOnly = signal(saleOnlyNow);
  protected readonly saleShown = computed(() => this.filter() === 'wishlist');
  /** Not while searching, which lists every tab's games as usual. */
  protected readonly saleActive = computed(
    () => this.saleShown() && this.saleOnly() && !this.searching(),
  );
  protected toggleSale(): void {
    saleOnlyNow = !this.saleOnly();
    this.saleOnly.set(saleOnlyNow);
  }
  /** Asked for only while On sale is on: which of the tab's games are on sale, and for how much. */
  private readonly saleGames = computed(() =>
    this.listed()
      .filter((g) => g.status === this.filter())
      .map((g) => ({ id: g.igdbId, edition: g.psEdition ?? null }))
      .sort((a, b) => a.id - b.id),
  );
  private readonly salesQuery = injectQuery(() => ({
    queryKey: [
      'ps-sales',
      this.saleGames()
        .map((g) => (g.edition ? `${g.id}:${g.edition}` : g.id))
        .join(','),
      // Which edition's sale is biggest depends on PS Plus.
      this.library.settings().psn?.plus ?? null,
    ],
    queryFn: () => this.psPrices.sales(this.saleGames(), this.library.settings().psn?.plus),
    enabled: this.saleActive() && this.saleGames().length > 0,
    staleTime: 30 * 60_000,
    retry: false,
    placeholderData: (previous?: Record<string, SaleOffers>) => previous,
  }));
  /** Still asking, the first time: the empty list waits rather than saying nothing is on sale. */
  protected readonly salesPending = computed(
    () => this.saleActive() && this.saleGames().length > 0 && this.salesQuery.isPending(),
  );
  /** Neither the stored sales nor the sale check could be read. */
  protected readonly salesFailed = computed(
    () => this.saleActive() && this.salesQuery.isError() && this.checked().size === 0,
  );
  /** The sale check's answers so far (null: not on sale), laid over the stored sales. */
  private readonly checked = signal<ReadonlyMap<number, SaleOffers | null>>(new Map());
  /** The sale check under way: games asked of the store so far, out of how many. */
  protected readonly checking = signal<{ done: number; total: number } | null>(null);
  protected readonly countLine = countLine;
  /**
   * The sale check: once On sale is on and the stored sales have answered, asks the store again
   * about the tab's games, 20 at a time (the cards on screen first), each batch correcting its
   * cards. Turning On sale off, changing tab or leaving stops it.
   */
  private readonly saleCheck = effect((onCleanup) => {
    if (!this.saleActive() || this.salesQuery.isPending()) return;
    const games = untracked(() =>
      checkOrder(
        this.shown().map((g) => g.igdbId),
        this.saleGames(),
      ),
    );
    if (!games.length) return;
    const abort = new AbortController();
    onCleanup(() => {
      abort.abort();
      this.checking.set(null);
    });
    this.checked.set(new Map());
    this.checking.set({ done: 0, total: games.length });
    void runSaleCheck(
      games,
      (batch) => this.psPrices.checkSales(batch, this.library.settings().psn?.plus),
      (batch, sales) => {
        if (sales) {
          const next = new Map(this.checked());
          for (const g of batch) next.set(g.id, sales[g.id] ?? null);
          this.checked.set(next);
          // Only a game seen off sale: one missing from the answer had no price we could read.
          this.cart.forget(batch.filter((g) => sales[g.id] === null).map((g) => g.id));
        }
        const done = (this.checking()?.done ?? 0) + batch.length;
        this.checking.set(done < games.length ? { done, total: games.length } : null);
      },
      abort.signal,
    ).then(() => {
      if (abort.signal.aborted) return;
      // Game pages and the next visit show what the check found.
      void this.queryClient.invalidateQueries({ queryKey: ['ps-price'] });
      void this.queryClient.invalidateQueries({ queryKey: ['ps-sales'] });
    });
  });
  /** Each game on sale for you (PS Plus prices for members), by IGDB id. */
  private readonly sales = computed<Record<string, CardSale>>(() => {
    const out: Record<string, CardSale> = {};
    const plus = this.library.settings().psn?.plus;
    const offers = withChecked(this.salesQuery.data() ?? {}, this.checked());
    for (const [id, offer] of Object.entries(offers)) {
      const sale = cardSale(offer, plus);
      if (sale) out[id] = sale;
    }
    return out;
  });

  /** Tapping a cover picks it for the cart (core/sale-cart.ts) instead of opening the game. */
  protected readonly selecting = computed(() => this.saleActive() && this.cart.selecting());
  /** The cart adds up what the covers show; without On sale (or this page) it's put away. */
  private readonly cartSource = effect(() =>
    this.cart.setSource(this.saleActive() ? { games: this.shown(), sales: this.sales() } : null),
  );
  /**
   * Picks go once a game leaves the Wishlist (and once the sale check sees it off sale, above).
   * Not while the library reads as empty: offline, that's its first answer.
   */
  private readonly cartPicks = effect(() => {
    if (!this.saleActive() || this.library.loading() || !this.library.games().length) return;
    this.cart.keepOnly(new Set(this.saleGames().map((g) => g.id)));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cart.setSource(null));
  }

  protected setCopy(event: Event): void {
    copyNow = (event.target as HTMLSelectElement).value as CopyFilter;
    this.copy.set(copyNow);
  }

  protected readonly shown = computed(() =>
    this.listed()
      .filter((g) => g.status === this.filter())
      .filter((g) => !this.onlyPlatinum() || g.completion === 'platinum')
      .filter((g) => matchesCopy(g, this.copyActive()))
      .filter((g) => !this.saleActive() || !!this.sales()[g.igdbId])
      .sort(
        compareBy(this.sort(), this.filter(), today(), this.order(), this.scores(), this.sales()),
      )
      // The games you're playing lead the Backlog.
      .sort((a, b) => Number(!!b.playing) - Number(!!a.playing)),
  );

  protected togglePlatinum(): void {
    platinumOnlyNow = !this.platinumOnly();
    this.platinumOnly.set(platinumOnlyNow);
  }

  /**
   * Completed (by date completed) and Wishlist (by release date) split into years:
   * "4 in 2026", that year's games, then the next year. Each year folds away.
   */
  protected readonly yearGroups = computed(() =>
    groupByYear(this.filter(), this.sort(), this.shown(), today()),
  );
  private readonly collapsed = signal<ReadonlySet<string>>(new Set(collapsedGroups));

  protected readonly emptyTitle = computed(() => {
    if (this.saleActive()) {
      if (this.salesPending() || this.checking()) return 'Looking for sales…';
      return this.salesFailed() ? 'Couldn’t check the prices' : 'Nothing on sale here';
    }
    const copy = this.copyActive();
    if (copy !== 'all') {
      if (copy === 'subscription') return 'No subscription games here';
      if (copy === 'rent') return 'No rented games here';
      if (copy === 'dlc') return 'No DLC here';
      return copy === 'physical' ? 'No physical copies here' : 'No digital copies here';
    }
    return this.onlyPlatinum() ? 'No Platinum games yet' : EMPTY[this.filter()].title;
  });
  protected readonly emptyText = computed(() => {
    if (this.saleActive()) {
      if (this.salesPending() || this.checking()) return '';
      return this.salesFailed()
        ? 'Try again in a moment. The same button switches back to all.'
        : 'PlayStation Store sales on these games show here. The same button switches back to all.';
    }
    if (this.copyActive() !== 'all') {
      return 'Pick a game’s copy (Physical, Digital, Subscription or Rent) in Edit my data. This button switches back to all.';
    }
    return this.onlyPlatinum()
      ? 'Games you completed with every trophy show here. Tap the trophy to see them all.'
      : EMPTY[this.filter()].text;
  });

  /** Hours played across a year's completed games, rounded: "4 in 2026 · 120 h". */
  protected groupHours(games: readonly TrackedGame[]): number {
    if (this.filter() !== 'completed') return 0;
    return Math.round(countedHours(games));
  }
  /** How many DLC each main game's time includes, for the puzzle piece after it. */
  private readonly dlcCounts = computed(() => playedDlc(this.library.games()));
  /** Cards a row: 3, or 4 (smaller, same details), remembered on this device. */
  protected readonly columns = signal(remembered<'3' | '4'>('library-columns', '3', ['3', '4']));
  protected toggleColumns(): void {
    const next = this.columns() === '4' ? '3' : '4';
    this.columns.set(next);
    remember('library-columns', next);
  }
  /**
   * Whether covers show HowLongToBeat's times (the hourglass in every game tab's toolbar),
   * remembered on this device. Your own time played shows either way: over the matching time
   * while they're on, in its own badge while they're off.
   */
  protected readonly hltbShown = signal(remembered('library-hltb', '1', ['0', '1']) === '1');
  protected toggleHltb(): void {
    const shown = !this.hltbShown();
    this.hltbShown.set(shown);
    remember('library-hltb', shown ? '1' : '0');
  }

  /** HowLongToBeat's times on a cover, with your time over the matching one; null while off. */
  protected coverHltb(game: TrackedGame): CoverHltb | null {
    if (!this.hltbShown() || this.saleActive()) return null;
    return coverHltb(game, today(), this.dlcCount(game));
  }
  protected readonly hltbFit = hltbFit;
  protected readonly clockTight = clockTight;
  private readonly screenWidth = signal(window.innerWidth);
  /** A cover's width as the grid is now, so a wide badge can be drawn to fit it. */
  protected readonly coverWidth = computed(() =>
    coverWidth(this.screenWidth(), this.columns() === '4'),
  );
  protected onResize(): void {
    this.screenWidth.set(window.innerWidth);
  }
  /** How many DLC a game's time includes. */
  protected dlcCount(game: TrackedGame): number {
    return this.dlcCounts().get(game.igdbId) ?? 0;
  }

  /** What a screen reader says for the badge. */
  protected hltbLabel(hltb: CoverHltb): string {
    const [main, extra, all] = hltb.cells;
    const times = `HowLongToBeat: main story ${main}, main plus extra ${extra}, completionist ${all} hours`;
    const yours = [
      hltb.platinum ? 'Platinum' : '',
      hltb.mine ? `you played ${hltb.mine} hours` : '',
      includingDlc(hltb.dlc),
    ]
      .filter(Boolean)
      .join(', ');
    return yours ? `${times}; ${yours}` : times;
  }
  /**
   * Time played on a cover: "137h 51m", or at four a row to the nearest hour ("138h"). Empty for
   * none, and for a DLC (its time is its main game's).
   */
  protected coverPlaytime(game: TrackedGame): string {
    const hours = showsPlaytime(game) ? playedHours(game) : null;
    return this.columns() === '4' ? formatPlaytimeHours(hours) : formatPlaytimeClock(hours);
  }

  protected readonly countdown = countdown;
  /** The next games to come out (all on the earliest day): their countdowns are blue, as in the Calendar. */
  protected readonly nextIds = computed(() => nextReleaseIds(this.library.games(), today()));
  /** What a card says besides the name: under it, or on the cover with names hidden. */
  protected cardMeta(game: TrackedGame): CardMeta | null {
    // On sale: the price, in place of everything else.
    if (this.saleActive()) {
      const sale = this.sales()[game.igdbId];
      return sale ? { text: null, accent: false, dim: false, sale } : null;
    }
    return cardMeta(game, { searching: this.searching(), nextIds: this.nextIds() });
  }

  /** Your rating, only while the tab is sorted by it. */
  protected cardRating(game: TrackedGame): number | null {
    if (this.saleActive()) return null;
    return cardRating(game, { searching: this.searching(), sort: this.sort() });
  }

  /** Three or four a row; rows sit as close as columns when nothing is written under the covers. */
  protected readonly gridClass = computed(() => {
    const dense = this.columns() === '4';
    if (!this.names.shown()) return dense ? 'grid grid-cols-4 gap-2' : 'grid grid-cols-3 gap-3';
    return dense ? 'grid grid-cols-4 gap-x-2 gap-y-4' : 'grid grid-cols-3 gap-x-3 gap-y-5';
  });
  protected readonly isPlatinum = isPlatinum;

  /** What a screen reader says for the badge with your time: "Platinum, 34h 21m played, including 1 DLC". */
  protected clockLabel(game: TrackedGame): string {
    const played = formatPlaytime(playedHours(game));
    return [
      isPlatinum(game) ? 'Platinum' : '',
      played ? `${played} played` : '',
      played ? includingDlc(this.dlcCount(game)) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
  protected readonly isDlc = isDlc;
  /** The card's art: the artwork you picked, else IGDB's cover. */
  protected readonly cardArt = cardArt;
  protected readonly copyOf = copyOf;
  protected copyLabel(copy: CopyType): string {
    return copyLabel(copy);
  }

  protected onCard(id: number): void {
    if (this.selecting()) this.cart.toggle(id);
    else this.browseFrom(id);
  }

  /** While selecting a card isn't a link, so the keyboard's press is ours to handle. */
  protected onCardKey(event: KeyboardEvent, id: number): void {
    if (!this.selecting() || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    this.cart.toggle(id);
  }

  /** Tapping a game hands over the tab's games as shown, so its page swipes through them. */
  protected browseFrom(id: number): void {
    const order = browseOrder(this.yearGroups(), this.shown(), (key) => this.isCollapsed(key));
    this.browse.start(order, id, this.router.url);
  }

  protected isCollapsed(key: string): boolean {
    return this.collapsed().has(`${this.tab()}:${key}`);
  }

  protected toggleGroup(key: string): void {
    const id = `${this.tab()}:${key}`;
    if (collapsedGroups.has(id)) collapsedGroups.delete(id);
    else collapsedGroups.add(id);
    this.collapsed.set(new Set(collapsedGroups));
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    currentQuery = query;
  }

  protected setFilter(tab: Tab): void {
    this.chosenTab.set(tab);
    rememberLibraryTab(tab);
  }

  protected setSort(event: Event): void {
    const sort = (event.target as HTMLSelectElement).value as Sort;
    const tab = this.filter();
    if (this.saleActive()) {
      this.saleSortByTab.update((sorts) => ({ ...sorts, [tab]: sort }));
      remember(`${SORT_KEY}.${tab}.sale`, sort);
      return;
    }
    this.sortByTab.update((sorts) => ({ ...sorts, [tab]: sort }));
    remember(`${SORT_KEY}.${tab}`, sort);
  }

  /** Off → flipped → (Wishlist by release date) nearest first → off. */
  protected toggleReversed(): void {
    const tab = this.filter();
    const next = nextOrder(this.orderState(), this.nearestApplies());
    this.orderTabs.update((tabs) => new Map(tabs).set(tab, next));
    remember(
      `${SORT_KEY}.${tab}.reversed`,
      next === 'nearest' ? '2' : next === 'reversed' ? '1' : '0',
    );
  }
}
