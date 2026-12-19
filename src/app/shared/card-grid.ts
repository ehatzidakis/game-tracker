import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideChevronDown, LucideChevronRight, LucideTrophy } from '@lucide/angular';
import {
  cardArt,
  statusLabel,
  type ArtFrame,
  type EventKind,
  type TrackedGame,
} from '../../../api/_lib/models.js';
import { BrowseService } from '../core/browse';
import { NamesService } from '../core/names';
import { moreCount } from '../core/show-more';
import { SheetPicker } from './sheet-picker';
import { Cover } from './cover';
import { EventArt } from './event-art';

/** One card: a game's cover or an event's logo, with a line or two under it. */
export interface GridCard {
  /** Unique in the list. */
  id: string | number;
  link: (string | number)[];
  name: string;
  /** A game's cover (or the artwork you picked for it). */
  coverId?: string | null;
  /** coverId is an artwork you picked: loaded big enough to crop to the card. */
  artwork?: boolean;
  /** Your framing of that image (it applies only while its id is the one drawn). */
  frame?: ArtFrame | null;
  /** An event: its logo, or its host's icon when it has none. */
  event?: { logoId: string | null; kind: EventKind };
  /** Under the card: "2019", "Dec 2024", "Cancelled". */
  line: string;
  /** Under that, in white: your status ("Wishlist", "Completed"). */
  status?: string | null;
  /** The Platinum trophy on the cover. */
  platinum?: boolean;
  /** Greyed out: a cancelled game, an archived event. */
  dim?: boolean;
  /** The filters it's in (their keys). */
  tags: readonly string[];
}

/** A filter in the pill's menu; ones with a group (Year, Company) are listed under its name. */
export interface GridFilter {
  key: string;
  title: string;
  group?: string;
}

/** The game a card opens, or null for one that isn't a game's (an event's). */
export function gameIdOf(card: GridCard): number | null {
  const [page, id] = card.link;
  return page === '/game' && typeof id === 'number' && card.link.length === 2 ? id : null;
}

/** "2019", or "TBA" with no date yet. */
export function yearOf(date: number | undefined): string {
  return date ? String(new Date(date * 1000).getUTCFullYear()) : 'TBA';
}

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });

/** Under an event's card: "13 Dec" this year, "Dec 2024" other years (a whole date won't fit). */
export function eventDateLine(ms: number, now = new Date()): string {
  return new Date(ms).getFullYear() === now.getFullYear()
    ? DAY_MONTH.format(ms)
    : MONTH_YEAR.format(ms);
}

/** Your status and Platinum for a game card, from your copy of the game (if you have one). */
export function gameMarks(
  game: TrackedGame | undefined,
): Pick<GridCard, 'status' | 'platinum' | 'coverId' | 'artwork' | 'frame'> {
  if (!game) return {};
  // The artwork you picked replaces IGDB's cover (the card spreads these after its own).
  const art = cardArt(game);
  return {
    status: statusLabel(game.status),
    platinum: game.status === 'completed' && game.completion === 'platinum',
    ...(art.artwork ? { coverId: art.id, artwork: true } : {}),
    frame: art.frame,
  };
}

/**
 * A list of games or events as a grid of cards, five a row, under a toolbar like the Library's:
 * the list's name and how many, and a filter pill with the real menu laid invisibly on top. The
 * first few rows show; "Show N more" adds as many again.
 */
