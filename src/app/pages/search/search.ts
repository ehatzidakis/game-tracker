import { Component, ElementRef, computed, inject, signal } from '@angular/core';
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
  LucideLoaderCircle,
  LucideSearch,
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
  type CompanySummary,
  type DiscoverKind,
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
import { PREVIEW, SEARCH_CACHE, SEARCH_KINDS, SearchState, type SearchKind } from './search-state';
import { allStatus, moreStatus } from './search-status';

const MIN_LENGTH = 2;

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
    LucideChevronRight,
    LucideSearch,
    LucideCirclePlus,
    LucideCircleX,
    LucideLoaderCircle,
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
  /** All, Games, Events or Companies: the segmented control, remembered on this device. */
  protected readonly kind = this.state.kind;
  protected readonly kinds = SEARCH_KINDS;
  protected readonly preview = PREVIEW;
  protected readonly placeholder = computed(
    () => SEARCH_KINDS.find((k) => k.kind === this.kind())!.placeholder,
  );
  /** Whether a kind's results (or its part of the screen before you type) are showing. */
  protected shows(kind: Exclude<SearchKind, 'all'>): boolean {
    return this.kind() === 'all' || this.kind() === kind;
  }

  // IGDB allows about 4 requests a second, so wait for a pause in typing.
  private readonly searchTerm = debounced(
    computed(() => this.term().trim()),
    300,
  );
  protected readonly tooShort = computed(() => this.searchTerm().length < MIN_LENGTH);

  // Results come in this order: games, then gaming events, then companies. All shows a few of
  // each (PREVIEW); one kind alone shows 30 at a time. All and a kind alone share their cache, so
  // See all asks IGDB for nothing new.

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
    enabled: !this.tooShort() && this.shows('events'),
    ...SEARCH_CACHE,
    // One retry, so a failure shows in seconds rather than after three.
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundEvents = computed(() => this.eventPages.data()?.pages.flat() ?? []);

  /**
   * Developers and publishers whose name has what you typed, the best-known first: up to 500 in
   * one request (IGDB doesn't order them, so they're ranked together), shown 30 at a time.
   */
  protected readonly companySearch = injectQuery(() => ({
    queryKey: ['igdb-company-search', this.searchTerm()],
    queryFn: () => this.igdb.searchCompanies(this.searchTerm()),
    enabled: !this.tooShort() && this.shows('companies'),
    ...SEARCH_CACHE,
    // One retry, so a failure shows in seconds rather than after three.
    retry: 1,
    placeholderData: keepPreviousData,
  }));
  protected readonly foundCompanies = computed(() => this.companySearch.data() ?? []);
  protected readonly shownCompanies = computed(() =>
    this.foundCompanies().slice(0, this.state.shown('companies')),
  );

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
      this.kindStatus(this.eventPages, this.foundEvents().length),
      this.kindStatus(this.companySearch, this.foundCompanies().length),
    ]),
  );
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

  protected showMoreCompanies(): void {
    this.state.showMore('companies');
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
