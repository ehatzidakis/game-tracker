import {
  afterRenderEffect,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  injectInfiniteQuery,
  injectQuery,
  keepPreviousData,
} from '@tanstack/angular-query-experimental';
import {
  LucideBuilding2,
  LucideChevronRight,
  LucideCirclePlus,
  LucideCircleX,
  LucideCog,
  LucideGamepad2,
  LucideHash,
  LucideLayers,
  LucideLibrary,
  LucideLoaderCircle,
  LucidePalette,
  LucideSearch,
  LucideShapes,
  LucideUserRound,
} from '@lucide/angular';
import { countryName } from '../../core/countries';
import { Cover } from '../../shared/cover';
import { EventArt } from '../../shared/event-art';
import { igdbEventDocId } from '../../../../api/_lib/igdb-events.js';
import { daysBetween } from '../../../../api/_lib/release.js';
import { EventsService } from '../../core/events.service';
import { localDate } from '../calendar/calendar-groups';
import { debounced } from '../../core/debounced';
import { today } from '../../core/dates';
import { DISCOVER, trackedLabel, whenText } from './discover-lists';
import {
  alsoFound,
  coverUrl,
  DISCOVER_STRIP,
  filterTags,
  FIRST_GAME_PAGE,
  IgdbService,
  SEARCH_PAGE,
  logoUrl,
  type CollectionSummary,
  type CompanySummary,
  type EventSummary,
  type GamePage,
  type GamePageParam,
  type GameSearchResult,
} from '../../core/igdb';
import { platformIgdbId, platformLabel } from '../../../../api/_lib/platforms.js';
import { LibraryService } from '../../core/library.service';
import { NamesService } from '../../core/names';
import { ToastService } from '../../core/toast.service';
import { ChoiceSheet } from '../../shared/choice-sheet';
import { PinnedTop } from '../../shared/pinned-top';
import { TabTitle } from '../../shared/tab-title';
import { reducedMotion } from '../../shared/swipe';
import {
  SEARCH_CACHE,
  SEARCH_KINDS,
  SearchState,
  type ListKind,
  type SearchKind,
} from './search-state';
import { moreStatus } from './search-status';
import { chooseList } from './search-add';
import {
  alsoFoundText,
  characterRow,
  datedFirst,
  engineRow,
  eventDateLine,
  libraryRow,
  platformRow,
  tagRow,
  type LibraryKind,
  type OtherKind,
  type OtherRow,
  type RowKind,
} from './search-rows';

const MIN_LENGTH = 2;
const DAY = 24 * 60 * 60_000;

/** A tab's list before you type (start lists): from your library, the price table, or IGDB's. */
interface StartList {
  kind: RowKind;
  title: string;
  rows: OtherRow[];
  footer: string | null;
  loading: boolean;
}

/** The start list's title for the kinds that come from your library. */
const LIBRARY_TITLES: Record<LibraryKind, string> = {
  companies: 'Your companies',
  franchises: 'Your franchises',
  series: 'Your series',
  engines: 'Your engines',
  keywords: 'In your library',
  characters: 'Your characters',
};

interface OtherList {
  kind: OtherKind;
  label: string;
  query: { isPending: () => boolean; isError: () => boolean; isPlaceholderData: () => boolean };
  rows: OtherRow[];
  none: string;
}

const EVENT_DAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

@Component({
  selector: 'app-search',
  imports: [
    NgTemplateOutlet,
    TabTitle,
    PinnedTop,
    RouterLink,
    Cover,
    EventArt,
    LucideBuilding2,
    LucideChevronRight,
    LucideSearch,
    LucideCirclePlus,
    LucideCircleX,
    LucideCog,
    LucideGamepad2,
    LucideHash,
    LucideLayers,
    LucideLibrary,
    LucideLoaderCircle,
    LucidePalette,
    LucideShapes,
    LucideUserRound,
  ],
  templateUrl: './search.html',
})
export class SearchPage {
  private readonly igdb = inject(IgdbService);
  private readonly sheet = inject(ChoiceSheet);
  private readonly toast = inject(ToastService);
  protected readonly library = inject(LibraryService);
  /** Settings → Game names: hidden, the strips' dates move onto the covers. */
  protected readonly names = inject(NamesService);
  protected readonly events = inject(EventsService);

  private readonly state = inject(SearchState);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** On Games every time Search opens; Back from one of its results keeps the list you were on. */
  private readonly opened = this.state.open(
    inject(Router).currentNavigation()?.trigger === 'popstate',
  );