@Component({
  selector: 'app-card-grid',
  imports: [
    RouterLink,
    SheetPicker,
    Cover,
    EventArt,
    LucideChevronDown,
    LucideChevronRight,
    LucideTrophy,
  ],
  host: { class: 'block' },
  template: `
    <div class="mt-6 flex min-h-8 items-center gap-2">
      @if (title(); as t) {
        <!-- Named like the page's other sections. -->
        <h2 class="num min-w-0 truncate text-[13px] leading-4.5 text-muted uppercase">
          @if (titleLink(); as link) {
            <!-- Opens the list's own page (a game's series → the Series page). -->
            <!-- A shrinking flex box with the words in their own span, so a long name ends in
                 "…" and the chevron stays (an inline-flex link would be clipped whole). -->
            <a
              [routerLink]="link"
              class="flex w-fit max-w-full min-w-0 items-center gap-0.5 active:opacity-60"
            >
              <span class="truncate">{{ t }} · {{ filtered().length }}</span>
              <svg
                lucideChevronRight
                [size]="16"
                [strokeWidth]="2.5"
                class="shrink-0 text-accent"
                aria-hidden="true"
              ></svg>
            </a>
          } @else {
            {{ t }} · {{ filtered().length }}
          }
        </h2>
      } @else {
        <h2 class="num min-w-0 truncate text-[15px] leading-5 text-muted">{{ countLine() }}</h2>
      }
      <!-- The filter pill, then whatever the page adds (a series' order). -->
      <div class="ml-auto flex shrink-0 items-center gap-2">
        @if (menu().length) {
          <label
            class="relative flex h-8 shrink-0 items-center gap-1 rounded-full bg-group pr-3 pl-3.5 text-base text-accent active:bg-pressed"
          >
            <span class="sr-only">Show</span>
            <span aria-hidden="true">{{ filterTitle() }}</span>
            <svg lucideChevronDown [size]="16" [strokeWidth]="2.5" aria-hidden="true"></svg>
            <!-- 16px or more so iOS doesn't zoom in when it opens. -->
            <select
              sheetPicker
              class="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full text-base opacity-0"
              (change)="setFilter($event)"
            >
              <option value="" [selected]="!filter()">
                {{ allLabel() }} · {{ cards().length }}
              </option>
              @for (group of menu(); track group.name) {
                @if (group.name) {
                  <optgroup [label]="group.name">
                    @for (f of group.filters; track f.key) {
                      <option [value]="f.key" [selected]="f.key === filter()">
                        {{ f.title }} · {{ f.count }}
                      </option>
                    }
                  </optgroup>
                } @else {
                  @for (f of group.filters; track f.key) {
                    <option [value]="f.key" [selected]="f.key === filter()">
                      {{ f.title }} · {{ f.count }}
                    </option>
                  }
                }
              }
            </select>
          </label>
        }
        <ng-content />
      </div>
    </div>

    <ul class="mt-3 grid grid-cols-5 gap-x-2" [class]="names.shown() ? 'gap-y-3' : 'gap-y-2'">
      @for (card of shown(); track card.id) {
        <li class="min-w-0">
          <a
            [routerLink]="card.link"
            class="block active:opacity-70"
            [attr.aria-label]="label(card)"
            [attr.data-browse-id]="gameIdOf(card)"
            (click)="browseFrom(card)"
          >
            <div class="relative overflow-hidden rounded-md">
              @if (card.event; as e) {
                <app-event-art
                  class="aspect-3/4 rounded-md"
                  fit="contain"
                  [class.dimmed]="card.dim"
                  [logoId]="e.logoId"
                  [kind]="e.kind"
                  [iconSize]="28"
                />
              } @else {
                <app-cover
                  [coverId]="card.coverId"
                  [artwork]="!!card.artwork"
                  [frame]="card.frame ?? null"
                  [name]="card.name"
                  [class.dimmed]="card.dim"
                />
              }
              <!-- Outside the art, so a greyed-out card's text isn't faded with it. -->
              <div class="cover-bottom" aria-hidden="true">
                <div class="cover-badges">
                  @if (card.platinum) {
                    <span
                      class="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-badge ring-[0.5px] ring-white/20"
                      aria-hidden="true"
                    >
                      <svg lucideTrophy [size]="11" [strokeWidth]="2.25"></svg>
                    </span>
                  }
                </div>
                @if (!names.shown()) {
                  <div class="cover-foot px-1!">
                    @if (card.event && !card.event.logoId) {
                      <p class="foot-name">{{ card.name }}</p>
                    }
                    <p>{{ card.line }}</p>
                    @if (card.status) {
                      <p>{{ card.status }}</p>
                    }
                  </div>
                }
              </div>
            </div>
            @if (names.shown()) {
              @if (card.event) {
                <!-- An event's logo is small at this size, and your own events show only their
                     host's icon: the name says which it is. -->
                <p
                  class="mt-1 line-clamp-2 text-[12px] leading-4 tracking-normal"
                  aria-hidden="true"
                >
                  {{ card.name }}
                </p>
              }
              <p
                class="num truncate text-[12px] leading-4 tracking-normal text-muted"
                [class.mt-1]="!card.event"
                aria-hidden="true"
              >
                {{ card.line }}
              </p>
              @if (card.status) {
                <p class="truncate text-[12px] leading-4 tracking-normal" aria-hidden="true">
                  {{ card.status }}
                </p>
              }
            }
          </a>
        </li>
      }
    </ul>
    @if (filtered().length > shown().length) {
      <button
        type="button"
        class="mt-3 text-[15px] leading-5 text-accent active:opacity-60"
        (click)="count.set(count() + more())"
      >
        Show {{ more() }} more
      </button>
    } @else if (hasMore()) {
      <!-- Every loaded card shows and the list has more: fetch the next page, then show it. -->
      <button
        type="button"
        class="mt-3 text-[15px] leading-5 text-accent active:opacity-60 disabled:text-muted"
        [disabled]="loadingMore()"
        (click)="fetchMore()"
      >
        {{ loadingMore() ? 'Loading…' : 'Show more' }}
      </button>
    }
  `,
  styles: `
    /* A cancelled game or an archived event: greyed out and faded. */
    .dimmed {
      filter: grayscale(1);
      opacity: 0.45;
    }
  `,
})
export class CardGrid {
  protected readonly names = inject(NamesService);
  private readonly browse = inject(BrowseService);
  private readonly router = inject(Router);
  readonly cards = input.required<readonly GridCard[]>();
  readonly filters = input<readonly GridFilter[]>([]);
  /** The list's name ("Shown at"); without one, the toolbar says "80 games". */
  readonly title = input<string | null>(null);
  /** Makes the title a link to the list's own page. */
  readonly titleLink = input<readonly (string | number)[] | null>(null);
  /** "game" → "1 game", "80 games". */
  readonly noun = input('game');
  /** The menu's first choice: every card. */
  readonly allLabel = input('All');
  /** How many show at first: rows of five. */
  readonly initial = input(10);
  /** Starts the grid afresh (no filter, the first rows) when it changes: a new game, company… */
  readonly resetKey = input<unknown>(null);
  /** The list has cards not loaded yet (an engine's games, 100 at a time). */
  readonly hasMore = input(false);
  /** The next cards are on their way. */
  readonly loadingMore = input(false);
  /** Asks for the next cards, when every loaded one shows. */
  readonly needMore = output<void>();

