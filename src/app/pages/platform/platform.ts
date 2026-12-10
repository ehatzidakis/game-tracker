import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { LucideChevronDown, LucideChevronRight, LucideGamepad2 } from '@lucide/angular';
import {
  formatEuro,
  priceLines,
  priceRows,
  priceSummaries,
  pricesFor,
} from '../../core/console-prices';
import { today } from '../../core/dates';
import { IgdbService, logoUrl, type PlatformVersion } from '../../core/igdb';
import { PageTitle } from '../../core/page-title';
import { platformDate, platformView } from './platform-view';
import { modelColour, PriceChart } from './price-chart';

const PRICE_NOTE = 'Official recommended prices in the eurozone. Shops often sell for less.';

/**
 * A platform (platform/:id): its logo, name and kind, when it came out in Europe (other regions in
 * a sheet), what it cost in Europe and how that changed (for the consoles in the price table), and
 * its versions with their hardware. No list of games.
 */
@Component({
  selector: 'app-platform',
  imports: [LucideChevronDown, LucideChevronRight, LucideGamepad2, PriceChart],
  template: `
    @if (!validId()) {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">There’s no such platform.</p>
    } @else if (details.data(); as p) {
      <article>
        <!-- Logos are drawn on see-through backgrounds: whole, on a white tile. -->
        @if (p.logoId) {
          <div class="size-20 overflow-hidden rounded-[14px] bg-white p-2">
            <img [src]="logoUrl(p.logoId)" alt="" class="block size-full object-contain" />
          </div>
        } @else {
          <div class="grid size-20 place-items-center rounded-[14px] bg-group text-muted">
            <svg lucideGamepad2 [size]="36" [strokeWidth]="1.75"></svg>
          </div>
        }
        <h1 class="mt-4 text-[24px] leading-7.25 font-bold tracking-[0.005em] text-balance">
          {{ p.name }}
        </h1>
        @if (p.line) {
          <p class="mt-1 text-[15px] leading-5 text-muted">{{ p.line }}</p>
        }
        @if (view()!.releaseLine || view()!.regions.length) {
          <p class="num mt-1 text-[15px] leading-5 text-muted">
            @if (view()!.releaseLine; as line) {
              {{ line }}
            }
            @if (view()!.regions.length) {
              @if (view()!.releaseLine) {
                <span aria-hidden="true"> · </span>
              }
              <button
                type="button"
                class="inline-flex items-center text-accent active:opacity-60"
                (click)="openRegions()"
              >
                {{ view()!.releaseLine ? 'Other regions' : 'Release dates' }}
                <svg lucideChevronRight [size]="15" [strokeWidth]="2.5"></svg>
              </button>
            }
          </p>
        }

        @if (prices(); as table) {
          <section aria-labelledby="platform-prices">
            <h2 id="platform-prices" class="group-header">Price in Europe</h2>
            <div class="grouped px-4 pt-3 pb-2">
              <app-price-chart [lines]="lines()" />
            </div>
            <!-- The models in their chart colours: the chart's legend, with launch → current price. -->
            <ul class="grouped mt-2" aria-label="Models">
              @for (s of summaries(); track s.model.key; let i = $index) {
                <li class="row">
                  <span
                    class="h-0.5 w-3.5 shrink-0 rounded-full"
                    [style.background]="colour(i)"
                    aria-hidden="true"
                  ></span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{{ s.model.name }}</span>
                    @if (s.model.discontinued; as ended) {
                      <span class="num block text-[13px] leading-4.5 text-muted">
                        Until {{ dayText(ended) }}
                      </span>
                    }
                  </span>
                  <span class="num shrink-0 text-[15px] text-muted">{{ summaryText(s) }}</span>
                </li>
              }
            </ul>
            <ul class="grouped mt-2" aria-label="Price changes">
              @for (r of rows(); track r.date + r.label) {
                <li class="row flex-col items-stretch! gap-0! py-2.5!">
                  <div class="flex items-center justify-between gap-3">
                    <p class="min-w-0 font-semibold">{{ r.label }}</p>
                    <a
                      [href]="r.source"
                      target="_blank"
                      rel="noopener"
                      class="-my-2 -mr-1 flex shrink-0 items-center py-2 pl-3 text-[15px] text-accent active:opacity-60"
                      [attr.aria-label]="
                        'Source for ' + r.label.toLowerCase() + ', ' + dayText(r.date)
                      "
                    >
                      Source
                      <svg lucideChevronRight [size]="15" [strokeWidth]="2.5"></svg>
                    </a>
                  </div>
                  <p class="num text-[15px] leading-5 text-muted">{{ dayText(r.date) }}</p>
                  @for (price of r.prices; track price.name) {
                    <p class="num mt-0.5 text-[15px] leading-5">
                      {{ price.name }}
                      <span class="whitespace-nowrap">
                        @if (price.was) {
                          <span class="text-muted">{{ price.was }}</span>
                          <span class="text-muted" aria-hidden="true"> → </span>
                          <span class="sr-only"> to </span>
                        }
                        <span [class.text-muted]="price.text === 'price not found'">{{
                          price.text
                        }}</span>
                      </span>
                      @if (price.change) {
                        <span class="ms-1 whitespace-nowrap text-muted">({{ price.change }})</span>
                      }
                    </p>
                  }
                  @if (r.note) {
                    <p class="mt-0.5 text-[13px] leading-4.5 text-muted">{{ r.note }}</p>
                  }
                </li>
              }
            </ul>
            <p class="group-footer">{{ table.footnote ?? priceNote }}</p>
          </section>
        }

        @if (view()!.versions.length) {
          <section aria-labelledby="platform-versions">
            <h2 id="platform-versions" class="group-header">Versions</h2>
            <ul class="grouped" style="--sep-inset: 84px">
              @for (v of view()!.versions; track v.id) {
                <li class="row p-0!">
                  <button
                    type="button"
                    class="row items-start! py-2.5! text-left"
                    [attr.aria-expanded]="open().has(v.id)"
                    (click)="toggle(v.id)"
                  >
                    @if (v.imageId) {
                      <span class="size-14 shrink-0 overflow-hidden rounded-[8px] bg-white p-1">
                        <img
                          [src]="logoUrl(v.imageId)"
                          alt=""
                          loading="lazy"
                          class="block size-full object-contain"
                        />
                      </span>
                    } @else {
                      <span
                        class="grid size-14 shrink-0 place-items-center rounded-[8px] bg-raised text-muted"
                      >
                        <svg lucideGamepad2 [size]="24" [strokeWidth]="1.75"></svg>
                      </span>
                    }
                    <div class="min-w-0 flex-1">
                      <p>{{ v.name }}</p>
                      @if (versionDate(v); as date) {
                        <p class="num text-[15px] leading-5 text-muted">{{ date }}</p>
                      }
                      @if (v.summary) {
                        <p
                          class="mt-1 text-[15px] leading-5 whitespace-pre-line text-muted"
                          [class.line-clamp-2]="!open().has(v.id)"
                        >
                          {{ v.summary }}
                        </p>
                      }
                      @if (open().has(v.id) && v.hardware.length) {
                        <dl
                          class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px] leading-5"
                        >
                          @for (h of v.hardware; track h.label) {
                            <dt class="text-muted">{{ h.label }}</dt>
                            <dd class="min-w-0 break-words">{{ h.value }}</dd>
                          }
                        </dl>
                      }
                    </div>
                    @if (v.summary || v.hardware.length) {
                      <svg
                        lucideChevronDown
                        [size]="18"
                        [strokeWidth]="2.25"
                        class="mt-0.5 -mr-1 shrink-0 text-faint transition-transform"
                        [class.rotate-180]="open().has(v.id)"
                      ></svg>
                    }
                  </button>
                </li>
              }
            </ul>
          </section>
        }
      </article>

      <!-- Each version's release dates by region, as a bottom sheet. -->
      <dialog
        #regionsSheet
        class="sheet m-0 mx-auto mt-auto w-full max-w-md bg-transparent p-0 text-label"
        aria-labelledby="regions-title"
        (cancel)="regionsOpen.set(false)"
        (close)="regionsOpen.set(false)"
        (click)="onBackdrop($event)"
      >
        @if (regionsOpen()) {
          <div class="px-2 pb-[max(env(safe-area-inset-bottom),8px)]">
            <div class="grouped rounded-[14px]! bg-sheet! backdrop-blur-xl">
              <h2
                id="regions-title"
                class="px-4 py-3.5 text-center text-[13px] leading-4.5 font-semibold text-muted"
              >
                Release dates
              </h2>
              <div class="group-scroll max-h-[60dvh] overflow-y-auto overscroll-contain">
                @for (r of view()!.regions; track $index) {
                  <p
                    class="border-t-[0.5px] border-sep px-4 pt-3 pb-1.5 text-[13px] leading-4.5 text-muted"
                  >
                    {{ r.version }}
                  </p>
                  @for (d of r.dates; track $index) {
                    <p class="row num">
                      <span class="flex-1">{{ d.region }}</span>
                      <span class="text-muted">{{ d.text }}</span>
                    </p>
                  }
                }
              </div>
            </div>
            <div class="grouped mt-2 rounded-[14px]! bg-sheet! backdrop-blur-xl">
              <button
                type="button"
                class="row min-h-14.25! justify-center text-[17px] font-semibold text-accent-raised"
                (click)="regionsOpen.set(false)"
              >
                Done
              </button>
            </div>
          </div>
        }
      </dialog>
    } @else if (details.isError()) {
      <p class="grouped mt-6 px-4 py-3 text-[15px] leading-5 text-danger" role="alert">
        Couldn’t load this platform. Check your connection and try again.
      </p>
    } @else if (details.isPending()) {
      <div class="size-20 animate-pulse rounded-[14px] bg-group"></div>
      <div class="mt-4 h-7 w-56 animate-pulse rounded-md bg-raised"></div>
    } @else {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">There’s no such platform.</p>
    }
  `,
  styles: `
    .sheet[open] {
      animation: sheet-up 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @keyframes sheet-up {
      from {
        transform: translateY(100%);
      }
    }
  `,
})
export class PlatformPage {
  /** Route parameter: the IGDB platform ID. */
  readonly id = input.required<string>();

