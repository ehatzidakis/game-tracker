import {
  afterNextRender,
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
import { NgTemplateOutlet } from '@angular/common';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { injectQuery, QueryClient } from '@tanstack/angular-query-experimental';
import {
  LucideAward,
  LucideChevronRight,
  LucideExternalLink,
  LucidePlay,
  LucidePlus,
  LucideStar,
  LucideTrophy,
  LucideUsers,
} from '@lucide/angular';
import { eventCompany, igdbEventDocId } from '../../../../api/_lib/igdb-events.js';
import { psStoreUrlOf, releaseDatesOf } from '../../../../api/_lib/igdb-sync.js';
import {
  type TrophyCounts,
  MAX_PLAYING,
  completionLabel,
  cardArt,
  frameFor,
  type ArtFrame,
  copyLabel,
  copyOf,
  storeOf,
  HLTB_TIMES,
  isDlc,
  statusLabel,
  type Release,
} from '../../../../api/_lib/models.js';
import { PLATFORMS, platformIgdbId, type PlatformKey } from '../../../../api/_lib/platforms.js';
import { daysBetween, pickRelease } from '../../../../api/_lib/release.js';
import { trophiesFromMain, trophyDateOf } from '../../../../api/_lib/psn-groups.js';
import { frameStyle, ZOOM_MAX } from '../../core/art-frame';
import { countdown, isReleased, today } from '../../core/dates';
import { formatPlaytime, playedDlc, playedHours } from '../../core/playtime';
import {
  coverUrl,
  DLC_GAME_TYPES,
  dlcsOf,
  IgdbService,
  engineLinks,
  tagLinks,
  linksOf,
  awardIconUrl,
  gameAwards,
  remakeOf,
  seriesOf,
  type GameDetails,
  type GameSummary,
} from '../../core/igdb';
import { BrowseService } from '../../core/browse';
import { attachSwipe, reducedMotion, type SwipeDir } from '../../shared/swipe';
import { describeCheck, OpenCriticService } from '../../core/opencritic';
import { chooseEdition, saleEdition } from '../../../../api/_lib/ps-price-record.js';
import {
  editionRows,
  euros,
  historyRows,
  priceTag,
  PsPriceService,
  saleLines,
} from '../../core/ps-price';
import { remember, remembered } from '../../core/remembered';
import { PriceGraph } from './price-graph';
import type { OpenCriticScore } from '../../../../api/_lib/opencritic-match.js';
import { PLAYSTATION } from '../../shared/event-icon';
import { LibraryService } from '../../core/library.service';
import { PageAction } from '../../core/page-action';
import { PageTitle } from '../../core/page-title';
import { PushService } from '../../core/push.service';
import { ToastService } from '../../core/toast.service';
import {
  CardGrid,
  eventDateLine,
  gameMarks,
  yearOf,
  type GridCard,
  type GridFilter,
} from '../../shared/card-grid';
import { Cover } from '../../shared/cover';
import { ChoiceSheet } from '../../shared/choice-sheet';
import {
  DetailsSheet,
  parsePrice,
  type OwnScores,
  type SheetFields,
} from '../../shared/details-sheet';
import { Grow } from '../../shared/fit-content';
import { ScoreRing } from '../../shared/score-ring';
import { PsPlusIcon } from '../../shared/ps-plus-icon';
import { rememberSettingsTab } from '../settings/settings-tabs';

/** IGDB game types counted as remakes and remasters in a series (remake, remaster, expanded). */
const REMADE_TYPES = [8, 9, 10];
const COUNT = new Intl.NumberFormat('en-GB');

const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** One value in a game's cards: big, with a small caption under it. */
interface Stat {
  value: string;
  caption: string;
  /** Time played from PlayStation: its logo by the caption. */
  psn?: boolean;
}

@Component({
  selector: 'app-game',
  imports: [
    CardGrid,
    PriceGraph,
    Cover,
    NgTemplateOutlet,
    RouterLink,
    Grow,
    ScoreRing,
    PsPlusIcon,
    LucideStar,
    LucideUsers,
    LucideAward,
    LucideChevronRight,
    LucideExternalLink,
    LucidePlay,
    LucidePlus,
    LucideTrophy,
  ],
  templateUrl: './game.html',
  // Sideways swipes go to the next or previous game in the list you came from; the browser keeps
  // vertical scrolling.
  host: { class: 'relative block', style: 'touch-action: pan-y' },
})
export class GamePage {
  /** Route parameter: the IGDB game ID. */
  readonly id = input.required<string>();

  private readonly igdb = inject(IgdbService);
  private readonly openCriticService = inject(OpenCriticService);
  private readonly psPriceService = inject(PsPriceService);
  private readonly queryClient = inject(QueryClient);
  private readonly sheet = inject(ChoiceSheet);
  private readonly detailsSheet = inject(DetailsSheet);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly library = inject(LibraryService);
  protected readonly push = inject(PushService);

  /**
   * Shown beside another game's page while you swipe to it: just to look at. It doesn't swipe,
   * load ahead, name the top bar, write to your library or ask OpenCritic (the last answer on this
   * phone shows).
   */
  readonly preview = input(false);

  protected readonly gameId = computed(() => Number(this.id()));

  protected readonly details = injectQuery(() => ({
    queryKey: ['igdb-game', this.gameId()],
    queryFn: () => this.igdb.game(this.gameId()),
    enabled: Number.isInteger(this.gameId()),
    staleTime: 60 * 60_000,
  }));

  /**
   * The game beside the page while you swipe (shared/swipe.ts), as in Letterboxd: its whole page,
   * filling in as it loads. Null when there's none in view.
   */
  protected readonly peek = signal<{
    dir: SwipeDir;
    id: number;
    /** Where it sits on this page: the top of the scrolling area, so it shows whatever's scrolled. */
    top: number;
    height: number;
    padTop: string;
  } | null>(null);
  private readonly peekEl = viewChild<ElementRef<HTMLElement>>('peekEl');

  /** The gaming events IGDB says the game was shown at. */
  private readonly eventsQuery = injectQuery(() => ({
    queryKey: ['igdb-game-events', this.gameId()],
    queryFn: () => this.igdb.eventsOf(this.gameId()),
    enabled: Number.isInteger(this.gameId()),
    staleTime: 6 * 60 * 60_000,
  }));

  /**
   * OpenCritic's verdict. The server keeps it fresh, so it's fine to keep for a few hours here;
   * "can't ask right now" is asked again on the next visit. While asking, the last answer on this
   * phone shows, so the section doesn't pop in late.
   */
  private readonly openCriticQuery = injectQuery(() => ({
    queryKey: ['opencritic', this.gameId()],
    queryFn: () => this.openCriticService.score(this.gameId()),
    enabled: Number.isInteger(this.gameId()) && !this.preview(),
    staleTime: (query: { state: { data?: OpenCriticScore } }) =>
      query.state.data?.status === 'later' ? 0 : 6 * 60 * 60_000,
    retry: false,
    placeholderData: () => this.openCriticService.cachedScore(this.gameId()),
  }));

  /**
   * OpenCritic's daily allowance is used up and this game hasn't been looked up yet: "Back in
   * about 5 hours". Null otherwise.
   */
  protected readonly openCriticLimit = computed(() => {
    const score = this.openCriticQuery.data();
    if (score?.status !== 'later' || !score.limit) return null;
    if (!score.retryAt) return { when: 'tomorrow' };
    const hours = Math.ceil((score.retryAt - Date.now()) / 3_600_000);
    return {
      when: hours <= 1 ? 'within the hour' : `in about ${hours} hours`,
    };
  });

  /** Your copy, if the game is in your library. Works offline. */
  protected readonly tracked = computed(() => this.library.byId().get(this.gameId()));

  protected readonly name = computed(() => this.details.data()?.name ?? this.tracked()?.name ?? '');
  /** The cover: your library game's card art (the artwork you picked, else its cover), else IGDB's. */
  protected readonly cover = computed(() => {
    const t = this.tracked();
    if (t?.artworkId) return cardArt(t);
    const id = t?.coverId ?? this.details.data()?.cover?.image_id ?? null;
    return { id, artwork: false, frame: frameFor(t?.artworkFrame, id) };
  });
  protected readonly developer = computed(
    () =>
      this.tracked()?.developer ??
      this.details.data()?.involved_companies?.find((c) => c.developer)?.company?.name ??
      null,
  );
  /**
   * "Santa Monica Studio · Sony Interactive Entertainment", each opening its company page once
   * IGDB's details are in (id null until then). IGDB doesn't mark a main publisher, so it's the
   * first one that isn't also the developer; a self-published game shows one name.
   */
  protected readonly makers = computed(() => {
    const developer = this.developer();
    const companies = this.details.data()?.involved_companies ?? [];
    const developerId = companies.find((c) => c.developer && c.company?.name === developer)?.company
      ?.id;
    const publisher = companies.find(
      (c) => c.publisher && !c.developer && c.company && c.company.name !== developer,
    )?.company;
    return [
      developer ? { id: developerId ?? null, name: developer } : null,
      publisher ? { id: publisher.id ?? null, name: publisher.name } : null,
    ].filter((m) => m !== null);
  });
  /** The banner across the top: its picture, and your framing of it (when it is for this one). */
  protected readonly hero = computed(() => {
    const t = this.tracked();
    const id = heroIdOf(this.details.data(), t?.backgroundId);
    if (!id) return null;
    const frame = frameFor(t?.backgroundFrame, id);
    return { url: heroUrl(id, frame), style: frameStyle(frame) };
  });

  /**
   * Its makers cancelled it (IGDB's game status 6): "Cancelled" where the date would be, no
   * countdown, no pre-order or release alert. Whether it came out still goes by its date (IGDB
   * cancels some games after an early-access release).
   */
  protected readonly cancelled = computed(
    () => this.tracked()?.cancelled ?? this.details.data()?.game_status === 6,
  );
  /** What the header says under the name: the date, or Cancelled. */
  protected readonly releaseLabel = computed(() =>
    this.cancelled() ? 'Cancelled' : this.release().label,
  );
  /** The release for your platform (or your default platform if the game isn't added yet). */
  protected readonly release = computed<Release>(() => {
    const t = this.tracked();
    if (t) return { date: t.releaseDate, precision: t.releasePrecision, label: t.releaseLabel };
    const d = this.details.data();
    const platform = platformIgdbId(this.library.settings().defaultPlatform);
    return d
      ? pickRelease(releaseDatesOf(d), platform)
      : { date: null, precision: 'tbd', label: '' };
  });
  protected readonly countdown = computed(() =>
    this.cancelled()
      ? null
      : countdown({ releaseDate: this.release().date, releasePrecision: this.release().precision }),
  );
  protected readonly released = computed(() =>
    isReleased({ releaseDate: this.release().date, releasePrecision: this.release().precision }),
  );

  /**
   * The release dates the game had before, latest change first: "Was 26 May 2026 · delayed 177
   * days · changed 3 Sep 2026". Only moves seen since the app started saving them.
   */
  protected readonly earlierDates = computed(() => {
    const t = this.tracked();
    const history = t?.releaseHistory ?? [];
    const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
    return history
      .map((was, i) => {
        // What it changed to: the next entry, or the date the game has now.
        const next = history[i + 1] ?? { date: t!.releaseDate, precision: t!.releasePrecision };
        const exact = was.precision === 'day' && next.precision === 'day';
        const moved = exact && was.date && next.date ? daysBetween(was.date, next.date) : 0;
        return {
          key: was.changedAt,
          label: was.label,
          moved: moved > 0 ? `delayed ${days(moved)}` : moved < 0 ? `${days(-moved)} earlier` : '',
          changed: SHORT_DATE.format(was.changedAt),
        };
      })
      .reverse();
  });

  /** Our four platforms this game is on; all four if IGDB doesn't say. */
  protected readonly ourPlatforms = computed(() => {
    const on = new Set(
      this.details.data()?.platforms?.map((p) => p.id) ?? this.tracked()?.platforms ?? [],
    );
    const ours = PLATFORMS.filter((p) => on.has(p.igdbId));
    return ours.length ? ours : PLATFORMS;
  });
  protected readonly otherPlatforms = computed(() =>
    (this.details.data()?.platforms ?? [])
      .filter((p) => !PLATFORMS.some((ours) => ours.igdbId === p.id))
      .map((p) => p.abbreviation ?? p.name),
  );

  protected readonly genres = computed(
    () => this.details.data()?.genres?.map((g) => g.name) ?? this.tracked()?.genres ?? [],
  );

  /** "1 day before, at 13:00". */
  protected readonly alertWhen = computed(() => {
    const { notifyDaysBefore: days, notifyTime } = this.library.settings();
    const when = days === 0 ? 'On the day' : `${days} ${days === 1 ? 'day' : 'days'} before`;
    return `${when}, at ${notifyTime}`;
  });

  /** PlayStation has a playtime for this game: it fills in your hours, which can't be edited. */
  protected readonly hoursFromPsn = computed(
    () => (this.tracked()?.playstation?.playSeconds ?? 0) > 0,
  );

  /**
   * Which of your fields apply: hours once a game is out and yours (unless PlayStation has them),
   * how far you got once it's completed, purchase details once you own or pre-ordered it. Null
   * when none do.
   */
  protected readonly editableFields = computed<SheetFields | null>(() => {
    const t = this.tracked();
    if (!t) return null;
    const owned = t.status !== 'wishlist';
    const fields = {
      // A DLC's time is its main game's (PlayStation's), never typed in.
      hours: owned && this.released() && !this.hoursFromPsn() && t.parentId == null,
      completed: t.status === 'completed',
      purchase: owned || !!t.preordered,
    };
    return fields.hours || fields.completed || fields.purchase ? fields : null;
  });

  /** You played a DLC of this game's too, so its time includes it. */
  private readonly timeIncludesDlc = computed(() =>
    playedDlc(this.library.games()).has(this.tracked()?.igdbId ?? -1),
  );

  /**
   * Your progress, as big values with a small caption under each: when you completed it
   * ("6 Nov 2026" over "Completed") or your status, how far you got ("Main + sides"), and time played (PlayStation's, with its
   * logo, or yours). Only what there is.
   */
  protected readonly progress = computed((): Stat[] => {
    const t = this.tracked();
    if (!t) return [];
    const fields = this.editableFields() ?? { hours: false, completed: false, purchase: false };
    const stats: Stat[] = [];
    if (t.status === 'completed') {
      // The day you finished it, over "Completed" (or just "Completed" without a date).
      stats.push(
        t.completedAt
          ? { value: SHORT_DATE.format(t.completedAt), caption: 'Completed' }
          : { value: 'Completed', caption: 'Status' },
      );
      if (t.completion) {
        stats.push({ value: completionLabel(t.completion) ?? '', caption: 'Completion' });
      }
    } else if (t.status === 'backlog' && t.playing) {
      stats.push({ value: 'Playing', caption: 'Backlog' });
    } else {
      stats.push({ value: statusLabel(t.status), caption: 'Status' });
    }
    // None on a DLC: it's part of its main game's, whose caption says so.
    const played = formatPlaytime(playedHours(t));
    if (played && (this.hoursFromPsn() || fields.hours)) {
      // Too long for its column, so it breaks after the comma (a no-break space before DLC).
      const caption = this.timeIncludesDlc() ? 'Playtime, incl.\u00a0DLC' : 'Playtime';
      stats.push({ value: played, caption, psn: this.hoursFromPsn() });
    }
    return stats;
  });

  /** What you paid, where, when, and the copy: two by two, only what there is. */
  protected readonly purchase = computed((): Stat[] => {
    const t = this.tracked();
    if (!t || !this.editableFields()?.purchase) return [];
    const stats: Stat[] = [];
    if (t.pricePaid) stats.push({ value: `€${t.pricePaid.toFixed(2)}`, caption: 'Paid' });
    const store = storeOf(t);
    if (store) stats.push({ value: store, caption: 'Store' });
    if (t.orderedOn) {
      stats.push({
        value: SHORT_DATE.format(new Date(`${t.orderedOn}T12:00:00`)),
        caption: t.preordered ? 'Preordered' : 'Bought',
      });
    }
    // Your copy; with other purchase details but none chosen, Digital (as before copy types).
    const copy = copyOf(t);
    if (stats.length || copy || t.sold) {
      const type = copy ?? 'digital';
      stats.push({ value: copyLabel(type), caption: 'Copy' });
    }
    // Sold, for how much ("–" when no amount was given).
    if (t.sold) {
      stats.push({
        value: t.soldFor != null ? `€${t.soldFor.toFixed(2)}` : '–',
        caption: 'Sold for',
      });
    }
    return stats;
  });

  /** Your rating, in the scores card once a game is completed. */
  protected readonly myRating = computed(() => {
    const t = this.tracked();
    return t?.status === 'completed' ? { rating: t.rating } : null;
  });

  /**
   * Trophies from PlayStation: "37/54 · 72%" and how many of each grade you've earned (Platinum
   * only when the game has one). Null without a trophy list.
   */
  protected readonly trophies = computed(() => {
    const game = this.tracked();
    // A DLC you own shows its main game's full trophies (its own group's are in the row under).
    const fromMain = !!game && game.status !== 'wishlist' && trophiesFromMain(game);
    const t = (fromMain ? this.mainGame() : game)?.playstation?.trophies;
    if (!t) return null;
    const sum = (c: TrophyCounts) => c.bronze + c.silver + c.gold + c.platinum;
    const grades = (['platinum', 'gold', 'silver', 'bronze'] as const)
      .filter((grade) => t.defined[grade] > 0)
      .map((grade) => ({ grade, earned: t.earned[grade], of: t.defined[grade] }));
    return { earned: sum(t.earned), of: sum(t.defined), progress: t.progress, grades };
  });

  /** Platinum: a trophy next to the game's name. */
  protected readonly platinum = computed(() => {
    const t = this.tracked();
    return t?.status === 'completed' && t.completion === 'platinum';
  });

  /** Stores you've bought from before, then common ones, as suggestions. */
  protected readonly stores = this.library.stores;

  /**
   * A DLC or expansion: it links to its main game and lists no DLC or series of its own. Once in
   * your library it has a game's controls (since 2026-12-08).
   */
  protected readonly isDlcPage = computed(
    () =>
      this.tracked()?.parentId != null ||
      DLC_GAME_TYPES.includes(this.details.data()?.game_type ?? -1),
  );
  /** For DLC: the main game. */
  protected readonly parent = computed(() => {
    const p = this.details.data()?.parent_game;
    if (p) return { id: p.id, name: p.name };
    const t = this.tracked();
    return t?.parentId ? { id: t.parentId, name: t.parentName ?? '' } : null;
  });
  /** For DLC: its main game, when it's in your library. */
  private readonly mainGame = computed(() => {
    const id = this.tracked()?.parentId;
    return id != null ? (this.library.byId().get(id) ?? null) : null;
  });
  /** The Trophies card opens this game's Trophies page (a DLC's shows its main game's lists). */
  protected readonly trophiesLink = computed(() => ['/game', this.id(), 'trophies']);
  /**
   * A DLC you own: its main game's add-on trophy groups, to pick which is its, from every list
   * whose groups were read (the list shown first; a PS4 and a PS5 one, say). Null without any.
   */
  protected readonly dlcGroups = computed((): DlcGroupChoice[] | null => {
    const t = this.tracked();
    if (!t || t.parentId == null || t.status === 'wishlist') return null;
    const main = this.mainGame()?.playstation;
    const lists = [{ trophies: main?.trophies, groups: main?.groups }, ...(main?.otherLists ?? [])];
    const choices = lists.flatMap(({ trophies, groups }) =>
      trophies?.listId
        ? (groups ?? [])
            .filter((g) => g.id !== 'default')
            .map((g) => ({
              listId: trophies.listId!,
              platform: trophies.platform.split(',')[0],
              id: g.id,
              name: g.name,
            }))
        : [],
    );
    return choices.length ? choices : null;
  });
  /**
   * The group it has now, as list and group: picked (on a list, or by id on the one its trophies
   * are on for a pick from before lists were kept), else matched by the sync. Null for None.
   */
  private readonly dlcGroupNow = computed((): { listId?: string; id: string } | null => {
    const t = this.tracked();
    const own = t?.playstation?.trophies;
    if (t?.trophyGroupBy === 'manual') {
      if (!t.trophyGroupId) return null;
      return { listId: t.trophyGroupList ?? own?.listId, id: t.trophyGroupId };
    }
    return own?.groupId ? { listId: own.listId, id: own.groupId } : null;
  });
  /** The current group's choice in the picker. */
  private readonly dlcGroupChoice = computed(() => {
    const now = this.dlcGroupNow();
    const groups = this.dlcGroups();
    if (!now || !groups) return null;
    return (
      groups.find((g) => g.listId === now.listId && g.id === now.id) ??
      groups.find((g) => g.id === now.id) ??
      null
    );
  });
  /**
   * The group it has now with its progress when its trophies are that group's
   * ("Lazarus · 3/10"); "None" without one.
   */
  protected readonly dlcGroupName = computed(() => {
    const choice = this.dlcGroupChoice();
    if (!choice) return 'None';
    const own = this.tracked()?.playstation?.trophies;
    const sum = (c: TrophyCounts) => c.bronze + c.silver + c.gold + c.platinum;
    return own && own.groupId === choice.id && own.listId === choice.listId
      ? `${choice.name} · ${sum(own.earned)}/${sum(own.defined)}`
      : choice.name;
  });
  /**
   * A DLC you own whose main game isn't in your library, while PlayStation is linked: the main
   * game's name, to say why it gets no PlayStation trophies. Null otherwise.
   */
  protected readonly dlcWithoutPsn = computed(() => {
    const t = this.tracked();
    if (!t || t.parentId == null || t.status === 'wishlist') return null;
    if (!this.library.settings().psn || this.mainGame()) return null;
    return t.parentName ?? this.parent()?.name ?? null;
  });
  /** The Completed date its trophies give, as the sync works it out; null when they give none. */
  private readonly trophyDate = computed(() => {
    const t = this.tracked();
    return t ? trophyDateOf(t, this.library.games()) : null;
  });

  /**
   * Which of its main game's trophy groups a DLC is (or None): yours from then on, on the list
   * it was picked from. Each list's groups under its platform when there's more than one.
   */
  protected async pickTrophyGroup(groups: readonly DlcGroupChoice[]): Promise<void> {
    const t = this.tracked();
    if (!t) return;
    const several = new Set(groups.map((g) => g.listId)).size > 1;
    const keyOf = (g: DlcGroupChoice) => `${g.listId}/${g.id}`;
    const current = this.dlcGroupChoice();
    const picked = await this.sheet.choose(
      ['Which trophies are ', t.name, '’s?'],
      [
        ...groups.map((g) => ({
          key: keyOf(g),
          label: g.name,
          ...(several ? { group: g.platform } : {}),
        })),
        { key: 'none', label: 'None' },
      ],
      null,
      undefined,
      current ? keyOf(current) : 'none',
    );
    if (!picked) return;
    const group = groups.find((g) => keyOf(g) === picked);
    this.library.edit(t, {
      trophyGroupId: group?.id ?? null,
      trophyGroupList: group?.listId ?? null,
      trophyGroupBy: 'manual',
    });
  }

  /** For main games: their DLC and expansions, expansions first, as cards. */
  protected readonly dlcs = computed((): GridCard[] => {
    const d = this.details.data();
    if (!d) return [];
    const expansions = new Set((d.expansions ?? []).map((e) => e.id));
    return dlcsOf(d).map((g) => this.gameCard(g, [expansions.has(g.id) ? 'expansions' : 'dlc']));
  });
  protected readonly dlcFilters: GridFilter[] = [
    { key: 'expansions', title: 'Expansions' },
    { key: 'dlc', title: 'DLC' },
    { key: 'mine', title: 'In my library' },
  ];

  /** The awards it won, then the ones it was nominated for (see gameAwards). */
  protected readonly awards = computed(() => gameAwards(this.awardsQuery.data() ?? {}));
  /** "Awards · 2 won · 3 nominated", leaving out a part that's none. */
  protected readonly awardsHeading = computed(() => {
    const won = this.awards().filter((a) => a.won).length;
    const nominated = this.awards().length - won;
    return [
      'Awards',
      ...(won ? [`${won} won`] : []),
      ...(nominated ? [`${nominated} nominated`] : []),
    ].join(' · ');
  });
  protected readonly awardIconUrl = awardIconUrl;
  /** Asked for apart from the details: if that fails, the page just shows no awards. */
  /** Its editions (Deluxe, Collector's…), each opening to what it includes; most games have none. */
  private readonly editionsQuery = injectQuery(() => ({
    queryKey: ['igdb-game-editions', this.gameId()],
    queryFn: () => this.igdb.editionsOf(this.gameId()),
    staleTime: 60 * 60_000,
    retry: false,
  }));
  protected readonly editions = computed(() => this.editionsQuery.data() ?? []);
  /** The editions tapped on this visit: each tap flips one from how it started. */
  private readonly openEditions = signal<ReadonlySet<number>>(new Set());
  /** Folded at first, except a game's only edition, which starts open. */
  protected isEditionOpen(id: number): boolean {
    return this.openEditions().has(id) !== (this.editions().length === 1);
  }
  protected toggleEdition(id: number): void {
    this.openEditions.update((open) => {
      const next = new Set(open);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  private readonly awardsQuery = injectQuery(() => ({
    queryKey: ['igdb-game-awards', this.gameId()],
    queryFn: () => this.igdb.awardsOfGame(this.gameId()),
    staleTime: 60 * 60_000,
    retry: false,
  }));

  /**
   * Every event the game was shown at, earliest first (so the first is where it was revealed),
   * as cards opening the event's page, to filter by year or by company.
   */
  protected readonly shownAt = computed((): GridCard[] =>
    // The query asks only for dated events; a summary still may lack one.
    (this.eventsQuery.data() ?? []).flatMap((e) => {
      if (e.startsAt === null) return [];
      const year = String(new Date(e.startsAt).getFullYear());
      const company = eventCompany({ title: e.name, kind: 'other', igdbId: e.id });
      return {
        id: e.id,
        link: ['/event', igdbEventDocId(e.id)],
        name: e.name,
        event: { logoId: e.logoId, kind: 'other' },
        line: eventDateLine(e.startsAt),
        tags: [`year-${year}`, ...(company ? [`company-${company.name}`] : [])],
      } satisfies GridCard;
    }),
  );
  /** Its years (newest first) and companies (A–Z), as the Shown at filters. */
  protected readonly shownAtFilters = computed((): GridFilter[] => {
    const tags = new Set(this.shownAt().flatMap((c) => c.tags));
    const of = (prefix: string) =>
      [...tags].filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length));
    return [
      ...of('year-')
        .sort((a, b) => b.localeCompare(a))
        .map((y) => ({ key: `year-${y}`, title: y, group: 'Year' })),
      ...of('company-')
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ key: `company-${c}`, title: c, group: 'Company' })),
    ];
  });

  /**
   * A game as a card: the year under it (TBA without a date), your status and Platinum, and the
   * In my library filter when it's yours.
   */
  private gameCard(game: GameSummary, tags: string[]): GridCard {
    const mine = this.library.byId().get(game.id);
    return {
      id: game.id,
      link: ['/game', game.id],
      name: game.name,
      coverId: game.cover?.image_id,
      line: yearOf(game.first_release_date),
      tags: mine ? [...tags, 'mine'] : tags,
      ...gameMarks(mine),
    };
  }

  /** For a remake or remaster: the original, to link to. */
  protected readonly remake = computed(() => {
    const d = this.details.data();
    return d ? remakeOf(d) : null;
  });

  /** HowLongToBeat's search for this game (it has no API to ask directly). */
  protected readonly hltbUrl = computed(
    () => `https://howlongtobeat.com/?q=${encodeURIComponent(this.name())}`,
  );

  /**
   * The scores card: OpenCritic's Top Critic Average (its ring, opening the reviews), the players'
   * score from IGDB (OpenCritic has none), each replaced by a score typed in by hand in "Edit my
   * data" for games OpenCritic gets wrong, and your rating. Null without a critic or players'
   * score (an unreleased game): the card, and HowLongToBeat's, hide. While OpenCritic's daily
   * allowance is used up before the game was looked up, it shows saying when it comes back.
   */
  protected readonly scores = computed(() => {
    const score = this.openCriticQuery.data();
    const found = score?.status === 'found' ? score : null;
    const d = this.details.data();
    const count = (n: number, one: string) => `${COUNT.format(n)} ${n === 1 ? one : `${one}s`}`;

    // Typed in by hand: no link, and "Critics" / "Players" when how many wasn't typed in.
    const critics =
      found && (!found.manual || found.numTopCriticReviews) ? found.numTopCriticReviews : null;
    const critic = found
      ? {
          url: found.manual ? null : found.url,
          score: found.topCriticScore,
          count: critics,
          caption:
            found.topCriticScore === null && !found.manual
              ? 'No critics yet'
              : critics !== null
                ? count(critics, 'critic')
                : 'Critics',
          label:
            found.topCriticScore === null
              ? found.manual
                ? 'No critic score'
                : 'OpenCritic: not enough critic reviews yet'
              : `${found.manual ? 'Critic score' : 'OpenCritic'} ${found.topCriticScore}${
                  critics !== null ? `, ${count(critics, 'critic')}` : ''
                }`,
        }
      : null;

    const own = found?.playerScore != null ? found : null;
    const igdbCount = d?.rating && d.rating_count ? d.rating_count : 0;
    const playerScore = own ? own.playerScore! : igdbCount ? Math.round(d!.rating!) : null;
    const users = own ? (own.playerCount ?? null) : igdbCount || null;
    const players =
      playerScore === null
        ? null
        : {
            score: playerScore,
            count: users,
            /** Just the number, by the people icon. */
            caption: users !== null ? COUNT.format(users) : 'Players',
            label: `${own ? 'User score' : 'Players'} ${playerScore}${
              users !== null ? `, ${count(users, 'player')}` : ''
            }`,
          };

    const mine = this.myRating();
    const hasScore = critic?.score != null || players !== null;
    if (!hasScore && !mine?.rating && !this.openCriticLimit()) return null;
    return { critic: hasScore ? critic : null, players, mine, hasScore };
  });

  /**
   * HowLongToBeat's three times, under the scores, as typed in from it in "Edit my data" (which
   * has the link to its search): "–" for one not typed in, none at all: no card.
   */
  protected readonly hltb = computed(() => {
    const times = this.tracked()?.hltb;
    if (!times || !Object.values(times).some((t) => t)) return null;
    return HLTB_TIMES.map((t) => ({ label: t.label, value: formatPlaytime(times[t.key]) || '–' }));
  });

  /** Screenshots, in a strip that scrolls sideways (inside itself). */
  protected readonly screenshots = computed(() => this.details.data()?.screenshots ?? []);
  /** Trailers and gameplay videos from YouTube, in IGDB's order. */
  protected readonly videos = computed(() =>
    (this.details.data()?.videos ?? []).filter((v) => /^[\w-]{6,20}$/.test(v.video_id)),
  );
  /** The video playing (in place of its thumbnail), by YouTube id. */
  protected readonly playingVideo = signal<string | null>(null);
  protected videoEmbed(id: string): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
    );
  }

  /** Other games in the same series, as cards: main games, or remakes and remasters. */
  protected readonly series = computed(() => {
    const d = this.details.data();
    const s = d ? seriesOf(d) : null;
    if (!s) return null;
    const cards = s.games.map((g) => {
      const type = (g as { game_type?: number }).game_type ?? 0;
      return this.gameCard(g, [REMADE_TYPES.includes(type) ? 'remakes' : 'main']);
    });
    return { id: s.id, name: s.name, cards };
  });
  protected readonly seriesFilters: GridFilter[] = [
    { key: 'main', title: 'Main games' },
    { key: 'remakes', title: 'Remakes and remasters' },
    { key: 'mine', title: 'In my library' },
  ];
  /**
   * Screenshots, Videos, Details, Editions and Links start folded on every game; tap the heading
   * to open.
   */
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  protected isOpen(section: string): boolean {
    return this.opened().has(section);
  }
  protected toggleOpen(section: string): void {
    this.opened.update((open) => {
      const next = new Set(open);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }

  /** Genres, themes, modes, publisher, engine and age rating. */
  protected readonly facts = computed(() => {
    const d = this.details.data();
    const list = (items?: { name: string }[]) => (items ?? []).map((i) => i.name).join(', ');
    const pegi = d?.age_ratings?.find((a) => a.organization?.name === 'PEGI')?.rating_category;
    const publishers = (d?.involved_companies ?? [])
      .filter((c) => c.publisher && c.company)
      .map((c) => c.company!.name);
    return [
      // Before details load, the library's genre names, unlinked.
      { label: 'Genres', value: this.genres().join(', '), links: d ? tagLinks(d, 'genres') : [] },
      { label: 'Themes', value: list(d?.themes), links: d ? tagLinks(d, 'themes') : [] },
      { label: 'Modes', value: list(d?.game_modes) },
      { label: publishers.length > 1 ? 'Publishers' : 'Publisher', value: publishers.join(', ') },
      {
        label: (d?.game_engines?.length ?? 0) > 1 ? 'Engines' : 'Engine',
        value: list(d?.game_engines),
        links: d ? engineLinks(d) : [],
      },
      { label: 'Age rating', value: pegi ? `PEGI ${pegi.rating}` : '' },
    ].filter((f) => f.value);
  });

  /** Official website and stores. */
  protected readonly links = computed(() => {
    const d = this.details.data();
    return d ? linksOf(d) : [];
  });
  /**
   * The PlayStation Store page for the logo under the name, the first that exists of: the price
   * view's `storeUrl` (the Greek page the price comes from), IGDB's link (your library copy's
   * while the details load), for a DLC the main game's link from your library, else null.
   */
  protected readonly psStoreUrl = computed(() => {
    // The Greek page the price comes from wins (a DLC's add-on, else its main game's concept);
    // else IGDB's link; else a DLC borrows its main game's link from your library.
    const fromPrice = this.priceQuery.data()?.storeUrl;
    if (fromPrice) return fromPrice;
    const d = this.details.data();
    const own = d ? psStoreUrlOf(d) : (this.tracked()?.psStoreUrl ?? null);
    return own ?? this.mainGame()?.psStoreUrl ?? null;
  });

  /** On PS4 or PS5 (IGDB's platforms, or your copy's while they load): the store has a price. */
  private readonly onPlayStation = computed(() => {
    const ids = this.details.data()?.platforms?.map((p) => p.id) ?? this.tracked()?.platforms ?? [];
    return ids.some((id) => id === platformIgdbId('ps5') || id === platformIgdbId('ps4'));
  });
  /** Its Greek PS Store price and history. Asked on its own: if it fails, nothing shows. */
  private readonly priceQuery = injectQuery(() => ({
    queryKey: ['ps-price', this.gameId()],
    queryFn: () => this.psPriceService.price(this.gameId()),
    enabled: Number.isInteger(this.gameId()) && !this.preview() && this.onPlayStation(),
    staleTime: 60 * 60_000,
    retry: false,
  }));
  /** Whether the PlayStation account has PS Plus: false greys the Plus prices (unknown counts as yes). */
  protected readonly hasPlus = computed(() => this.library.settings().psn?.plus);
  /** The edition picked on this visit for a game that isn't in your library (yet). */
  protected readonly pagePick = signal<string | null>(null);
  /** The edition tapped on this visit: it's shown even while another edition is on sale. */
  private readonly tapped = signal<string | null>(null);
  /**
   * The edition the header, sale lines and history are about: while any edition is on sale for
   * you, the one with the biggest sale (your pick isn't changed, and comes back when the sale
   * ends); else your pick, else the default. An edition tapped on this visit always wins.
   */
  private readonly shownEdition = computed(() => {
    const view = this.priceQuery.data();
    if (!view) return null;
    const tapped = this.tapped();
    if (tapped) return chooseEdition(view.editions, view.defaultProductId, tapped);
    const pick = this.tracked()?.psEdition ?? this.pagePick();
    return (
      saleEdition(view.editions, view.defaultProductId, pick, Date.now(), this.hasPlus()) ??
      chooseEdition(view.editions, view.defaultProductId, pick)
    );
  });
  /** The panel's edition list (two or more priced editions), with the shown one marked. */
  protected readonly editionRows = computed(() =>
    editionRows(this.priceQuery.data(), this.shownEdition()?.productId ?? null, this.name()),
  );
  /**
   * Prices for owned games turned off in Settings: a library game outside the Wishlist shows no
   * price (its store button stays). Wishlist games and games not in the library keep theirs.
   */
  private readonly priceHidden = computed(() => {
    const game = this.tracked();
    return this.library.settings().ownedPrices === false && !!game && game.status !== 'wishlist';
  });
  protected readonly priceTag = computed(() =>
    this.priceHidden() ? null : priceTag(this.shownEdition(), this.hasPlus()),
  );
  protected readonly saleLines = computed(() => saleLines(this.shownEdition()));
  protected readonly historyRows = computed(() => historyRows(this.shownEdition()));
  protected readonly priceCurrent = computed(() => this.shownEdition()?.current ?? null);
  protected readonly priceHistory = computed(() => this.shownEdition()?.history ?? []);
  /** The price history as a list or a graph; the last choice is kept on this device. */
  protected readonly priceView = signal(remembered('price-view', 'list', ['list', 'graph']));
  protected setPriceView(view: 'list' | 'graph'): void {
    this.priceView.set(view);
    remember('price-view', view);
  }
  protected readonly graphShown = computed(
    () => this.priceView() === 'graph' && this.priceHistory().length > 0,
  );
  /** A PS4/PS5 game's price is on its way: the button row keeps its room so nothing moves. */
  protected readonly priceSlot = computed(
    () =>
      this.onPlayStation() && !this.preview() && !this.priceHidden() && this.priceQuery.isPending(),
  );
  /** The price panel under the header; folded on every visit. */
  protected readonly priceOpen = signal(false);
  /**
   * Keeps the logo's room while IGDB's details load, for a library game on PlayStation whose copy
   * doesn't have the store page yet (stored before it was copied), so the name doesn't jump up.
   */
  protected readonly psStoreSlot = computed(() => {
    const t = this.tracked();
    return (
      !!t &&
      t.psStoreUrl === undefined &&
      this.details.isPending() &&
      t.platforms.some((p) => p === platformIgdbId('ps5') || p === platformIgdbId('ps4'))
    );
  });

  protected readonly maxPlaying = MAX_PLAYING;
  protected readonly coverUrl = coverUrl;
  protected readonly formatPlaytime = formatPlaytime;
  protected readonly euros = euros;
  protected readonly playstationLogo = PLAYSTATION;

  private readonly browse = inject(BrowseService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Swiping to the games either side, when you came from a list (core/browse.ts).
    afterNextRender(() => {
      if (this.preview()) return;
      const detach = attachSwipe(this.host.nativeElement, {
        neighbours: () => this.browse.neighbours(this.gameId()),
        canStart: (target) =>
          !target.closest('.shots, dialog, input, textarea, select, [role="slider"]') &&
          !document.querySelector('dialog[open]'),
        go: (dir, dx) => this.swipeTo(dir, dx),
        peek: (dir) => this.showPeek(dir),
      });
      this.destroyRef.onDestroy(detach);
    });
    // The games either side load ahead, artwork too, so a swipe lands on a ready page.
    effect(() => {
      if (this.preview()) return;
      const { prev, next } = this.browse.neighbours(this.gameId());
      for (const id of [next, prev]) if (id !== null) void this.loadAhead(id);
    });

    // The top bar shows the game's name once you scroll past the artwork.
    const pageTitle = inject(PageTitle);
    effect(() => {
      if (!this.preview()) pageTitle.override.set(this.name() || null);
    });
    // And three dots, opposite Back, for a game in your library.
    const pageAction = inject(PageAction);
    const edit = { label: 'Edit my data', run: () => void this.editMyData() };
    const editable = computed(() => !!this.tracked());
    effect(() => {
      if (!this.preview()) pageAction.action.set(editable() ? edit : null);
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.preview()) return;
      pageTitle.override.set(null);
      pageAction.action.set(null);
    });

    // Going from a game to one of its DLC reuses this screen: start it fresh.
    effect(() => {
      this.gameId();
      this.opened.set(new Set());
      this.openEditions.set(new Set());
      this.priceOpen.set(false);
      this.pagePick.set(null);
      this.tapped.set(null);
      this.playingVideo.set(null);
    });

    // Keep your copy of the IGDB data current (e.g. a release date that moved).
    effect(() => {
      const t = this.tracked();
      const d = this.details.data();
      if (t && d && !this.preview()) this.library.refresh(t, d);
    });
  }

  /** Puts the game on the `dir` side beside the page, level with what's in view; null hides it. */
  private showPeek(dir: SwipeDir | null): void {
    const { prev, next } = this.browse.neighbours(this.gameId());
    const id = dir === 'next' ? next : dir === 'prev' ? prev : null;
    const main = this.host.nativeElement.closest('main');
    if (!dir || id === null || !main) return this.peek.set(null);
    const top =
      main.getBoundingClientRect().top - this.host.nativeElement.getBoundingClientRect().top;
    this.peek.set({
      dir,
      id,
      top,
      height: main.clientHeight,
      padTop: getComputedStyle(main).paddingTop,
    });
  }

  /**
   * Scrolls this page to its top, out of sight, keeping the game beside it where it is: the new
   * game then starts at the top (as the shell would scroll it) with no jump in the one in view.
   */
  private toTop(): void {
    const main = this.host.nativeElement.closest('main');
    const peekEl = this.peekEl()?.nativeElement;
    if (!main || !peekEl) return;
    main.scrollTop = 0;
    const top =
      main.getBoundingClientRect().top - this.host.nativeElement.getBoundingClientRect().top;
    // Straight onto the element as well: the signal only reaches it at the next change detection.
    peekEl.style.top = `${top}px`;
    this.peek.update((p) => p && { ...p, top });
  }

  /**
   * The page slides off the way you swiped, bringing the game beside it fully into view; that game
   * then takes this page's place (replacing it in the history, so Back still goes to the list), at
   * its top, right where the one beside it was.
   */
  private async swipeTo(dir: SwipeDir, dx: number): Promise<void> {
    const { prev, next } = this.browse.neighbours(this.gameId());
    const to = dir === 'next' ? next : prev;
    if (to === null) return;
    const el = this.host.nativeElement;
    // The whole width of the page, artwork included (it reaches past the page's side margins).
    const width = el.closest('main')?.clientWidth ?? window.innerWidth;
    const off = dir === 'next' ? -width : width;
    const motion = !reducedMotion() && typeof el.animate === 'function';
    // With no game beside the page (it wasn't measured), the new game slides in on its own.
    const peeking = this.peek() !== null;
    try {
      if (motion) await slide(el, dx, off, 240, 'cubic-bezier(0.2, 0.8, 0.2, 1)');
      if (peeking) this.toTop();
      this.browse.moved(to);
      await this.router.navigate(['/game', to], { replaceUrl: true });
      // Two frames: the new game has rendered, at the top, before it takes the place of the one
      // beside the page.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (motion && !peeking) await slide(el, -off, 0, 260, 'cubic-bezier(0.2, 0.8, 0.2, 1)');
    } finally {
      el.style.transform = '';
      this.peek.set(null);
    }
  }

  /** A game either side: its details, artwork, events and awards, so its page shows ready. */
  private async loadAhead(id: number): Promise<void> {
    void this.queryClient
      .prefetchQuery({
        queryKey: ['igdb-game-events', id],
        queryFn: () => this.igdb.eventsOf(id),
        staleTime: 6 * 60 * 60_000,
      })
      .catch(() => undefined);
    void this.queryClient
      .prefetchQuery({
        queryKey: ['igdb-game-editions', id],
        queryFn: () => this.igdb.editionsOf(id),
        staleTime: 60 * 60_000,
        retry: false,
      })
      .catch(() => undefined);
    void this.queryClient
      .prefetchQuery({
        queryKey: ['igdb-game-awards', id],
        queryFn: () => this.igdb.awardsOfGame(id),
        staleTime: 60 * 60_000,
        retry: false,
      })
      .catch(() => undefined);
    const d = await this.queryClient
      .fetchQuery({
        queryKey: ['igdb-game', id],
        queryFn: () => this.igdb.game(id),
        staleTime: 60 * 60_000,
      })
      .catch(() => null);
    const t = this.library.byId().get(id);
    const heroId = heroIdOf(d, t?.backgroundId);
    if (heroId) new Image().src = heroUrl(heroId, frameFor(t?.backgroundFrame, heroId));
  }

  protected async add(): Promise<void> {
    const d = this.details.data();
    if (!d) return;
    const dlc = this.isDlcPage();
    const choice = await this.sheet.addTo(d.name, this.released() ? 'backlog' : 'wishlist', dlc);
    if (!choice) return;
    const pick = this.pagePick();
    const parent = dlc ? this.parent() : null;
    if (pick) this.library.add(d, choice.status, choice.completion, parent, { psEdition: pick });
    else this.library.add(d, choice.status, choice.completion, parent);
  }

  /** Picks the edition the price is about: saved on a library game, held for the visit otherwise. */
  protected pickEdition(productId: string): void {
    this.tapped.set(productId);
    const t = this.tracked();
    if (t) this.library.edit(t, { psEdition: productId });
    else this.pagePick.set(productId);
  }

  /**
   * Playing on or off. With MAX_PLAYING games already on, asks which one to stop (Cancel leaves
   * everything as it was).
   */
  protected async togglePlaying(): Promise<void> {
    const t = this.tracked();
    if (!t) return;
    if (t.playing) return this.library.setPlaying(t, false);
    const others = this.library
      .games()
      .filter((g) => g.playing && g.status === 'backlog' && g.igdbId !== t.igdbId);
    if (others.length >= MAX_PLAYING) {
      const stop = await this.sheet.choose(
        [`You're playing ${others.length} games. Stop one to play `, t.name, '?'],
        others.map((g) => ({ key: String(g.igdbId), label: g.name })),
      );
      const game = others.find((g) => String(g.igdbId) === stop);
      if (!game) return;
      this.library.setPlaying(game, false);
    }
    const now = this.tracked();
    if (now) this.library.setPlaying(now, true);
  }

  protected async togglePreorder(): Promise<void> {
    const t = this.tracked();
    if (!t) return;
    const on = !t.preordered;
    this.library.setPreordered(t, on);
    if (!on) return;
    const details = await this.detailsSheet.askPurchase(
      'preorder',
      t.name,
      today(),
      this.stores(),
      t.parentId != null,
    );
    const now = this.tracked();
    if (details && now) this.library.edit(now, details);
  }

  /**
   * "Edit my data" (the three dots in the top bar): status, rating, hours, how far you got and purchase
   * details in a sheet. The status and rating are only changed here.
   */
  protected async editMyData(): Promise<void> {
    const t = this.tracked();
    if (!t) return;
    const fields = this.editableFields() ?? { hours: false, completed: false, purchase: false };
    const data = await this.detailsSheet.edit(
      t,
      fields,
      today(),
      this.stores(),
      {
        status: t.status,
        rating: t.rating,
        released: this.released(),
        hoursFromPsn: this.hoursFromPsn(),
        preordered: !!t.preordered,
        dlc: t.parentId != null,
        completedAtManual: !!t.completedAtManual,
        trophyDated: this.trophyDate() != null,
      },
      {
        scores: { own: this.ownScores(), shown: this.shownScores() },
        hltbUrl: this.hltbUrl(),
        artworks: {
          cover: this.details.data()?.cover?.image_id ?? t.coverId,
          choices: (this.details.data()?.artworks ?? []).map((a) => a.image_id),
          current: t.artworkId ?? null,
          frame: t.artworkFrame ?? null,
        },
        backgrounds: {
          choices: (this.details.data()?.screenshots ?? []).map((s) => s.image_id),
          current: t.backgroundId ?? null,
          frame: t.backgroundFrame ?? null,
        },
        action: {
          label: 'Check OpenCritic now',
          busyLabel: 'Checking OpenCritic…',
          run: () => this.checkOpenCritic(t.igdbId),
        },
      },
    );
    const now = this.tracked();
    if (!data || !now) return;
    const { status, scores, ...edits } = data;
    // "Use PlayStation's date": the date shows now, not after the next sync.
    const trophyDate = this.trophyDate();
    if (edits.completedAtManual === false && trophyDate != null) edits.completedAt = trophyDate;
    if (scores) void this.saveScores(now.igdbId, scores);
    if (status && status !== now.status) {
      // Completing dates it from PlayStation's last played day (or today); leaving Backlog stops
      // "Playing".
      this.library.setStatus(now, status, edits.completion ?? undefined);
    }
    if (Object.keys(edits).length) this.library.edit(now, edits);
  }

  /** The scores typed in by hand for this game, with how many they're from, if it has them. */
  private ownScores(): OwnScores {
    const score = this.openCriticQuery.data();
    return score?.status === 'found' && score.manual
      ? {
          critic: score.topCriticScore,
          critics: score.numTopCriticReviews || null,
          players: score.playerScore,
          users: score.playerCount,
        }
      : { critic: null, critics: null, players: null, users: null };
  }

  /** The scores the game shows now, as hints in the empty score fields of "Edit my data". */
  private shownScores(): OwnScores {
    const s = this.scores();
    return {
      critic: s?.critic?.score ?? null,
      critics: s?.critic?.count ?? null,
      players: s?.players?.score ?? null,
      users: s?.players?.count ?? null,
    };
  }

  /** Saves scores typed in by hand (all empty: OpenCritic's again) and shows them at once. */
  private async saveScores(igdbId: number, own: OwnScores): Promise<void> {
    try {
      const score = await this.openCriticService.setOwnScores(igdbId, own);
      this.queryClient.setQueryData(['opencritic', igdbId], score);
      // The Library's covers show the new score next time they're asked.
      void this.queryClient.invalidateQueries({ queryKey: ['opencritic-scores'] });
    } catch {
      this.toast.error('Couldn’t save the scores. Try again in a moment.');
    }
  }

  /**
   * "Check OpenCritic now" (Edit my data): asks OpenCritic whatever the refresh schedule says, and
   * shows the answer on the page at once. Says how it went.
   */
  private async checkOpenCritic(igdbId: number): Promise<string> {
    const check = await this.openCriticService.check(igdbId);
    this.queryClient.setQueryData(['opencritic', igdbId], check.score);
    return describeCheck(check);
  }

  protected setNotes(event: Event): void {
    const t = this.tracked();
    const notes = (event.target as HTMLTextAreaElement).value;
    if (t && notes !== t.notes) this.library.edit(t, { notes });
  }

  protected toggleNotify(): void {
    const t = this.tracked();
    if (!t) return;
    const notify = !t.notify;
    this.library.edit(t, { notify });
    if (!notify) return;
    if (!this.push.enabledHere()) {
      rememberSettingsTab('alerts');
      this.toast.show('Alert saved. Turn on notifications in Settings to get it on this phone.');
    } else if (this.library.settings().releaseAlerts === false) {
      rememberSettingsTab('alerts');
      this.toast.show('Alert saved. Turn on Games with alerts in Settings to get it.');
    }
  }

  protected setPlatform(key: PlatformKey): void {
    const t = this.tracked();
    const d = this.details.data();
    if (!t || t.myPlatform === key) return;
    if (!d) {
      this.toast.error('Game details are still loading. Try again in a moment.');
      return;
    }
    this.library.setPlatform(t, d, key);
  }

  protected remove(): void {
    const t = this.tracked();
    if (!t || !confirm(`Remove ${t.name} from your library?`)) return;
    this.library.remove(t);
  }
}