  protected readonly filter = signal<string | null>(null);
  protected readonly count = signal(10);

  constructor() {
    effect(() => {
      this.resetKey();
      const initial = this.initial();
      untracked(() => {
        this.filter.set(null);
        this.count.set(initial);
      });
    });
  }

  /**
   * The filters that have cards, with how many, ungrouped first, then each group. None when no
   * filter would leave anything out (every game in a series a main game, say).
   */
  protected readonly menu = computed(() => {
    const total = this.cards().length;
    const counts = this.filters().map((f) => ({
      ...f,
      count: this.cards().filter((c) => c.tags.includes(f.key)).length,
    }));
    if (!counts.some((f) => f.count && f.count < total)) return [];
    const groups = new Map<string, { key: string; title: string; count: number }[]>();
    for (const f of counts) {
      const count = f.count;
      if (!count) continue;
      const name = f.group ?? '';
      groups.set(name, [...(groups.get(name) ?? []), { key: f.key, title: f.title, count }]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => Number(!!a) - Number(!!b))
      .map(([name, filters]) => ({ name, filters }));
  });

  protected readonly filtered = computed(() => {
    const key = this.filter();
    return key ? this.cards().filter((c) => c.tags.includes(key)) : this.cards();
  });
  protected readonly shown = computed(() => this.filtered().slice(0, this.count()));
  protected readonly more = computed(() => moreCount(this.shown().length, this.filtered().length));

  protected readonly filterTitle = computed(
    () => this.filters().find((f) => f.key === this.filter())?.title ?? this.allLabel(),
  );
  protected readonly countLine = computed(() => {
    const n = this.filtered().length;
    return `${n} ${this.noun()}${n === 1 ? '' : 's'}`;
  });

  protected readonly gameIdOf = gameIdOf;

  /**
   * Tapping a game hands over the games under the current filter (all of them, not only the rows
   * showing: the count in the toolbar), so its page swipes through them.
   */
  protected browseFrom(card: GridCard): void {
    const id = gameIdOf(card);
    if (id === null) return;
    const ids = this.filtered()
      .map(gameIdOf)
      .filter((g): g is number => g !== null);
    this.browse.start(ids, id, this.router.url);
  }

  /** Loads the next cards and makes room for another few rows of them. */
  protected fetchMore(): void {
    this.count.set(this.shown().length + this.initial());
    this.needMore.emit();
  }

  protected setFilter(event: Event): void {
    this.filter.set((event.target as HTMLSelectElement).value || null);
    this.count.set(this.initial());
  }

  /** "Elden Ring, 2022, Completed, Platinum" for screen readers. */
  protected label(card: GridCard): string {
    return [card.name, card.line, card.status, card.platinum ? 'Platinum' : null]
      .filter(Boolean)
      .join(', ');
  }
}
