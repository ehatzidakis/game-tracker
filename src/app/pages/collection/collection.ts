import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { injectInfiniteQuery, injectQuery } from '@tanstack/angular-query-experimental';
import {
  LucideChevronDown,
  LucideCog,
  LucideHash,
  LucideLayers,
  LucideLibrary,
  LucidePalette,
  LucideShapes,
  LucideUserRound,
} from '@lucide/angular';
import { remember, remembered } from '../../core/remembered';
import { SheetPicker } from '../../shared/sheet-picker';
import {
  coverUrl,
  ENGINE_PAGE,
  IgdbService,
  logoUrl,
  RATED_MIN,
  type CollectionGame,
  type ListOrder,
  type ListPage,
  type ListPageKind,
} from '../../core/igdb';
import { LibraryService } from '../../core/library.service';
import { PageTitle } from '../../core/page-title';
import { CardGrid } from '../../shared/card-grid';
import { ClampedText } from '../../shared/clamped-text';
import {
  BROWSE_ORDER_KEY,
  BROWSE_ORDERS,
  COLLECTION_FILTERS,
  COLLECTION_ORDER_KEY,
  COLLECTION_ORDERS,
  collectionCards,
  collectionInOrder,
  engineMode,
  isBrowse,
  listPageCopy,
  listSummary,
  pagedGamesKey,
  type CollectionOrder,
} from './collection-cards';

/**
 * A page of games (series/:id, franchise/:id, character/:id, engine/:id, genre/:id, theme/:id,
 * keyword/:id): its picture (a character's mug shot, an engine's logo, else the kind's icon), name,
 * how many games and how many you've played (Completed or Shelved), its description, and its games
 * as a grid of covers, newest first (or oldest first, kept on this device), with a Not played
 * filter. An engine with more than 500 games, and every genre, theme and keyword, gets them from
 * IGDB 100 at a time in the order picked; those three open best rated first (games with at least
 * 10 ratings), an order kept apart from the series pages'.
 */
