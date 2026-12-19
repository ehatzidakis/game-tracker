import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { LucideArrowUpDown, LucideCircleCheck, LucideEyeOff, LucideTrophy } from '@lucide/angular';
import { cardArt, type TrophyCounts } from '../../../../api/_lib/models.js';
import { trophiesFromMain } from '../../../../api/_lib/psn-groups.js';
import {
  orderTrophyLists,
  type TrophyItem,
  type TrophyListView,
} from '../../../../api/_lib/psn-trophies.js';
import { LibraryService } from '../../core/library.service';
import { PsnService } from '../../core/psn.service';
import { remember, remembered } from '../../core/remembered';
import { Cover } from '../../shared/cover';
import { SheetPicker } from '../../shared/sheet-picker';

export type TrophyFilter = 'all' | 'earned' | 'left';

export type TrophySort = 'rarest' | 'common' | 'playstation';

/** The sort button's choices, in its menu's order; Rarest first is the default. */
export const TROPHY_SORTS: readonly { key: TrophySort; label: string }[] = [
  { key: 'rarest', label: 'Rarest first' },
  { key: 'common', label: 'Most common first' },
  { key: 'playstation', label: "PlayStation's order" },
];

/** Where the sort is kept on this device. */
const SORT_KEY = 'trophies.sort';

/**
 * By how many players have each trophy, earned or not: the fewest first (rarest) or the most
 * (common). Either way trophies without a rarity come last and ties keep PlayStation's own order,
 * which 'playstation' is alone.
 */
export function sortTrophies(trophies: readonly TrophyItem[], sort: TrophySort): TrophyItem[] {
  const sign = sort === 'common' ? -1 : 1;
  return [...trophies].sort((a, b) => {
    if (sort !== 'playstation' && a.rate !== b.rate) {
      if (a.rate === null) return 1;
      if (b.rate === null) return -1;
      return sign * (a.rate - b.rate);
    }
    return a.id - b.id;
  });
}

export function filterTrophies(
  trophies: readonly TrophyItem[],
  filter: TrophyFilter,
): TrophyItem[] {
  if (filter === 'all') return [...trophies];
  return trophies.filter((t) => t.earned === (filter === 'earned'));
}

const EARNED_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * A game's trophies (game/:id/trophies, from the Trophies card on its page): the totals as on
 * the card, a filter, then every trophy by part of the game (the game itself, then each add-on),
 * with its description, when you earned it or how far along you are, its grade and how rare it is,
 * sorted by rarity (rarest or most common first) or in PlayStation's order.
 * A game with more than one trophy list (PS4 and PS5) shows each under its platform, the one shown
 * first. A DLC's page shows its main game's lists, its own list and group first.
 * Read from PlayStation each time it opens (api/psn-trophies.ts).
 */
