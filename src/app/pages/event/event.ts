import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import {
  LucideCalendarCheck,
  LucideChevronRight,
  LucideExternalLink,
  LucidePencil,
  LucidePlus,
  LucideTrophy,
} from '@lucide/angular';
import {
  eventCompany,
  guessKind,
  igdbEventFields,
  igdbIdOf,
} from '../../../../api/_lib/igdb-events.js';
import { eventEnd } from '../../../../api/_lib/models.js';
import { daysBetween } from '../../../../api/_lib/release.js';
import { today } from '../../core/dates';
import { BrowseService } from '../../core/browse';
import { EventsService } from '../../core/events.service';
import {
  awardIconUrl,
  eventAwards,
  IgdbService,
  type AwardCategory,
  type EventDetails,
} from '../../core/igdb';
import { LibraryService } from '../../core/library.service';
import { PageTitle } from '../../core/page-title';
import { Cover } from '../../shared/cover';
import {
  CardGrid,
  gameMarks,
  yearOf,
  type GridCard,
  type GridFilter,
} from '../../shared/card-grid';
import { EventArt } from '../../shared/event-art';
import { EventSheet } from '../../shared/event-sheet';
import { localDate } from '../calendar/calendar-groups';

const DAY_TIME = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
/** "Thu 3 Sep 2026, 16:00" */
const dayTime = (ms: number) => DAY_TIME.format(ms).replace(',', '');

/**
 * A gaming event: its logo, name, start and end in your time, the games shown at it, and when
 * it was listed. Events from IGDB are added to your calendar (or removed) here; ones you made
 * yourself are edited here.
 */