  /**
   * Another screen sent words to search (the Calendar's "Search all games for '…'", ?q=). Read
   * before anything starts searching, then dropped from the address, so Back to Search later
   * finds what you typed since rather than the link's words.
   */
  private readonly fromLink = (() => {
    const q = inject(ActivatedRoute).snapshot.queryParamMap.get('q');
    if (q === null) return;
    this.state.openWith(q);
    void inject(Router).navigate([], {
      queryParams: { q: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  })();

  /** What you typed, kept while the app is open (SearchState). */
  protected readonly term = this.state.term;
  /** The kind picked in the row under the field; Games each time Search opens. */
  protected readonly kind = this.state.kind;
  protected readonly kinds = SEARCH_KINDS;
  protected readonly placeholder = computed(
    () => SEARCH_KINDS.find((k) => k.kind === this.kind())?.placeholder ?? '',
  );
  /** Searching: the kinds and Cancel show, and the title is away. */
  protected readonly active = this.state.active;
  private readonly kindRow = viewChild.required<ElementRef<HTMLElement>>('kindRow');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');
  // IGDB allows about 4 requests a second, so wait for a pause in typing.
  private readonly searchTerm = debounced(
    computed(() => this.term().trim()),
    300,
  );
  /** Nothing to search for: at once when the words go, rather than after the pause. */
  protected readonly tooShort = computed(
    () => Math.min(this.term().trim().length, this.searchTerm().length) < MIN_LENGTH,
  );

  // Each kind asks IGDB only for itself, while it's the one picked, and shows 30 rows at a time.

  /** Games, 30 at a time: IGDB's text search and a name search, ranked (nextGamePage). */
  protected readonly gamePages = injectInfiniteQuery(() => ({
    queryKey: ['igdb-search-games', this.searchTerm()],
    queryFn: ({ pageParam }: { pageParam: GamePageParam }) =>
      this.igdb.searchGames(this.searchTerm(), pageParam),
    initialPageParam: FIRST_GAME_PAGE,
    getNextPageParam: (last: GamePage) => last.next ?? undefined,
    enabled: !this.tooShort() && this.kind() === 'games',
    ...SEARCH_CACHE,
    // One retry, so a failure shows in seconds rather than after three.
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundGames = computed(
    () => this.gamePages.data()?.pages.flatMap((p) => p.games) ?? [],
  );

  /** Gaming events on IGDB whose name has what you typed, newest first, 30 at a time. */
  protected readonly eventPages = injectInfiniteQuery(() => ({
    queryKey: ['igdb-event-search', this.searchTerm()],
    queryFn: ({ pageParam }: { pageParam: number }) =>
      this.igdb.searchEvents(this.searchTerm(), pageParam),
    initialPageParam: 0,
    // A short page is the last one.
    getNextPageParam: (last: EventSummary[], pages: EventSummary[][]) =>
      last.length < SEARCH_PAGE ? undefined : pages.length * SEARCH_PAGE,
    enabled: !this.tooShort() && this.kind() === 'events',
    ...SEARCH_CACHE,
    // One retry, so a failure shows in seconds rather than after three.
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundEvents = computed(() =>
    datedFirst(this.eventPages.data()?.pages.flat() ?? []),
  );

  /**
   * Developers and publishers whose name has what you typed, the best-known first: up to 500 in
   * one request (IGDB doesn't order them, so they're ranked together), shown 30 at a time.
   */
  protected readonly companySearch = injectQuery(() => ({
    queryKey: ['igdb-company-search', this.searchTerm()],
    queryFn: () => this.igdb.searchCompanies(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'companies',
    ...SEARCH_CACHE,
    // One retry, so a failure shows in seconds rather than after three.
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundCompanies = computed(() => this.companySearch.data() ?? []);
  protected readonly shownCompanies = computed(() =>
    this.foundCompanies().slice(0, this.state.shown('companies')),
  );

  /** Franchises and series whose name has what you typed, ranked; up to 500, 30 at a time. */
  protected readonly franchiseSearch = injectQuery(() => ({
    queryKey: ['igdb-franchise-search', this.searchTerm()],
    queryFn: () => this.igdb.searchCollections('franchise', this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'franchises',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly seriesSearch = injectQuery(() => ({
    queryKey: ['igdb-series-search', this.searchTerm()],
    queryFn: () => this.igdb.searchCollections('series', this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'series',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundFranchises = computed(() => this.franchiseSearch.data() ?? []);
  protected readonly foundSeries = computed(() => this.seriesSearch.data() ?? []);
  /** The franchise or series rows, 30 at a time. */
  protected readonly listedCollections = computed((): CollectionSummary[] => {
    if (this.kind() === 'franchises')
      return this.foundFranchises().slice(0, this.state.shown('franchises'));
    if (this.kind() === 'series') return this.foundSeries().slice(0, this.state.shown('series'));
    return [];
  });
  /** All loaded rows of the franchise or series kind (for Show 30 more). */
  protected readonly foundCollections = computed(() =>
    this.kind() === 'series' ? this.foundSeries() : this.foundFranchises(),
  );
  /** Platforms, characters, engines and keywords, each searched only when picked. */
  protected readonly platformSearch = injectQuery(() => ({
    queryKey: ['igdb-platform-search', this.searchTerm()],
    queryFn: () => this.igdb.searchPlatforms(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'platforms',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly characterSearch = injectQuery(() => ({
    queryKey: ['igdb-character-search', this.searchTerm()],
    queryFn: () => this.igdb.searchCharacters(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'characters',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly engineSearch = injectQuery(() => ({
    queryKey: ['igdb-engine-search', this.searchTerm()],
    queryFn: () => this.igdb.searchEngines(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'engines',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly keywordSearch = injectQuery(() => ({
    queryKey: ['igdb-keyword-search', this.searchTerm()],
    queryFn: () => this.igdb.searchKeywords(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'keywords',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  /** IGDB's genres and themes (about two dozen each): fetched once a day, filtered here as you type. */
  protected readonly genreList = injectQuery(() => ({
    queryKey: ['igdb-tags', 'genre'],
    queryFn: () => this.igdb.tags('genre'),
    enabled: this.kind() === 'genres',
    staleTime: DAY,
    gcTime: DAY,
    retry: 1,
  }));
  protected readonly themeList = injectQuery(() => ({
    queryKey: ['igdb-tags', 'theme'],
    queryFn: () => this.igdb.tags('theme'),
    enabled: this.kind() === 'themes',
    staleTime: DAY,
    gcTime: DAY,
    retry: 1,
  }));
  /** The picked one of those, as rows of one shape: the query, every loaded row, and the kind. */
  protected readonly other = computed((): OtherList | null => {
    switch (this.kind()) {
      case 'platforms':
        return {
          kind: 'platforms',
          label: 'Platforms',
          query: this.platformSearch,
          rows: (this.platformSearch.data() ?? []).map(platformRow),
          none: 'No platforms found.',
        };
      case 'characters':
        return {
          kind: 'characters',
          label: 'Characters',
          query: this.characterSearch,
          rows: (this.characterSearch.data() ?? []).map(characterRow),
          none: 'No characters found.',
        };
      case 'engines':
        return {
          kind: 'engines',
          label: 'Engines',
          query: this.engineSearch,
          rows: (this.engineSearch.data() ?? []).map(engineRow),
          none: 'No engines found.',
        };
      case 'genres':
        return {
          kind: 'genres',
          label: 'Genres',
          query: this.genreList,
          rows: filterTags(this.searchTerm(), this.genreList.data() ?? []).map((t) =>
            tagRow('genres', t),
          ),
          none: 'No genres found.',
        };
      case 'themes':
        return {
          kind: 'themes',
          label: 'Themes',
          query: this.themeList,
          rows: filterTags(this.searchTerm(), this.themeList.data() ?? []).map((t) =>
            tagRow('themes', t),
          ),
          none: 'No themes found.',
        };
      case 'keywords':
        return {
          kind: 'keywords',
          label: 'Keywords',
          query: this.keywordSearch,
          rows: (this.keywordSearch.data() ?? []).map((t) => tagRow('keywords', t)),
          none: 'No keywords found.',
        };
      default:
        return null;
    }
  });
  /** Its rows shown so far, 30 at a time. */
  protected readonly otherRows = computed(() => {
    const other = this.other();
    return other ? other.rows.slice(0, this.state.shown(other.kind)) : [];
  });

  /**
   * Games: the other kinds that match what you typed ("Also found in"), each counted as its tab
   * lists them. One more request per pause in typing (3 with the games' two), which also brings
   * the genre and theme lists to count. Hidden while it loads or if it fails.
   */
  private readonly alsoFoundQuery = injectQuery(() => ({
    queryKey: ['igdb-also-found', this.searchTerm()],
    queryFn: () => this.igdb.alsoFoundAnswer(this.searchTerm()),
    enabled: !this.tooShort() && this.kind() === 'games',
    ...SEARCH_CACHE,
    retry: 1,
  }));
  protected readonly alsoFoundLinks = computed(() => {
    const answer = this.alsoFoundQuery.data();
    if (!answer || this.alsoFoundQuery.isError()) return [];
    return alsoFound(answer, this.searchTerm()).map((found) => ({
      kind: found.kind,
      text: alsoFoundText(found),
    }));
  });

  /**
   * Before you type: Companies, Franchises, Series, Engines, Keywords and Characters list your
   * library's (one request for all six, kept for a day), Platforms the consoles with prices, Genres
   * and Themes all of IGDB's. An empty library keeps the muted line.
   */
  private readonly libraryIds = computed(() =>
    [...this.library.byId().keys()].sort((a, b) => a - b),
  );
  private readonly libraryListsQuery = injectQuery(() => ({
    queryKey: ['igdb-library-lists', this.libraryIds()],
    queryFn: () => this.igdb.libraryLists(this.libraryIds()),
    enabled: this.tooShort() && this.libraryIds().length > 0 && this.kind() in LIBRARY_TITLES,
    staleTime: DAY,
    gcTime: DAY,
    retry: 1,
    // Adding a game changes the ids: keep the old lists until the new ones come.
    placeholderData: keepPreviousData,
  }));
  private readonly pricedQuery = injectQuery(() => ({
    queryKey: ['igdb-priced-platforms'],
    queryFn: () => this.igdb.pricedPlatforms(),
    enabled: this.tooShort() && this.kind() === 'platforms',
    staleTime: DAY,
    gcTime: DAY,
    retry: 1,
  }));
  protected readonly startList = computed((): StartList | null => {
    const kind = this.kind();
    if (kind in LIBRARY_TITLES) {
      const k = kind as LibraryKind;
      const lists = this.libraryListsQuery.data();
      return {
        kind: k,
        title: LIBRARY_TITLES[k],
        rows: (lists?.[k] ?? []).map((item) => libraryRow(k, item)),
        footer: 'From the games in your library.',
        loading: this.libraryIds().length > 0 && this.libraryListsQuery.isPending(),
      };
    }
    if (kind === 'platforms')
      return {
        kind,
        title: 'Prices in Europe',
        rows: (this.pricedQuery.data() ?? []).map(platformRow),
        footer: null,
        loading: this.pricedQuery.isPending(),
      };
    if (kind === 'genres' || kind === 'themes') {
      const query = kind === 'genres' ? this.genreList : this.themeList;
      return {
        kind,
        title: kind === 'genres' ? 'Genres' : 'Themes',
        rows: filterTags('', query.data() ?? []).map((t) => tagRow(kind, t)),
        footer: null,
        loading: query.isPending(),
      };
    }
    return null;
  });

  /** The query behind the kind shown, and how many it found (its status line). */
  protected readonly single = computed(() => {
    switch (this.kind()) {
      case 'games':
        return { query: this.gamePages, found: this.foundGames().length, none: 'No games found.' };
      case 'events':
        return {
          query: this.eventPages,
          found: this.foundEvents().length,
          none: 'No events found.',
        };
      case 'companies':
        return {
          query: this.companySearch,
          found: this.foundCompanies().length,
          none: 'No companies found.',
        };
      case 'franchises':
        return {
          query: this.franchiseSearch,
          found: this.foundFranchises().length,
          none: 'No franchises found.',
        };
      case 'series':
        return {
          query: this.seriesSearch,
          found: this.foundSeries().length,
          none: 'No series found.',
        };
      default: {
        const other = this.other()!;
        return { query: other.query, found: other.rows.length, none: other.none };
      }
    }
  });
  protected readonly moreStatus = moreStatus;

  constructor() {
    // The picked kind stays in view in its row: picked there, by "Also found in", or on Back.
    let first = true;
    afterRenderEffect(() => {
      this.kind();
      const row = this.kindRow().nativeElement;
      const picked = row.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!picked) return;
      const left = picked.offsetLeft - (row.clientWidth - picked.offsetWidth) / 2;
      row.scrollTo?.({ left, behavior: first || reducedMotion() ? 'auto' : 'smooth' });
      first = false;
    });
  }

  protected setKind(kind: SearchKind): void {
    this.state.setKind(kind);
  }

  protected begin(): void {
    this.state.begin();
  }

  /** Back to rest: the title and the strips, from the top, with the keyboard down. */
  protected cancel(): void {
    this.state.cancel();
    this.field().nativeElement.blur();
    (this.host.nativeElement as HTMLElement).closest('main')?.scrollTo({ top: 0 });
  }

  /** Another kind with the same words, from the top ("Also found in"). */
  protected openKind(kind: SearchKind): void {
    this.state.setKind(kind);
    (this.host.nativeElement as HTMLElement).closest('main')?.scrollTo({ top: 0 });
  }

  protected readonly moreCount = SEARCH_PAGE;

  protected showMore(kind: ListKind): void {
    this.state.showMore(kind);
  }

  /** "Franchise · 214 games" */
  protected collectionLine(c: CollectionSummary): string {
    return `${c.kind === 'series' ? 'Series' : 'Franchise'} · ${c.count} ${c.count === 1 ? 'game' : 'games'}`;
  }

  protected setTerm(term: string): void {
    this.state.setTerm(term);
  }

  protected readonly logoUrl = logoUrl;
  /** "Japan · Developer and publisher" */
  protected companyLine(company: CompanySummary): string {
    return [countryName(company.country), company.role].filter(Boolean).join(' · ');
  }

  /** Events coming up on IGDB, as a strip before you type. */
  private readonly upcomingQuery = injectQuery(() => ({
    queryKey: ['igdb-events-upcoming'],
    queryFn: () => this.igdb.upcomingEvents(),
    enabled: this.tooShort() && this.kind() === 'events',
    staleTime: 60 * 60_000,
  }));
  protected readonly upcomingEvents = computed(() => this.upcomingQuery.data() ?? []);

  protected readonly eventDocId = igdbEventDocId;
  /** "3 Sep 2026", or "No date". */
  protected readonly eventDate = eventDateLine;
  /** "Mon 30 Nov · in 18 days" for an event that's coming up. */
  protected eventWhen(event: EventSummary): string {
    if (event.startsAt === null) return 'No date';
    const days = daysBetween(today(), localDate(event.startsAt));
    const left = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`;
    return `${EVENT_DAY.format(event.startsAt).replace(',', '')} · ${left}`;
  }

  /** IDs of events being added (fetching their details from IGDB). */
  protected readonly addingEvents = signal<ReadonlySet<number>>(new Set());

  protected async addEvent(event: EventSummary): Promise<void> {
    this.addingEvents.update((ids) => new Set(ids).add(event.id));
    try {
      const details = await this.igdb.event(event.id);
      if (!details) throw new Error(`IGDB has no event ${event.id}`);
      this.events.addFromIgdb(details);
    } catch (error) {
      this.toast.error(`Couldn't add ${event.name}. Check your connection and try again.`, error);
    } finally {
      this.addingEvents.update((ids) => {
        const next = new Set(ids);
        next.delete(event.id);
        return next;
      });
    }
  }

  /**
   * Strips of games to browse before you type, 10 each; "See all" opens one in full
   * (pages/discover). They refresh at most once an hour.
   */
  private readonly platform = computed(() => this.library.settings().defaultPlatform);
  protected readonly platformName = computed(() => platformLabel(this.platform()));
  private readonly discoverQueries = DISCOVER.map(({ kind }) =>
    injectQuery(() => ({
      queryKey: ['igdb-discover', kind, this.platform(), DISCOVER_STRIP],
      queryFn: () => this.igdb.discover(kind, platformIgdbId(this.platform())),
      enabled: this.tooShort() && this.kind() === 'games',
      staleTime: 60 * 60_000,
    })),
  );
  protected readonly discover = computed(() =>
    DISCOVER.map((section, i) => {
      const games = this.discoverQueries[i].data() ?? [];
      return {
        ...section,
        games,
        loading: this.discoverQueries[i].isPending(),
        // A full strip: there may be more.
        full: games.length >= DISCOVER_STRIP,
      };
    }),
  );

  protected readonly whenText = whenText;

  /** IDs of games being added (fetching their details from IGDB). */
  protected readonly adding = signal<ReadonlySet<number>>(new Set());

  protected readonly coverUrl = coverUrl;
  protected readonly trackedLabel = trackedLabel;

  protected onInput(event: Event): void {
    this.state.setTerm((event.target as HTMLInputElement).value);
  }

  protected async add(game: GameSearchResult): Promise<void> {
    const choice = await chooseList(this.sheet, game);
    if (!choice) return;

    this.adding.update((ids) => new Set(ids).add(game.id));
    try {
      const details = await this.igdb.game(game.id);
      if (!details) throw new Error(`IGDB has no game ${game.id}`);
      this.library.add(details, choice.status, choice.completion, choice.parent);
    } catch (error) {
      this.toast.error(`Couldn't add ${game.name}. Check your connection and try again.`, error);
    } finally {
      this.adding.update((ids) => {
        const next = new Set(ids);
        next.delete(game.id);
        return next;
      });
    }
  }
}