@Component({
  selector: 'app-trophies',
  imports: [LucideTrophy, LucideEyeOff, LucideCircleCheck, LucideArrowUpDown, SheetPicker, Cover],
  template: `
    <!-- The game's cover beside its totals (as on its Trophies card), in place of a title: the
         top bar says "Trophies" once you scroll. -->
    <!-- Screen readers still get the page's title and the game's name. -->
    <h1 class="sr-only">Trophies{{ game() ? ', ' + game()!.name : '' }}</h1>
    @if (summary(); as tr) {
      <section class="grouped flex items-center gap-4 p-3" aria-label="Trophies earned">
        <app-cover
          class="w-22 shrink-0"
          [coverId]="tr.cover.id"
          [artwork]="tr.cover.artwork"
          [frame]="tr.cover.frame"
          [name]="tr.name"
          [eager]="true"
        />
        <div class="min-w-0 flex-1">
          <div class="num flex items-baseline justify-between gap-3">
            <p class="flex items-center gap-1.5 text-[17px] leading-5.5 font-semibold">
              <svg lucideTrophy [size]="16" [strokeWidth]="2.25" class="shrink-0 self-center"></svg>
              {{ tr.earned }}<span class="text-[13px] font-normal text-muted">/{{ tr.of }}</span>
            </p>
            <p class="text-[17px] leading-5.5 font-semibold">{{ tr.progress }}%</p>
          </div>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
            <div class="h-full rounded-full bg-label" [style.width.%]="tr.progress"></div>
          </div>
          <p
            class="num mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] leading-5 text-muted"
          >
            @for (g of tr.grades; track g.grade) {
              <span class="flex items-center gap-1" [attr.aria-label]="g.earned + ' ' + g.grade">
                <span class="flex shrink-0" [class]="'trophy-' + g.grade" aria-hidden="true">
                  <svg lucideTrophy [size]="14" [strokeWidth]="2.25"></svg>
                </span>
                <span aria-hidden="true"
                  >{{ g.earned }}<span class="text-faint">/{{ g.of }}</span></span
                >
              </span>
            }
          </p>
        </div>
      </section>
    }

    @if (lists()) {
      <div class="mt-4 flex items-center gap-2">
        <div class="segmented flex-1" role="radiogroup" aria-label="Show">
          @for (f of filters(); track f.key) {
            <button
              type="button"
              role="radio"
              class="num"
              [attr.aria-checked]="filter() === f.key"
              (click)="filter.set(f.key)"
            >
              {{ f.label }} {{ f.count }}
            </button>
          }
        </div>
        <!-- By rarity, or PlayStation's order: the Library's picker, on a round button. -->
        <label
          class="relative grid size-8 shrink-0 place-items-center rounded-full bg-group text-accent active:bg-pressed"
        >
          <span class="sr-only">Sort trophies</span>
          <svg lucideArrowUpDown [size]="17" [strokeWidth]="2.25" aria-hidden="true"></svg>
          <!-- 16px or more so iOS doesn't zoom in when it opens. -->
          <select
            sheetPicker
            aria-label="Sort trophies"
            class="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full text-base opacity-0"
            (change)="setSort($event)"
          >
            @for (s of sorts; track s.key) {
              <option [value]="s.key" [selected]="s.key === sort()">{{ s.label }}</option>
            }
          </select>
        </label>
      </div>

      @for (group of groups(); track group.key) {
        <!-- A game with more than one list (PS4 and PS5): each under its platform. -->
        @if (group.list; as head) {
          <h2 class="num mt-7 flex justify-between gap-3 px-4 text-[20px] leading-6 font-semibold">
            {{ head.platform }} · {{ head.earned }}/{{ head.total }}
          </h2>
        }
        <section [attr.aria-label]="group.name">
          @if (parts()) {
            <h2 class="group-header flex justify-between gap-3">
              <span class="min-w-0 truncate">{{ group.name }}</span>
              <span class="num shrink-0">{{ group.earned }}/{{ group.total }}</span>
            </h2>
          } @else {
            <div class="h-4"></div>
          }
          <ul class="grouped" style="--sep-inset: 76px">
            @for (t of group.trophies; track t.id) {
              @let secret = t.hidden && !t.earned && !revealed().has(group.listId + '/' + t.id);
              <li class="row items-start">
                <!-- The trophy's art; faded and grey until it's earned. -->
                @if (secret || !t.icon) {
                  <span
                    class="grid size-12 shrink-0 place-items-center rounded-lg bg-raised text-muted"
                    aria-hidden="true"
                  >
                    @if (secret) {
                      <svg lucideEyeOff [size]="20" [strokeWidth]="2"></svg>
                    } @else {
                      <svg lucideTrophy [size]="20" [strokeWidth]="2"></svg>
                    }
                  </span>
                } @else {
                  <img
                    [src]="t.icon"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    class="size-12 shrink-0 rounded-lg bg-raised object-cover"
                    [class.grayscale]="!t.earned"
                    [class.opacity-45]="!t.earned"
                  />
                }
                <div class="min-w-0 flex-1">
                  @if (secret) {
                    <p class="text-[17px] leading-5.5 font-semibold text-muted">Hidden trophy</p>
                    <button
                      type="button"
                      class="text-[15px] leading-5 text-accent active:opacity-60"
                      (click)="reveal(group.listId + '/' + t.id)"
                    >
                      Show what it is
                    </button>
                  } @else {
                    <p class="text-[17px] leading-5.5 font-semibold">
                      {{ t.name }}
                      <!-- A hidden trophy keeps saying so once it's shown (or earned). -->
                      @if (t.hidden) {
                        <span
                          class="ml-1 inline-flex translate-y-[-1px] items-center gap-1 rounded-full bg-fill px-1.5 py-px align-middle text-[11px] leading-4 font-semibold text-muted"
                        >
                          <svg
                            lucideEyeOff
                            [size]="11"
                            [strokeWidth]="2.5"
                            aria-hidden="true"
                          ></svg>
                          Hidden
                        </span>
                      }
                    </p>
                    @if (t.detail) {
                      <p class="mt-0.5 text-[15px] leading-5 text-muted">{{ t.detail }}</p>
                    }
                    @if (t.hidden && !t.earned) {
                      <button
                        type="button"
                        class="mt-0.5 text-[15px] leading-5 text-accent active:opacity-60"
                        (click)="hide(group.listId + '/' + t.id)"
                      >
                        Hide again
                      </button>
                    }
                  }
                  @if (t.earned && t.earnedAt) {
                    <!-- A status line, not more description: a blue check, then the date. -->
                    <p
                      class="num mt-1.5 flex items-center gap-1 text-[13px] leading-4.5 font-medium"
                    >
                      <svg
                        lucideCircleCheck
                        [size]="14"
                        [strokeWidth]="2.5"
                        class="shrink-0 text-accent"
                        aria-hidden="true"
                      ></svg>
                      Earned {{ date(t.earnedAt) }}
                    </p>
                  } @else if (!t.earned && t.progress; as p) {
                    <div class="mt-1.5 flex items-center gap-2">
                      <div
                        class="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"
                        aria-hidden="true"
                      >
                        <div
                          class="h-full rounded-full bg-label"
                          [style.width.%]="(p.value / p.target) * 100"
                        ></div>
                      </div>
                      <span
                        class="num shrink-0 text-[13px] leading-4.5 text-muted"
                        [attr.aria-label]="p.value + ' of ' + p.target"
                        >{{ p.value }}/{{ p.target }}</span
                      >
                    </div>
                  }
                </div>
                <!-- Its grade, and how many players have it. -->
                <div class="num flex shrink-0 flex-col items-end gap-1 pt-0.5">
                  <span
                    class="flex"
                    [class]="'trophy-' + t.grade"
                    role="img"
                    [attr.aria-label]="gradeLabel(t.grade)"
                  >
                    <svg lucideTrophy [size]="16" [strokeWidth]="2.25"></svg>
                  </span>
                  @if (t.rate !== null) {
                    <span
                      class="text-[13px] leading-4.5 text-muted"
                      [attr.aria-label]="t.rate + '% of players have it'"
                      >{{ t.rate }}%</span
                    >
                  }
                </div>
              </li>
            } @empty {
              <li class="row text-[15px] text-muted">
                {{ filter() === 'earned' ? 'None earned yet.' : 'All earned.' }}
              </li>
            }
          </ul>
        </section>
      }
      <p class="group-footer">
        Rarity is the share of PlayStation players who have the trophy. Hidden trophies stay hidden
        until you earn them, or tap to see them.
      </p>
    } @else if (error(); as message) {
      <div class="mx-auto mt-12 max-w-72 text-center">
        <p class="text-[15px] leading-5 text-muted">{{ message }}</p>
        <button
          type="button"
          class="mt-3 text-[17px] text-accent active:opacity-60"
          (click)="load()"
        >
          Try again
        </button>
      </div>
    } @else {
      <p class="mt-12 text-center text-[15px] text-muted">Loading trophies…</p>
    }
  `,
})
export class TrophiesPage {
  /** The game's IGDB id, from the route. */
  readonly id = input.required<string>();
  private readonly library = inject(LibraryService);
  private readonly psn = inject(PsnService);