@Component({
  selector: 'app-collection',
  imports: [
    CardGrid,
    ClampedText,
    LucideChevronDown,
    LucideCog,
    LucideHash,
    LucideLayers,
    LucideLibrary,
    LucidePalette,
    LucideShapes,
    LucideUserRound,
    SheetPicker,
  ],
  template: `
    @if (!validId()) {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">{{ copy().missing }}</p>
    } @else if (details.data(); as c) {
      <article>
        @if (c.imageId && c.image === 'mug') {
          <img
            [src]="coverUrl(c.imageId, 'cover_big')"
            alt=""
            class="size-20 rounded-[14px] bg-group object-cover"
          />
        } @else if (c.imageId && c.image === 'logo') {
          <!-- Logos are drawn on see-through backgrounds: whole, on a white tile. -->
          <div class="size-20 overflow-hidden rounded-[14px] bg-white p-2">
            <img [src]="logoUrl(c.imageId)" alt="" class="block size-full object-contain" />
          </div>
        } @else {
          <div class="grid size-20 place-items-center rounded-[14px] bg-group text-muted">
            @switch (kind()) {
              @case ('series') {
                <svg lucideLayers [size]="36" [strokeWidth]="1.75"></svg>
              }
              @case ('character') {
                <svg lucideUserRound [size]="36" [strokeWidth]="1.75"></svg>
              }
              @case ('engine') {
                <svg lucideCog [size]="36" [strokeWidth]="1.75"></svg>
              }
              @case ('genre') {
                <svg lucideShapes [size]="36" [strokeWidth]="1.75"></svg>
              }
              @case ('theme') {
                <svg lucidePalette [size]="36" [strokeWidth]="1.75"></svg>
              }
              @case ('keyword') {
                <svg lucideHash [size]="36" [strokeWidth]="1.75"></svg>
              }
              @default {
                <svg lucideLibrary [size]="36" [strokeWidth]="1.75"></svg>
              }
            }
          </div>
        }
        <h1 class="mt-4 text-[24px] leading-7.25 font-bold tracking-[0.005em] text-balance">
          {{ c.name }}
        </h1>
        <p class="num mt-1 text-[15px] leading-5 text-muted">{{ summary() }}</p>
        @if (c.makers.length) {
          <p class="mt-0.5 text-[15px] leading-5 text-muted">{{ c.makers.join(', ') }}</p>
        }
        @if (c.description) {
          <app-clamped-text class="mt-3" [text]="c.description" />
        }
        @if (order() === 'rated' && (cards().length || pages.isPending())) {
          <p class="mt-6 -mb-3 text-[15px] leading-5 text-muted">
            Games with at least {{ ratedMin }} ratings
          </p>
        }
        @if (cards().length) {
          <section aria-label="Games">
            <app-card-grid
              [cards]="cards()"
              [filters]="filters"
              allLabel="All games"
              [initial]="25"
              [resetKey]="key()"
              [hasMore]="paged() && pages.hasNextPage()"
              [loadingMore]="pages.isFetchingNextPage()"
              (needMore)="pages.fetchNextPage()"
            >
              <label
                class="relative flex h-8 shrink-0 items-center gap-1 rounded-full bg-group pr-3 pl-3.5 text-base text-accent active:bg-pressed"
              >
                <span class="sr-only">Order</span>
                <span aria-hidden="true">{{ orderShort() }}</span>
                <svg lucideChevronDown [size]="16" [strokeWidth]="2.5" aria-hidden="true"></svg>
                <!-- 16px or more so iOS doesn't zoom in when it opens. -->
                <select
                  sheetPicker
                  class="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full text-base opacity-0"
                  (change)="setOrder($event)"
                >
                  @for (o of orders(); track o.key) {
                    <option [value]="o.key" [selected]="o.key === order()">{{ o.title }}</option>
                  }
                </select>
              </label>
            </app-card-grid>
          </section>
        } @else if (paged() && pages.isError()) {
          <p class="grouped mt-6 px-4 py-3 text-[15px] leading-5 text-danger" role="alert">
            {{ copy().error }}
          </p>
        } @else if (paged() && pages.isPending()) {
          <div class="mt-6 grid grid-cols-5 gap-2">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="aspect-[3/4] animate-pulse rounded-md bg-group"></div>
            }
          </div>
        } @else if (order() === 'rated' && c.total > 0) {
          <!-- The order pill is in the grid: without games, offer the order that lists every one. -->
          <p class="mt-8 text-[15px] leading-5 text-muted">
            None of its games has {{ ratedMin }} ratings yet.
          </p>
          <button
            type="button"
            class="mt-1 text-[15px] leading-5 text-accent active:opacity-60"
            (click)="pickOrder('newest')"
          >
            Show newest first
          </button>
        } @else {
          <p class="mt-8 text-[15px] leading-5 text-muted">{{ copy().empty }}</p>
        }
      </article>
    } @else if (details.isError()) {
      <p class="grouped mt-6 px-4 py-3 text-[15px] leading-5 text-danger" role="alert">
        {{ copy().error }}
      </p>
    } @else if (details.isPending()) {
      <div class="size-20 animate-pulse rounded-[14px] bg-group"></div>
      <div class="mt-4 h-7 w-56 animate-pulse rounded-md bg-raised"></div>
    } @else {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">{{ copy().missing }}</p>
    }
  `,
})
export class CollectionPage {
  /** Route parameter: the IGDB collection (series), franchise, character or engine ID. */
  readonly id = input.required<string>();
  /** Route data: which kind this route shows. */
  readonly kind = input.required<ListPageKind>();

  private readonly igdb = inject(IgdbService);
  private readonly library = inject(LibraryService);

