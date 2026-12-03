import { Component, computed, DestroyRef, effect, inject, input } from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { LucideLayers, LucideLibrary } from '@lucide/angular';
import { IgdbService, type CollectionKind } from '../../core/igdb';
import { LibraryService } from '../../core/library.service';
import { PageTitle } from '../../core/page-title';
import { CardGrid } from '../../shared/card-grid';
import { COLLECTION_FILTERS, collectionCards, collectionSummary } from './collection-cards';

/**
 * A series or a franchise (series/:id, franchise/:id): its name, how many games and how many
 * you've played (Completed or Shelved), and its games as a grid of covers, oldest first, with a
 * Not played filter. IGDB has no art or description for either.
 */
@Component({
  selector: 'app-collection',
  imports: [CardGrid, LucideLayers, LucideLibrary],
  template: `
    @if (!validId()) {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">{{ missing() }}</p>
    } @else if (details.data(); as c) {
      <article>
        <div class="grid size-20 place-items-center rounded-[14px] bg-group text-muted">
          @if (kind() === 'series') {
            <svg lucideLayers [size]="36" [strokeWidth]="1.75"></svg>
          } @else {
            <svg lucideLibrary [size]="36" [strokeWidth]="1.75"></svg>
          }
        </div>
        <h1 class="mt-4 text-[24px] leading-7.25 font-bold tracking-[0.005em] text-balance">
          {{ c.name }}
        </h1>
        <p class="num mt-1 text-[15px] leading-5 text-muted">{{ summary() }}</p>
        @if (cards().length) {
          <section aria-label="Games">
            <app-card-grid
              [cards]="cards()"
              [filters]="filters"
              allLabel="All games"
              [initial]="25"
              [resetKey]="key()"
            />
          </section>
        } @else {
          <p class="mt-8 text-[15px] leading-5 text-muted">
            IGDB lists no games for this {{ kind() }}.
          </p>
        }
      </article>
    } @else if (details.isError()) {
      <p class="grouped mt-6 px-4 py-3 text-[15px] leading-5 text-danger" role="alert">
        Couldn’t load this {{ kind() }}. Check your connection and try again.
      </p>
    } @else if (details.isPending()) {
      <div class="size-20 animate-pulse rounded-[14px] bg-group"></div>
      <div class="mt-4 h-7 w-56 animate-pulse rounded-md bg-raised"></div>
    } @else {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">{{ missing() }}</p>
    }
  `,
})
export class CollectionPage {
  /** Route parameter: the IGDB collection (series) or franchise ID. */
  readonly id = input.required<string>();
  /** Route data: which of the two this route shows. */
  readonly kind = input.required<CollectionKind>();

  private readonly igdb = inject(IgdbService);
  private readonly library = inject(LibraryService);

  private readonly numericId = computed(() => Number(this.id()));
  protected readonly validId = computed(
    () => Number.isInteger(this.numericId()) && this.numericId() > 0,
  );
  protected readonly key = computed(() => `${this.kind()}-${this.id()}`);
  protected readonly filters = COLLECTION_FILTERS;

  protected readonly details = injectQuery(() => ({
    queryKey: ['igdb-collection', this.kind(), this.numericId()],
    queryFn: () => this.igdb.collection(this.kind(), this.numericId()),
    enabled: this.validId(),
    staleTime: 24 * 60 * 60_000,
  }));

  protected readonly cards = computed(() =>
    collectionCards(this.details.data()?.games ?? [], this.library.byId()),
  );
  protected readonly summary = computed(() =>
    collectionSummary(this.kind(), this.details.data()?.games ?? [], this.library.byId()),
  );
  protected readonly missing = computed(() => `There’s no such ${this.kind()}.`);

  constructor() {
    const pageTitle = inject(PageTitle);
    effect(() => pageTitle.override.set(this.details.data()?.name ?? null));
    inject(DestroyRef).onDestroy(() => pageTitle.override.set(null));
  }
}