  private readonly igdb = inject(IgdbService);

  private readonly numericId = computed(() => Number(this.id()));
  protected readonly validId = computed(
    () => Number.isInteger(this.numericId()) && this.numericId() > 0,
  );

  protected readonly details = injectQuery(() => ({
    queryKey: ['igdb-platform', this.numericId()],
    queryFn: () => this.igdb.platform(this.numericId()),
    enabled: this.validId(),
    staleTime: 24 * 60 * 60_000,
  }));

  protected readonly prices = computed(() => pricesFor(this.numericId()));
  protected readonly view = computed(() => {
    const details = this.details.data();
    return details ? platformView(details, this.prices()) : null;
  });
  protected readonly lines = computed(() => {
    const prices = this.prices();
    return prices ? priceLines(prices, today()) : [];
  });
  protected readonly summaries = computed(() => {
    const prices = this.prices();
    return prices ? priceSummaries(prices) : [];
  });
  protected readonly rows = computed(() => {
    const prices = this.prices();
    return prices ? priceRows(prices) : [];
  });

  /** The versions opened to their whole description and hardware. */
  protected readonly open = signal<ReadonlySet<number>>(new Set());
  protected readonly regionsOpen = signal(false);
  private readonly regionsSheet = viewChild<ElementRef<HTMLDialogElement>>('regionsSheet');

