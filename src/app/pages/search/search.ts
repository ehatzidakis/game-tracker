import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  injectInfiniteQuery,
  injectQuery,
  keepPreviousData,
  QueryClient,
} from '@tanstack/angular-query-experimental';
import {
  LucideBuilding2,
  LucideChevronDown,
  LucideChevronRight,
  LucideCirclePlus,
  LucideCircleX,
  LucideCog,
  LucideEllipsis,
  LucideGamepad2,
  LucideLayers,
  LucideLibrary,
  LucideLoaderCircle,
  LucideSearch,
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
  coverUrl,
  DISCOVER_STRIP,
  FIRST_GAME_PAGE,
  IgdbService,
  SEARCH_PAGE,
  logoUrl,
  type CharacterSummary,
  type CollectionSummary,
  type CompanySummary,
  type EngineSummary,
  type DiscoverKind,
  type EventSummary,
  type GamePage,
  type GamePageParam,
  type GameSearchResult,
  type PlatformSummary,
} from '../../core/igdb';
import { platformIgdbId, platformLabel } from '../../../../api/_lib/platforms.js';
import { LibraryService } from '../../core/library.service';
import { NamesService } from '../../core/names';
import { ToastService } from '../../core/toast.service';
import { ChoiceSheet } from '../../shared/choice-sheet';
import { PinnedTop } from '../../shared/pinned-top';
import { TabTitle } from '../../shared/tab-title';
import { SheetPicker } from '../../shared/sheet-picker';
import {
  MORE_KINDS,
  PREVIEW,
  SEARCH_CACHE,
  SEARCH_KINDS,
  SearchState,
  type ListKind,
  type SearchKind,
} from './search-state';
import { allStatus, moreStatus } from './search-status';

const MIN_LENGTH = 2;

/** A platform, character or engine as a Search row. */
interface OtherRow {
  id: number;
  name: string;
  line: string;
  /** The picture: a logo is shown whole on white, a mug shot cropped. */
  image: { url: string; fit: 'logo' | 'mug' } | null;
  link: (string | number)[];
}

interface OtherList {
  kind: 'platforms' | 'characters' | 'engines';
  label: string;
  query: { isPending: () => boolean; isError: () => boolean; isPlaceholderData: () => boolean };
  rows: OtherRow[];
  none: string;
}

function platformRow(p: PlatformSummary): OtherRow {
  return {
    id: p.id,
    name: p.name,
    line: p.line,
    image: p.logoId ? { url: logoUrl(p.logoId), fit: 'logo' } : null,
    link: ['/platform', p.id],
  };
}

function characterRow(c: CharacterSummary): OtherRow {
  return {
    id: c.id,
    name: c.name,
    line: `${c.count} ${c.count === 1 ? 'game' : 'games'}`,
    image: c.imageId ? { url: coverUrl(c.imageId, 'cover_small'), fit: 'mug' } : null,
    link: ['/character', c.id],
  };
}

function engineRow(e: EngineSummary): OtherRow {
  return {
    id: e.id,
    name: e.name,
    line: e.companies.join(', '),
    image: e.logoId ? { url: logoUrl(e.logoId), fit: 'logo' } : null,
    link: ['/engine', e.id],
  };
}