/** One of a DLC's trophy groups to pick from: the list it's on and that list's platform. */
interface DlcGroupChoice {
  listId: string;
  platform: string;
  id: string;
  name: string;
}

/**
 * The artwork across the top of a game's page: the screenshot you picked, else the first one.
 * Screenshots first: IGDB "artworks" are often logos or text.
 */
function heroIdOf(d: GameDetails | null | undefined, picked?: string | null): string | null {
  return picked ?? d?.screenshots?.[0]?.image_id ?? d?.artworks?.[0]?.image_id ?? null;
}

/**
 * The banner's picture: a sharper size once your framing zooms it in past 1.25×. screenshot_huge,
 * not 1080p: it keeps the 16:9 crop the editor shows (1080p keeps the image's own shape).
 */
function heroUrl(id: string, frame: ArtFrame | null): string {
  const zoomed = Math.min(frame?.zoom ?? 1, ZOOM_MAX) > 1.25;
  return coverUrl(id, zoomed ? 'screenshot_huge' : 'screenshot_big');
}

/** Moves the page from one place to another along the x axis; resolves when it's there. */
function slide(
  el: HTMLElement,
  from: number,
  to: number,
  ms: number,
  easing: string,
): Promise<void> {
  el.style.transform = `translate3d(${to}px, 0, 0)`;
  return el
    .animate(
      [{ transform: `translate3d(${from}px, 0, 0)` }, { transform: `translate3d(${to}px, 0, 0)` }],
      { duration: ms, easing },
    )
    .finished.then(
      () => undefined,
      () => undefined,
    );
}