  protected readonly logoUrl = logoUrl;
  protected readonly priceNote = PRICE_NOTE;
  protected readonly colour = modelColour;

  constructor() {
    const pageTitle = inject(PageTitle);
    effect(() => pageTitle.override.set(this.details.data()?.name ?? null));
    inject(DestroyRef).onDestroy(() => pageTitle.override.set(null));
    effect(() => {
      const el = this.regionsSheet()?.nativeElement;
      if (!el) return;
      if (this.regionsOpen() && !el.open) el.showModal();
      if (!this.regionsOpen() && el.open) el.close();
    });
  }

  protected openRegions(): void {
    this.regionsOpen.set(true);
  }

  // Tapping the dimmed area outside the sheet closes it.
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.regionsSheet()?.nativeElement) this.regionsOpen.set(false);
  }

  protected toggle(id: number): void {
    const next = new Set(this.open());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.open.set(next);
  }

  /** "€499.99 → €549.99", one price if it never changed, or "price not found" after a gap. */
  protected summaryText(s: { launch: number; current: number | null }): string {
    if (s.current === null) return `${formatEuro(s.launch)} → price not found`;
    if (s.current === s.launch) return formatEuro(s.launch);
    return `${formatEuro(s.launch)} → ${formatEuro(s.current)}`;
  }

  protected dayText(iso: string): string {
    return platformDate(Date.parse(`${iso}T00:00:00Z`) / 1000);
  }

  /** A version's European date, else another region's, named ("North America · 12 Nov 2020"). */
  protected versionDate(v: PlatformVersion): string | null {
    const europe = v.dates.find((d) => d.region === 'Europe');
    if (europe) return platformDate(europe.date);
    const other = v.dates.find((d) => d.region === 'Worldwide') ?? v.dates[0];
    return other ? `${other.region} · ${platformDate(other.date)}` : null;
  }
}