@Component({
  selector: 'app-event',
  imports: [
    RouterLink,
    NgTemplateOutlet,
    CardGrid,
    Cover,
    EventArt,
    LucideCalendarCheck,
    LucideChevronRight,
    LucideExternalLink,
    LucidePencil,
    LucidePlus,
    LucideTrophy,
  ],
  template: `
    @if (view(); as e) {
      <article>
        <!-- IGDB's logo is wide; an event of your own gets its host's icon. -->
        @if (e.logoId) {
          <app-event-art
            class="aspect-video rounded-[10px]"
            [logoId]="e.logoId"
            [kind]="e.kind"
            size="screenshot_big"
            [eager]="true"
          />
        } @else {
          <app-event-art class="size-20 rounded-[14px]" [kind]="e.kind" [iconSize]="80" />
        }

        <h1 class="mt-4 text-[24px] leading-7.25 font-bold tracking-[0.005em] text-balance">
          {{ e.title }}
        </h1>
        @if (e.starts) {
          <p class="num mt-1 text-[15px] leading-5 text-muted">
            {{ e.starts }}
            @if (e.state) {
              <span [class.text-accent]="!e.over"> · {{ e.state }}</span>
            }
          </p>
        }
        <!-- The calendar needs a date: an IGDB event without one can't be added. -->
        @if (stored()) {
          <p class="mt-2 flex items-center gap-1.5 text-[15px] leading-5 text-muted">
            <svg lucideCalendarCheck [size]="15" [strokeWidth]="2" class="shrink-0"></svg>
            {{ e.over ? 'In your Library' : 'In your Calendar' }}
          </p>
        } @else if (details.data() && e.starts) {
          <button type="button" class="button-primary mt-5" (click)="add()">
            <svg lucidePlus [size]="20" [strokeWidth]="2.5"></svg>
            {{ e.over ? 'Add to Library' : 'Add to Calendar' }}
          </button>
        }

        @if (e.company || e.starts || e.listed) {
          <div class="grouped mt-6">
            <!-- Who holds it (read from its name), opening the company's page. -->
            @if (e.company; as company) {
              <a [routerLink]="['/company', company.id]" class="row">
                <span class="shrink-0">Company</span>
                <span class="row-value min-w-0 truncate">{{ company.name }}</span>
                <svg
                  lucideChevronRight
                  [size]="18"
                  [strokeWidth]="2.25"
                  class="-mr-1 shrink-0 text-faint"
                ></svg>
              </a>
            }
            @if (e.starts) {
              <div class="row">
                <span class="flex-1">Starts</span>
                <span class="row-value num">{{ e.starts }}</span>
              </div>
            }
            @if (e.ends) {
              <div class="row">
                <span class="flex-1">Ends</span>
                <span class="row-value num">{{ e.ends }}</span>
              </div>
            }
            @if (e.listed) {
              <div class="row">
                <span class="flex-1">{{ e.listedLabel }}</span>
                <span class="row-value num">{{ e.listed }}</span>
              </div>
            }
          </div>
        }
        @if (e.starts) {
          <p class="group-footer">Times are in your time zone.</p>
        }

        @if (e.description) {
          <!-- Folded: the first paragraph, up to four lines. -->
          <p
            class="mt-5 text-[15px] leading-5 whitespace-pre-line text-muted"
            [class.line-clamp-4]="!wholeText()"
          >
            {{ wholeText() ? e.description : e.intro }}
          </p>
          @if (!wholeText() && (e.intro !== e.description || e.description.length > 220)) {
            <button
              type="button"
              class="mt-1 text-[15px] leading-5 text-accent active:opacity-60"
              (click)="wholeText.set(true)"
            >
              More
            </button>
          }
        }

        @if (e.links.length) {
          <div class="grouped mt-6">
            @for (link of e.links; track link.url) {
              <a [href]="link.url" target="_blank" rel="noopener" class="row text-accent">
                <span class="flex-1">{{ link.label }}</span>
                <svg
                  lucideExternalLink
                  [size]="16"
                  [strokeWidth]="2"
                  class="shrink-0 text-faint"
                ></svg>
              </a>
            }
          </div>
        }

        <!-- An awards show: its games and its results, one tab each (Awards first). -->
        @if (awards().length && games().length) {
          <div class="segmented mt-6" role="tablist" aria-label="Show">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="shownTab() === 'games'"
              (click)="setTab('games')"
            >
              Games shown
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="shownTab() === 'awards'"
              (click)="setTab('awards')"
            >
              Awards
            </button>
          </div>
        }

        @if (shownTab() === 'games' && games().length) {
          <section aria-label="Games shown">
            <app-card-grid
              title="Games shown"
              [cards]="games()"
              [filters]="gameFilters"
              [initial]="15"
              [resetKey]="id()"
            />
          </section>
        }

        @if (shownTab() === 'awards') {
          <!-- Each category's winner; its title opens the rest of the nominees. A category with
               no winner yet lists them all. A game opened here swipes through its category. -->
          @for (c of awards(); track c.id) {
            @let hasWinner = c.nominees[0].winner;
            @let others = hasWinner && c.nominees.some((n) => !n.winner);
            @let open = !hasWinner || opened().has(c.id);
            <section [attr.aria-label]="c.name">
              <!-- The category's name, after IGDB's icon for it when there is one. -->
              <ng-template #categoryName>
                <span class="flex min-w-0 items-center gap-2">
                  @if (c.iconId; as icon) {
                    <img
                      [src]="awardIconUrl(icon)"
                      alt=""
                      loading="lazy"
                      class="size-5 shrink-0 object-contain"
                    />
                  }
                  <span class="min-w-0">{{ c.name }}</span>
                </span>
              </ng-template>
              <h2 class="group-header">
                @if (others) {
                  <button
                    type="button"
                    class="flex w-full items-center justify-between gap-3 text-left uppercase active:opacity-60"
                    [attr.aria-expanded]="open"
                    (click)="toggleCategory(c.id)"
                  >
                    <ng-container [ngTemplateOutlet]="categoryName" />
                    <span
                      class="shrink-0 transition-transform duration-200"
                      [class.rotate-90]="open"
                      aria-hidden="true"
                    >
                      <svg lucideChevronRight [size]="16" [strokeWidth]="2.5" class="block"></svg>
                    </span>
                  </button>
                } @else {
                  <ng-container [ngTemplateOutlet]="categoryName" />
                }
              </h2>
              <div class="grouped">
                @for (n of open ? c.nominees : winnersOf(c); track n.game.id) {
                  <a
                    class="row active:bg-pressed"
                    [routerLink]="['/game', n.game.id]"
                    [attr.data-browse-id]="n.game.id"
                    [attr.aria-label]="n.winner ? n.game.name + ', Winner' : n.game.name"
                    (click)="browseFrom(c, n.game.id)"
                  >
                    <app-cover
                      class="w-10 shrink-0"
                      [coverId]="n.game.cover?.image_id"
                      [name]="n.game.name"
                    />
                    <span class="min-w-0 flex-1 truncate">{{ n.game.name }}</span>
                    @if (n.winner) {
                      <span
                        class="flex shrink-0 items-center gap-1 text-[15px] leading-5 text-accent"
                      >
                        <svg lucideTrophy [size]="16" [strokeWidth]="2.25"></svg>
                        Winner
                      </span>
                    }
                    <svg
                      lucideChevronRight
                      [size]="16"
                      [strokeWidth]="2.5"
                      class="shrink-0 text-faint"
                      aria-hidden="true"
                    ></svg>
                  </a>
                }
              </div>
            </section>
          }
        }

        @if (stored(); as mine) {
          <div class="grouped mt-8">
            @if (!mine.igdbId) {
              <button type="button" class="row text-accent" (click)="edit()">
                <svg lucidePencil [size]="18" [strokeWidth]="2" class="shrink-0"></svg>
                Edit event
              </button>
            } @else {
              <button type="button" class="row justify-center text-danger" (click)="remove()">
                {{ e.over ? 'Remove from Library' : 'Remove from Calendar' }}
              </button>
            }
          </div>
        }
      </article>
    } @else if (details.isError()) {
      <p class="grouped mt-6 px-4 py-3 text-[15px] leading-5 text-danger" role="alert">
        Couldn’t load this event. Check your connection and try again.
      </p>
    } @else if (details.isPending() && igdbId() !== null) {
      <div class="aspect-video animate-pulse rounded-[10px] bg-group"></div>
      <div class="mt-4 h-7 w-56 animate-pulse rounded-md bg-raised"></div>
    } @else {
      <p class="mt-16 text-center text-[15px] leading-5 text-muted">
        This event isn’t in your calendar any more.
      </p>
    }
  `,
})
export class EventPage {
  /** Route parameter: "igdb-1170" for an IGDB event, or the id of one you made. */
  readonly id = input.required<string>();
  /** Query parameter: the tab an awards show opens on ("games" or "awards", the default). */
  readonly tab = input<string | undefined>();