const EVENT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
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
    LucideChevronDown,
    LucideChevronRight,
    LucideSearch,
    LucideCirclePlus,
    LucideCircleX,
    LucideCog,
    LucideEllipsis,
    LucideGamepad2,
    LucideLayers,
    LucideLibrary,
    LucideLoaderCircle,
    LucideUserRound,
    SheetPicker,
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
  /** The segmented control's kind, or one picked under More; remembered on this device. */
  protected readonly kind = this.state.kind;
  protected readonly kinds = SEARCH_KINDS;
  protected readonly moreKinds = MORE_KINDS;
  protected readonly preview = PREVIEW;
  protected readonly placeholder = computed(
    () => [...SEARCH_KINDS, ...MORE_KINDS].find((k) => k.kind === this.kind())?.placeholder ?? '',
  );
  /** A kind under More is picked: the More button is blue and no segment is selected. */
  protected readonly isMore = computed(() => MORE_KINDS.some((k) => k.kind === this.kind()));
  /** The picked More kind's name, shown on its pill ("Series"). */
  protected readonly moreLabel = computed(
    () => MORE_KINDS.find((k) => k.kind === this.kind())?.label ?? '',
  );
  /** Whether a kind's results (or its part of the screen before you type) are showing. More
   * kinds show only when picked; All shows the main ones. */
  protected shows(kind: Exclude<SearchKind, 'all'>): boolean {
    return (
      this.kind() === kind || (this.kind() === 'all' && !MORE_KINDS.some((k) => k.kind === kind))
    );
  }

  // IGDB allows about 4 requests a second, so wait for a pause in typing.
  private readonly searchTerm = debounced(
    computed(() => this.term().trim()),
    300,
  );
  protected readonly tooShort = computed(() => this.searchTerm().length < MIN_LENGTH);

  // Results come in this order: games, events, companies, franchises. All shows a few of each
  // (PREVIEW): games from their two searches, the rest from one IGDB multiquery (namedSearch), which
  // fills each kind's own cache, so See all asks IGDB for nothing new. One kind alone shows 30 at a
  // time and asks only for itself. 3 requests per pause in typing on All (IGDB allows 4 a second).
  private readonly queryClient = inject(QueryClient);

  /** All: events, companies and franchises in one request, filling each kind's own cache. */
  private readonly namedSearch = injectQuery(() => ({
    queryKey: ['igdb-named-search', this.searchTerm()],
    queryFn: async () => {
      const term = this.searchTerm();
      const found = await this.igdb.searchNamed(term);
      this.queryClient.setQueryData(['igdb-event-search', term], {
        pages: [found.events],
        pageParams: [0],
      });
      this.queryClient.setQueryData(['igdb-company-search', term], found.companies);
      this.queryClient.setQueryData(['igdb-franchise-search', term], found.franchises);
      return found;
    },
    enabled: !this.tooShort() && this.kind() === 'all',
    ...SEARCH_CACHE,
    retry: 1,
    placeholderData: keepPreviousData,
  }));

  /** Games, 30 at a time: IGDB's text search and a name search, ranked (nextGamePage). */
  protected readonly gamePages = injectInfiniteQuery(() => ({
    queryKey: ['igdb-search-games', this.searchTerm()],
    queryFn: ({ pageParam }: { pageParam: GamePageParam }) =>
      this.igdb.searchGames(this.searchTerm(), pageParam),
    initialPageParam: FIRST_GAME_PAGE,
    getNextPageParam: (last: GamePage) => last.next ?? undefined,
    enabled: !this.tooShort() && this.shows('games'),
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
    this.kind() === 'all'
      ? (this.namedSearch.data()?.events ?? [])
      : (this.eventPages.data()?.pages.flat() ?? []),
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
  protected readonly foundCompanies = computed(() =>
    this.kind() === 'all'
      ? (this.namedSearch.data()?.companies ?? [])
      : (this.companySearch.data() ?? []),
  );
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
  protected readonly foundFranchises = computed(() =>
    this.kind() === 'all'
      ? (this.namedSearch.data()?.franchises ?? [])
      : (this.franchiseSearch.data() ?? []),
  );
  protected readonly foundSeries = computed(() => this.seriesSearch.data() ?? []);
  /** The franchise or series rows: a few on All, else 30 at a time. */
  protected readonly listedCollections = computed((): CollectionSummary[] => {
    if (this.kind() === 'all') return this.foundFranchises().slice(0, PREVIEW.franchises);
    if (this.kind() === 'franchises')
      return this.foundFranchises().slice(0, this.state.shown('franchises'));
    if (this.kind() === 'series') return this.foundSeries().slice(0, this.state.shown('series'));
    return [];
  });
  /** All loaded rows of the franchise or series kind shown alone (for Show 30 more). */
  protected readonly foundCollections = computed(() =>
    this.kind() === 'series' ? this.foundSeries() : this.foundFranchises(),
  );
  protected readonly moreFranchises = computed(
    () => this.foundFranchises().length > PREVIEW.franchises,
  );

  /** Platforms, characters and engines (under More), each searched only when picked. */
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
  /** The picked one of those three, as rows of one shape: the query, every loaded row, and the kind. */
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
      default:
        return null;
    }
  });
  /** Its rows shown so far, 30 at a time. */
  protected readonly otherRows = computed(() => {
    const other = this.other();
    return other ? other.rows.slice(0, this.state.shown(other.kind)) : [];
  });

  /** All: a kind's first few rows; See all when it has more than that. */
  protected readonly previewGames = computed(() => this.foundGames().slice(0, PREVIEW.games));
  protected readonly previewEvents = computed(() => this.foundEvents().slice(0, PREVIEW.events));
  protected readonly previewCompanies = computed(() =>
    this.foundCompanies().slice(0, PREVIEW.companies),
  );
  protected readonly moreGames = computed(
    () => this.foundGames().length > PREVIEW.games || this.gamePages.hasNextPage(),
  );
  protected readonly moreEvents = computed(
    () => this.foundEvents().length > PREVIEW.events || this.eventPages.hasNextPage(),
  );
  protected readonly moreCompanies = computed(
    () => this.foundCompanies().length > PREVIEW.companies,
  );
  /** The rows each kind lists: a few on All, every loaded one on its own. */
  protected readonly listedGames = computed(() =>
    this.kind() === 'all' ? this.previewGames() : this.foundGames(),
  );
  protected readonly listedEvents = computed(() =>
    this.kind() === 'all' ? this.previewEvents() : this.foundEvents(),
  );
  protected readonly listedCompanies = computed(() =>
    this.kind() === 'all' ? this.previewCompanies() : this.shownCompanies(),
  );
  /** What All says when it has no rows: searching, failed or nothing found (search-status.ts). */
  protected readonly allState = computed(() =>
    allStatus([
      this.kindStatus(this.gamePages, this.foundGames().length),
      this.kindStatus(
        this.namedSearch,
        this.foundEvents().length + this.foundCompanies().length + this.foundFranchises().length,
      ),
    ]),
  );
  /** The query behind the kind shown alone, and how many it found (its status line). */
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
      case 'platforms':
      case 'characters':
      case 'engines': {
        const other = this.other()!;
        return { query: other.query, found: other.rows.length, none: other.none };
      }
      default:
        return null;
    }
  });
  private kindStatus(query: { isPending: () => boolean; isError: () => boolean }, found: number) {
    return { pending: query.isPending(), error: query.isError(), found };
  }
  protected readonly moreStatus = moreStatus;

  protected setKind(kind: SearchKind): void {
    this.state.setKind(kind);
  }

  /** All → one kind, from the top. */
  protected seeAll(kind: Exclude<SearchKind, 'all'>): void {
    this.state.setKind(kind);
    (this.host.nativeElement as HTMLElement).closest('main')?.scrollTo({ top: 0 });
  }

  protected readonly moreCount = SEARCH_PAGE;

  protected showMore(kind: ListKind): void {
    this.state.showMore(kind);
  }

  /** The More button's menu: picking a kind under it. */
  protected pickMore(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as SearchKind;
    if (MORE_KINDS.some((k) => k.kind === value)) this.state.setKind(value);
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
    enabled: this.tooShort() && this.shows('events'),
    staleTime: 60 * 60_000,
  }));
  protected readonly upcomingEvents = computed(() => this.upcomingQuery.data() ?? []);

  protected readonly eventDocId = igdbEventDocId;
  /** "3 Sep 2026" */
  protected eventDate(event: EventSummary): string {
    return EVENT_DATE.format(event.startsAt);
  }
  /** "Mon 30 Nov · in 18 days" for an event that's coming up. */
  protected eventWhen(event: EventSummary): string {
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
      enabled: this.tooShort() && this.shows('games'),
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
    // DLC goes straight to the wishlist; mark it owned on its page or its main game's page.
    const choice = game.dlcOf
      ? { status: 'wishlist' as const, completion: null }
      : await this.sheet.addTo(game.name, game.upcoming ? 'wishlist' : 'backlog');
    if (!choice) return;

    this.adding.update((ids) => new Set(ids).add(game.id));
    try {
      const details = await this.igdb.game(game.id);
      if (!details) throw new Error(`IGDB has no game ${game.id}`);
      this.library.add(details, choice.status, choice.completion, game.dlcOf);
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