  private readonly numericId = computed(() => Number(this.id()));
  protected readonly validId = computed(
    () => Number.isInteger(this.numericId()) && this.numericId() > 0,
  );
  protected readonly key = computed(() => `${this.kind()}-${this.id()}`);
  protected readonly copy = computed(() => listPageCopy(this.kind()));
  protected readonly filters = COLLECTION_FILTERS;
  protected readonly ratedMin = RATED_MIN;
  private readonly browse = computed(() => isBrowse(this.kind()));
  /** Series, franchises, characters and engines share one order; genres, themes and keywords another. */
  private readonly listOrder = signal<CollectionOrder>(
    remembered(
      COLLECTION_ORDER_KEY,
      'newest',
      COLLECTION_ORDERS.map((o) => o.key),
    ),
  );
  private readonly browseOrder = signal<ListOrder>(
    remembered(
      BROWSE_ORDER_KEY,
      'rated',
      BROWSE_ORDERS.map((o) => o.key),
    ),
  );
  protected readonly orders = computed(() => (this.browse() ? BROWSE_ORDERS : COLLECTION_ORDERS));
  protected readonly order = computed((): ListOrder =>
    this.browse() ? this.browseOrder() : this.listOrder(),
  );
  protected readonly orderShort = computed(
    () => this.orders().find((o) => o.key === this.order())!.short,
  );

  protected readonly details = injectQuery(() => ({
    queryKey: ['igdb-list-page', this.kind(), this.numericId()],
    queryFn: (): Promise<ListPage | null> => {
      const kind = this.kind();
      const id = this.numericId();
      if (kind === 'character') return this.igdb.character(id);
      if (kind === 'engine') return this.igdb.engine(id);
      if (isBrowse(kind)) return this.igdb.browse(kind, id);
      return this.igdb.collection(kind, id);
    },
    enabled: this.validId(),
    staleTime: 24 * 60 * 60_000,
  }));

  /** An engine with more than 500 games, or a genre, theme or keyword: 100 at a time from IGDB. */
  protected readonly paged = computed(() => {
    const page = this.details.data();
    if (!page) return false;
    return this.browse() || (this.kind() === 'engine' && engineMode(page) === 'paged');
  });
  protected readonly pages = injectInfiniteQuery(() => ({
    queryKey: pagedGamesKey(this.pagedKind(), this.numericId(), this.order()),
    queryFn: ({ pageParam }: { pageParam: number }) => {
      const kind = this.kind();
      const order = this.order();
      return isBrowse(kind)
        ? this.igdb.browseGames(kind, this.numericId(), order, pageParam)
        : this.igdb.engineGames(
            this.numericId(),
            order === 'oldest' ? 'oldest' : 'newest',
            pageParam,
          );
    },
    initialPageParam: 0,
    // The next 100 while the last page came back full.
    getNextPageParam: (last: CollectionGame[], all: CollectionGame[][]) =>
      last.length === ENGINE_PAGE ? all.length * ENGINE_PAGE : undefined,
    enabled: this.paged(),
    staleTime: 24 * 60 * 60_000,
  }));

  /** The games in the order picked: sorted here, or as IGDB sent the pages (one copy of each). */
  private readonly games = computed((): CollectionGame[] => {
    if (!this.paged()) return collectionInOrder(this.details.data()?.games ?? [], this.listOrder());
    const seen = new Set<number>();
    return (this.pages.data()?.pages ?? []).flat().filter((g) => !seen.has(g.id) && seen.add(g.id));
  });
  protected readonly cards = computed(() =>
    collectionCards(this.games(), this.library.byId(), { rating: this.order() === 'rated' }),
  );
  protected readonly summary = computed(() => {
    const page = this.details.data();
    return page ? listSummary(this.kind(), page, this.library.byId()) : '';
  });

  protected readonly coverUrl = coverUrl;
  protected readonly logoUrl = logoUrl;

  /** The paged kinds' key part (only engines and the browse kinds are ever paged). */
  private pagedKind(): 'engine' | 'genre' | 'theme' | 'keyword' {
    const kind = this.kind();
    return isBrowse(kind) ? kind : 'engine';
  }

  protected setOrder(event: Event): void {
    this.pickOrder((event.target as HTMLSelectElement).value as ListOrder);
  }

  protected pickOrder(order: ListOrder): void {
    if (this.browse()) {
      this.browseOrder.set(order);
      remember(BROWSE_ORDER_KEY, order);
    } else if (order !== 'rated') {
      this.listOrder.set(order);
      remember(COLLECTION_ORDER_KEY, order);
    }
  }

  constructor() {
    const pageTitle = inject(PageTitle);
    effect(() => pageTitle.override.set(this.details.data()?.name ?? null));
    inject(DestroyRef).onDestroy(() => pageTitle.override.set(null));
  }
}