  private readonly igdb = inject(IgdbService);
  private readonly events = inject(EventsService);
  private readonly library = inject(LibraryService);
  private readonly sheet = inject(EventSheet);
  private readonly router = inject(Router);
  private readonly browse = inject(BrowseService);

  protected readonly igdbId = computed(() => igdbIdOf(this.id()));
  /** Your copy, if the event is in your calendar. */
  protected readonly stored = computed(() => this.events.byId().get(this.id()) ?? null);

  protected readonly details = injectQuery(() => ({
    queryKey: ['igdb-event', this.igdbId()],
    queryFn: () => this.igdb.event(this.igdbId()!),
    enabled: this.igdbId() !== null,
    staleTime: 60 * 60_000,
  }));

  protected readonly wholeText = signal(false);

  /** What the page shows: IGDB's latest when there is one, otherwise your copy. */
  protected readonly view = computed(() => {
    const d = this.details.data();
    const mine = this.stored();
    const event = (d ? igdbEventFields(d) : null) ?? mine;
    if (!event) return d ? undated(d) : null;

    const now = Date.now();
    const end = eventEnd(event);
    const over = end <= now;
    const days = daysBetween(today(), localDate(event.startsAt));
    const state = over
      ? 'Over'
      : event.startsAt <= now
        ? 'On now'
        : days <= 0
          ? 'Today'
          : days === 1
            ? 'Tomorrow'
            : `in ${days} days`;

    const official = d?.event_networks?.find((n) => n.network_type?.name === 'Official website');
    const links = [
      d?.live_stream_url
        ? { label: over ? 'Watch it again' : 'Watch live', url: d.live_stream_url }
        : null,
      official ? { label: 'Official website', url: official.url } : null,
      !d && event.link ? { label: 'Open link', url: event.link } : null,
    ].filter((l): l is { label: string; url: string } => !!l && l.url.startsWith('https://'));

    return {
      title: event.title,
      kind: event.kind,
      company: eventCompany(event),
      logoId: event.logoId ?? null,
      starts: dayTime(event.startsAt) as string | null,
      ends: event.durationMinutes ? dayTime(end) : null,
      over,
      state,
      description: d?.description?.trim() ?? '',
      intro: d?.description?.trim().split(/\n/)[0] ?? '',
      links,
      listedLabel: d ? 'Listed on IGDB' : 'Added',
      listed: d?.created_at
        ? SHORT_DATE.format(d.created_at * 1000)
        : !d && mine
          ? SHORT_DATE.format(mine.createdAt)
          : null,
    };
  });