  protected readonly game = computed(() =>
    this.library.games().find((g) => g.igdbId === Number(this.id())),
  );
  /** The game's trophy lists, the one shown first (a PS4 and a PS5 one, say). */
  protected readonly lists = signal<TrophyListView[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly filter = signal<TrophyFilter>('all');
  protected readonly sorts = TROPHY_SORTS;
  /** Rarest first unless you picked another sort on this device. */
  protected readonly sort = signal<TrophySort>(
    remembered(
      SORT_KEY,
      'rarest',
      TROPHY_SORTS.map((s) => s.key),
    ),
  );
  /** Hidden trophies you've tapped to see, by list and id: ids repeat across lists (not kept). */
  protected readonly revealed = signal<ReadonlySet<string>>(new Set());

  /** A DLC whose trophies are its main game's: its list and its group first. */
  private readonly fromMain = computed(() => {
    const g = this.game();
    return !!g && trophiesFromMain(g);
  });
  private readonly shownLists = computed(() => {
    const lists = this.lists();
    if (!lists || !this.fromMain()) return lists;
    const t = this.game()?.playstation?.trophies;
    return orderTrophyLists(lists, { listId: t?.listId, groupId: t?.groupId });
  });

  /**
   * The card's totals, from the library (so they show before PlayStation answers): the list
   * shown's; a DLC's main game's, with its cover, so the art and the numbers are the same game's.
   */
  protected readonly summary = computed(() => {
    const g = this.game();
    const from = g && this.fromMain() ? this.library.byId().get(g.parentId!) : g;
    const t = from?.playstation?.trophies;
    if (!t) return null;
    const sum = (c: TrophyCounts) => c.bronze + c.silver + c.gold + c.platinum;
    const grades = (['platinum', 'gold', 'silver', 'bronze'] as const)
      .filter((grade) => t.defined[grade] > 0)
      .map((grade) => ({ grade, earned: t.earned[grade], of: t.defined[grade] }));
    return {
      earned: sum(t.earned),
      of: sum(t.defined),
      progress: t.progress,
      grades,
      cover: cardArt(from),
      name: from.name,
    };
  });

  /** Every list's trophies: each list is its own set on PlayStation, so both count. */
  private readonly all = computed(
    () => this.shownLists()?.flatMap((l) => l.groups.flatMap((g) => g.trophies)) ?? [],
  );
  protected readonly filters = computed(() => {
    const all = this.all();
    const earned = all.filter((t) => t.earned).length;
    return [
      { key: 'all' as const, label: 'All', count: all.length },
      { key: 'earned' as const, label: 'Earned', count: earned },
      { key: 'left' as const, label: 'Not earned', count: all.length - earned },
    ];
  });

  /** More than one part of the game (add-ons, or another list): each says which, whatever the filter. */
  protected readonly parts = computed(() => {
    const lists = this.shownLists() ?? [];
    return lists.length > 1 || lists.some((l) => l.groups.length > 1);
  });

  /**
   * Each part of the game with the trophies the filter leaves, sorted; empty parts left out. With
   * more than one list, the first part of each carries the list's platform and totals.
   */
  protected readonly groups = computed(() => {
    const lists = this.shownLists();
    if (!lists) return [];
    const sections = lists
      .flatMap((l) =>
        l.groups.map((g) => ({
          key: `${l.listId}/${g.id}`,
          listId: l.listId,
          name: g.name,
          earned: g.trophies.filter((t) => t.earned).length,
          total: g.trophies.length,
          trophies: sortTrophies(filterTrophies(g.trophies, this.filter()), this.sort()),
        })),
      )
      .filter(
        (g, i, all) => g.trophies.length || (all.every((x) => !x.trophies.length) && i === 0),
      );
    const heads = new Map(
      lists.map((l) => {
        const all = l.groups.flatMap((g) => g.trophies);
        return [
          l.listId,
          {
            platform: l.platform.split(',')[0],
            earned: all.filter((t) => t.earned).length,
            total: all.length,
          },
        ];
      }),
    );
    return sections.map((g, i) => ({
      ...g,
      list: lists.length > 1 && g.listId !== sections[i - 1]?.listId ? heads.get(g.listId)! : null,
    }));
  });

  constructor() {
    effect(() => {
      this.id();
      void this.load();
    });
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      // A DLC's id: the API answers with its main game's lists.
      this.lists.set(await this.psn.trophies(Number(this.id())));
    } catch (error) {
      this.error.set((error as Error).message);
    }
  }

  protected setSort(event: Event): void {
    const sort = (event.target as HTMLSelectElement).value as TrophySort;
    this.sort.set(sort);
    remember(SORT_KEY, sort);
  }

  protected reveal(key: string): void {
    this.revealed.set(new Set([...this.revealed(), key]));
  }

  protected hide(key: string): void {
    this.revealed.set(new Set([...this.revealed()].filter((x) => x !== key)));
  }

  protected date(ms: number): string {
    return EARNED_DATE.format(ms);
  }

  protected gradeLabel(grade: string): string {
    return grade[0].toUpperCase() + grade.slice(1);
  }
}