  /**
   * The games shown at it as cards, yours first, then the rest, each A–Z: the year under each and
   * your status, to filter by upcoming, out, or in your library.
   */
  protected readonly games = computed((): GridCard[] => {
    const mine = this.library.byId();
    const now = Date.now() / 1000;
    return [...(this.details.data()?.games ?? [])]
      .sort(
        (a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || a.name.localeCompare(b.name),
      )
      .map((g) => {
        const tracked = mine.get(g.id);
        const out = !!g.first_release_date && g.first_release_date <= now;
        return {
          id: g.id,
          link: ['/game', g.id],
          name: g.name,
          coverId: g.cover?.image_id,
          line: yearOf(g.first_release_date),
          tags: [out ? 'out' : 'upcoming', ...(tracked ? ['mine'] : [])],
          ...gameMarks(tracked),
        };
      });
  });
  /** The award ceremony held at it: each category with its nominees. */
  protected readonly awards = computed(() => eventAwards(this.awardsQuery.data() ?? {}));
  /** Asked for apart from the details: if that fails, the page is as it is without awards. */
  private readonly awardsQuery = injectQuery(() => ({
    queryKey: ['igdb-event-awards', this.igdbId()],
    queryFn: () => this.igdb.awardsOfEvent(this.igdbId()!),
    enabled: this.igdbId() !== null,
    staleTime: 60 * 60_000,
    retry: false,
  }));

  /** Awards unless the address asks for the games; only the games without awards. */
  protected readonly shownTab = computed(() =>
    this.awards().length && this.tab() !== 'games' ? 'awards' : 'games',
  );

  /** Keeps the tab in the address, so Back returns to it. */
  protected setTab(tab: 'games' | 'awards'): void {
    void this.router.navigate([], { queryParams: { tab }, replaceUrl: true });
  }

  /** The award categories opened to show every nominee, not only the winner. */
  protected readonly opened = signal<ReadonlySet<number>>(new Set());
  protected readonly awardIconUrl = awardIconUrl;

  protected toggleCategory(id: number): void {
    const next = new Set(this.opened());
    if (!next.delete(id)) next.add(id);
    this.opened.set(next);
  }

  protected winnersOf(category: AwardCategory): AwardCategory['nominees'] {
    return category.nominees.filter((n) => n.winner);
  }

  /** Opening a nominee hands over its category's nominees, so its page swipes through them. */
  protected browseFrom(category: AwardCategory, id: number): void {
    const ids = category.nominees.map((n) => n.game.id);
    this.browse.start(ids, id, this.router.url);
  }

  protected readonly gameFilters: GridFilter[] = [
    { key: 'upcoming', title: 'Upcoming' },
    { key: 'out', title: 'Out' },
    { key: 'mine', title: 'In my library' },
  ];

  constructor() {
    // The top bar shows the event's name once you scroll past it.
    const pageTitle = inject(PageTitle);
    effect(() => pageTitle.override.set(this.view()?.title ?? null));
    inject(DestroyRef).onDestroy(() => pageTitle.override.set(null));

    // An event of your own that's deleted (in its sheet) has no page left: go back.
    let had = false;
    effect(() => {
      if (this.stored()) had = true;
      else if (had && this.igdbId() === null) {
        had = false;
        history.back();
      }
    });

    // Keep your copy current (a time that moved, a new logo).
    effect(() => {
      const mine = this.stored();
      const d = this.details.data();
      if (mine?.igdbId && d) this.events.refreshFromIgdb(mine, d);
    });
  }

  /** Your status for a game ("Wishlist", "Completed"), or the year it came out. */
  protected add(): void {
    const d = this.details.data();
    if (d) this.events.addFromIgdb(d);
  }

  protected remove(): void {
    const mine = this.stored();
    if (mine && confirm(`Remove ${mine.title}?`)) this.events.remove(mine);
  }

  /** Opens the sheet for an event of your own. */
  protected edit(): void {
    const mine = this.stored();
    if (mine) void this.sheet.edit(mine);
  }
}

/**
 * An IGDB event without a date (some award shows): what it says about itself, with no times, no
 * state and nothing to add to the calendar.
 */
function undated(d: EventDetails) {
  const official = d.event_networks?.find((n) => n.network_type?.name === 'Official website');
  const links = [
    d.live_stream_url ? { label: 'Watch', url: d.live_stream_url } : null,
    official ? { label: 'Official website', url: official.url } : null,
  ].filter((l): l is { label: string; url: string } => !!l && l.url.startsWith('https://'));
  const kind = guessKind(d.name) ?? 'other';
  return {
    title: d.name,
    kind,
    company: eventCompany({ title: d.name, kind, igdbId: d.id }),
    logoId: d.event_logo?.image_id ?? null,
    starts: null,
    ends: null,
    over: false,
    state: null,
    description: d.description?.trim() ?? '',
    intro: d.description?.trim().split(/\n/)[0] ?? '',
    links,
    listedLabel: 'Listed on IGDB',
    listed: d.created_at ? SHORT_DATE.format(d.created_at * 1000) : null,
  };
}
