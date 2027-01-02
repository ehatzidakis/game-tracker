import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injectable,
  signal,
  viewChild,
} from '@angular/core';
import {
  completionsFor,
  COPY_TYPES,
  frameFor,
  notBought,
  copyOf,
  HLTB_TIMES,
  STATUSES,
  type ArtFrame,
  type Completion,
  type CopyType,
  type HltbTimes,
  type Status,
  type TrackedGame,
} from '../../../api/_lib/models.js';
import { LucideCheck, LucideExternalLink } from '@lucide/angular';
import { Cover } from './cover';
import { coverUrl } from '../core/igdb';
import { SheetError, SheetErrorNote } from './sheet-error';
import type { OwnScores } from '../../../api/_lib/opencritic-match.js';
import { parsePlaytime, splitPlaytime } from '../core/playtime';
import { FitWidth } from './fit-content';
import { RatingSlider } from './rating-slider';
import { ArtAdjust } from './art-adjust';
import { reducedMotion } from './swipe';

/** Your own data about a game: what you paid, where and when, and how long you played. */
export interface MyData {
  pricePaid: number | null;
  boughtFrom: string | null;
  /** "YYYY-MM-DD" */
  orderedOn: string | null;
  /** Physical, digital, subscription or rent; null: not said. */
  copy: CopyType | null;
  /** Kept in step with copy (copy === 'physical'), for app versions that only know it. */
  physical: boolean;
  /** You sold it, and for how much (optional). Asked on a game's page once you own it. */
  sold: boolean;
  soldFor: number | null;
  hoursPlayed: number | null;
  /** Milliseconds. */
  completedAt: number | null;
  completion: Completion | null;
  hltb: HltbTimes | null;
}

export type { OwnScores };

/**
 * What "Edit my data" saves: your data, and the status and rating it also edits. `scores` only
 * when they changed.
 */
export type SheetResult = Partial<MyData> & {
  /** The Completed date was changed (true) or put back in step with PlayStation (false). */
  completedAtManual?: boolean;
  /** The card's art: an artwork's image id, or null for IGDB's cover. Only when it changed. */
  artworkId?: string | null;
  /** The page's background: a screenshot's image id. Only when it changed. */
  backgroundId?: string | null;
  /** How the card's art is framed (null: centred, unzoomed). Only when it changed. */
  artworkFrame?: ArtFrame | null;
  /** How the page's background is framed (null: centred, unzoomed). Only when it changed. */
  backgroundFrame?: ArtFrame | null;
  status?: Status;
  rating?: number | null;
  scores?: OwnScores;
};

/**
 * For "Edit my data" on a game's page: the status and rating are edited here too, and the other
 * fields follow the status you pick (purchase details once you own it, how far you got and the
 * rating once it's completed).
 */
export interface StatusEdit {
  status: Status;
  rating: number | null;
  released: boolean;
  /** PlayStation has the playtime, so it isn't typed in. */
  hoursFromPsn: boolean;
  preordered: boolean;
  /** The statuses offered (all of them when missing). */
  statuses?: readonly Status[];
  /** A DLC: How far you got has no Platinum. */
  dlc?: boolean;
  /** You set the completion date: it says so, with a way back to PlayStation's. */
  completedAtManual?: boolean;
  /** The date comes from PlayStation trophies (while it isn't yours). */
  trophyDated?: boolean;
}

/** Which fields the sheet asks for. */
export interface SheetFields {
  purchase: boolean;
  hours: boolean;
  /**
   * How far you got, and (for a game already Completed, in "Edit my data") the Completed date:
   * set when you complete it, kept in step with PlayStation trophies until you change it.
   */
  completed: boolean;
}

/**
 * A button under the fields that does something right away, without closing the sheet ("Check
 * OpenCritic now"). `run` answers with what to show under it.
 */
export interface SheetAction {
  label: string;
  busyLabel: string;
  run: () => Promise<string>;
}

/**
 * The scores in "Edit my data", for games OpenCritic gets wrong: the ones typed in before (if
 * any), and the ones the game shows now, as hints in the empty fields.
 */
export interface ScoresEdit {
  own: OwnScores;
  shown: OwnScores;
}

/** "Edit my data" on a game's page, beyond your own fields. */
export interface EditExtras {
  scores?: ScoresEdit;
  /** HowLongToBeat's search for the game, over its three times. */
  hltbUrl?: string;
  /** Under the scores: "Check OpenCritic now". */
  action?: SheetAction;
  /**
   * The card's art to pick: IGDB's cover, then its artworks; `current` is your pick (or null),
   * `frame` your saved framing (whichever image it's for).
   */
  artworks?: {
    cover: string | null;
    choices: readonly string[];
    current: string | null;
    frame: ArtFrame | null;
  };
  /** The page's background to pick: the game's screenshots; `current` and `frame` as above. */
  backgrounds?: { choices: readonly string[]; current: string | null; frame: ArtFrame | null };
}

interface SheetRequest {
  /** "Pre-order details", "Purchase details", "Your data". */
  title: string;
  name: string;
  /** "Preordered on" for pre-orders, "Bought on" otherwise. */
  dateLabel: string;
  /** A pre-order: you're buying it, so Copy has no Subscription. */
  preorder?: boolean;
  /**
   * A DLC (askPurchase; "Edit my data" says so in statusEdit): no hours, copy or store, which
   * can't differ (its main game's time, DLC, the PlayStation Store), and it's never sold.
   */
  dlc?: boolean;
  /** "Skip" when asked as you buy or pre-order, "Cancel" when editing. */
  dismiss: string;
  /** The button that saves: "Save", or "Add" when adding a game. */
  confirm?: string;
  fields: SheetFields;
  initial: Partial<MyData>;
  /** Present for "Edit my data": the status and rating, with what the fields depend on. */
  statusEdit?: StatusEdit;
  /** Stores you've used before, then common ones, as buttons. */
  stores: string[];
  today: string;
  extras?: EditExtras;
  resolve: (data: SheetResult | null) => void;
}

/**
 * Asks for or edits your data on a game, as a bottom sheet. Everything is optional. Resolves to
 * the fields it showed (to save), or null if you skip or cancel.
 */
@Injectable({ providedIn: 'root' })
export class DetailsSheet {
  readonly request = signal<SheetRequest | null>(null);

  /** When you pre-order a game or buy one that's out: what, where and when (all optional). */
  askPurchase(
    kind: 'preorder' | 'purchase',
    name: string,
    today: string,
    stores: string[],
    dlc = false,
  ): Promise<Partial<MyData> | null> {
    return this.open({
      title: kind === 'preorder' ? 'Pre-order details for ' : 'Purchase details for ',
      name,
      dateLabel: kind === 'preorder' ? 'Preordered on' : 'Bought on',
      preorder: kind === 'preorder',
      dlc,
      dismiss: 'Skip',
      fields: { purchase: true, hours: false, completed: false },
      initial: { orderedOn: today },
      stores,
      today,
    });
  }

  /**
   * "Edit my data" on a game's page: its status and rating, and the fields that apply, filled with
   * what you entered.
   */
  edit(
    game: TrackedGame,
    fields: SheetFields,
    today: string,
    stores: string[],
    statusEdit?: StatusEdit,
    extras?: EditExtras,
  ): Promise<SheetResult | null> {
    return this.open({
      title: 'Your data for ',
      extras,
      name: game.name,
      dateLabel: game.preordered ? 'Preordered on' : 'Bought on',
      preorder: !!game.preordered,
      dismiss: 'Cancel',
      fields,
      initial: {
        pricePaid: game.pricePaid ?? null,
        boughtFrom: game.boughtFrom ?? null,
        orderedOn: game.orderedOn ?? null,
        copy: copyOf(game),
        physical: copyOf(game) === 'physical',
        sold: !!game.sold,
        soldFor: game.soldFor ?? null,
        hoursPlayed: game.hoursPlayed,
        completedAt: game.completedAt,
        completion: game.completion,
        hltb: game.hltb ?? null,
      },
      statusEdit,
      stores,
      today,
    });
  }

  /**
   * Adding a PlayStation game to the library: where it goes (Backlog, Shelved or Completed; never
   * the Wishlist, you've played it) and your data on it, filled in with where it would go anyway.
   * PlayStation has its playtime.
   */
  addFromPsn(
    name: string,
    initial: { status: Status; completion: Completion | null },
    today: string,
    stores: string[],
  ): Promise<SheetResult | null> {
    return this.open({
      title: 'Add to Library: ',
      name,
      dateLabel: 'Bought on',
      dismiss: 'Cancel',
      confirm: 'Add',
      fields: { purchase: true, hours: false, completed: initial.status === 'completed' },
      initial: { completion: initial.completion, copy: null, physical: false },
      statusEdit: {
        status: initial.status,
        rating: null,
        released: true,
        hoursFromPsn: true,
        preordered: false,
        statuses: ['backlog', 'shelved', 'completed'],
      },
      stores,
      today,
    });
  }

  finish(data: SheetResult | null): void {
    this.request()?.resolve(data);
    this.request.set(null);
  }

  private open(request: Omit<SheetRequest, 'resolve'>): Promise<SheetResult | null> {
    this.request()?.resolve(null);
    return new Promise((resolve) => this.request.set({ ...request, resolve }));
  }
}

/** A score out of 100: "86" → 86. Empty → null. Anything else (or over 100) → undefined. */
export function parseScore(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d{1,3}$/.test(clean) && Number(clean) <= 100 ? Number(clean) : undefined;
}

/** How many: "1,234" or "1234" → 1234. Empty → null. Anything else → undefined. */
export function parseCount(text: string): number | null | undefined {
  const clean = text.trim().replace(/[,.\s]/g, '');
  if (clean === '') return null;
  return /^\d{1,9}$/.test(clean) && Number(clean) <= 100_000_000 ? Number(clean) : undefined;
}

/** "69,99" or "69.99" → 69.99. Empty → null. Anything else → undefined (invalid). */
export function parsePrice(text: string): number | null | undefined {
  const clean = text.trim().replace('€', '').replace(',', '.').trim();
  if (clean === '') return null;
  const price = Math.round(Number(clean) * 100) / 100;
  return Number.isFinite(price) && price >= 0 && price < 100_000 ? price : undefined;
}

/** Rendered once, in the shell. */
@Component({
  selector: 'app-details-sheet',
  imports: [
    FitWidth,
    RatingSlider,
    LucideExternalLink,
    LucideCheck,
    SheetErrorNote,
    Cover,
    ArtAdjust,
  ],
  template: `
    <dialog
      #dialog
      class="sheet m-0 mx-auto mt-auto w-full max-w-md bg-transparent p-0 text-label"
      aria-labelledby="details-sheet-title"
      (cancel)="$event.preventDefault(); sheet.finish(null)"
      (click)="onBackdropClick($event)"
    >
      @if (sheet.request(); as req) {
        <form
          class="px-2 pb-[max(env(safe-area-inset-bottom),8px)]"
          (submit)="save($event)"
          (input)="err.touched($event)"
          (click)="err.touched($event)"
        >
          <div class="grouped rounded-[14px]! bg-sheet! backdrop-blur-xl">
            <h2
              id="details-sheet-title"
              class="px-4 pt-3.5 pb-1 text-center text-[13px] leading-4.5 text-muted"
            >
              {{ req.title }}<span class="font-semibold">{{ req.name }}</span>
            </h2>
            <p class="px-4 pb-3 text-center text-[13px] leading-4.5 text-muted">
              All optional. Leave anything you don't know empty.
            </p>
            @if (req.statusEdit) {
              <!-- The status is only changed here, so it can't be changed by a stray tap. -->
              <div class="row flex-col items-stretch! gap-2! py-2.5!">
                <span id="sheet-status-label" class="text-[13px] leading-4.5 text-muted"
                  >Status</span
                >
                <div class="segmented" role="radiogroup" aria-labelledby="sheet-status-label">
                  @for (s of statusesFor(req.statusEdit); track s.key) {
                    <button
                      type="button"
                      role="radio"
                      class="text-[12.5px]!"
                      [attr.aria-checked]="status() === s.key"
                      (click)="status.set(s.key); err.clear()"
                    >
                      {{ s.label }}
                    </button>
                  }
                </div>
              </div>
            }
            @let fields = shownFields();
            <!-- 17px inputs: 16px or more stops iOS zooming in on focus. -->
            @if (fields.hours) {
              @let played = req.initial.hoursPlayed ? splitPlaytime(req.initial.hoursPlayed) : null;
              <div class="row" data-field="hours" [class.field-invalid]="err.field() === 'hours'">
                <span class="flex-1">Playtime</span>
                <label class="flex items-baseline gap-0.5">
                  <input
                    appFitWidth
                    name="hours"
                    type="text"
                    inputmode="numeric"
                    placeholder="0"
                    autocomplete="off"
                    aria-label="Hours"
                    class="num bg-transparent text-right text-[17px] outline-none"
                    [value]="played?.hours || ''"
                  />
                  <span class="text-muted">h</span>
                </label>
                <label class="ml-0.5 flex items-baseline gap-0.5">
                  <input
                    appFitWidth
                    name="minutes"
                    type="text"
                    inputmode="numeric"
                    placeholder="0"
                    autocomplete="off"
                    aria-label="Minutes"
                    class="num bg-transparent text-right text-[17px] outline-none"
                    [value]="played?.minutes || ''"
                  />
                  <span class="text-muted">m</span>
                </label>
              </div>
            }
            @if (fields.completed) {
              <div
                class="row flex-col items-stretch! gap-2! py-2.5!"
                data-field="completion"
                [class.field-invalid]="err.field() === 'completion'"
              >
                <span id="sheet-completion-label" class="text-[13px] leading-4.5 text-muted"
                  >How far you got</span
                >
                <div class="segmented" role="radiogroup" aria-labelledby="sheet-completion-label">
                  @for (c of completions(); track c.key) {
                    <button
                      type="button"
                      role="radio"
                      [attr.aria-checked]="completion() === c.key"
                      (click)="completion.set(c.key)"
                    >
                      {{ c.label }}
                    </button>
                  }
                </div>
              </div>
              <!-- Completed on: for a game already Completed (marking one Completed dates it).
                   Kept in step with PlayStation trophies until you change it. -->
              @if (req.statusEdit && req.initial.completedAt != null) {
                <label class="row">
                  <span class="flex-1">Completed on</span>
                  <input
                    name="completedOn"
                    type="date"
                    class="num rounded-lg bg-pressed px-2.5 py-1 text-[17px] outline-none scheme-dark"
                    [value]="completedDay()"
                    [max]="req.today"
                  />
                </label>
                @if (dateYours()) {
                  <p class="row py-2! text-[13px] leading-4.5 text-muted">
                    <span class="flex-1">Set by you</span>
                    @if (req.statusEdit.trophyDated) {
                      <button
                        type="button"
                        class="text-accent active:opacity-60"
                        (click)="backToPsn.set(true)"
                      >
                        Use PlayStation’s date
                      </button>
                    }
                  </p>
                } @else if (req.statusEdit.trophyDated) {
                  <p class="row py-2! text-[13px] leading-4.5 text-muted">
                    From your PlayStation trophies
                  </p>
                }
              }
              @if (req.statusEdit) {
                <!-- Slide along the bar (or tap), 1 to 10 in half points. -->
                @let shown = ratingPreview() ?? rating();
                <div class="row flex-col items-stretch! gap-2! py-2.5!">
                  <div class="flex items-baseline gap-3 text-[13px] leading-4.5 text-muted">
                    <span id="sheet-rating-label">Rating</span>
                    <span class="num ml-auto">
                      @if (shown) {
                        <span class="text-[17px] font-semibold text-label">{{ shown }}</span
                        >/10
                      } @else {
                        Slide to rate
                      }
                    </span>
                    @if (rating() && ratingPreview() === null) {
                      <button
                        type="button"
                        class="text-danger active:opacity-60"
                        (click)="rating.set(null)"
                      >
                        Clear
                      </button>
                    }
                  </div>
                  <app-rating-slider
                    class="px-1"
                    [value]="rating()"
                    (preview)="ratingPreview.set($event)"
                    (changed)="rating.set($event)"
                  />
                </div>
              }
            }
            @if (fields.purchase && !dlc()) {
              <!-- How you have it, first: Subscription and Rent hide the price, store and date
                   (you didn't buy it). Neither for a pre-order. A DLC's copy is always DLC. -->
              <div class="row flex-col items-stretch! gap-2! py-2.5!">
                <span id="sheet-copy-label" class="text-[13px] leading-4.5 text-muted">Copy</span>
                <div class="segmented" role="radiogroup" aria-labelledby="sheet-copy-label">
                  @for (c of copyTypesFor(req); track c.key) {
                    <button
                      type="button"
                      role="radio"
                      [attr.aria-checked]="copy() === c.key"
                      (click)="pickCopy(c.key)"
                    >
                      {{ c.label }}
                    </button>
                  }
                </div>
              </div>
            }
            @if (fields.purchase && !notBought(copy())) {
              <label class="row" data-field="price" [class.field-invalid]="err.field() === 'price'">
                <span class="flex-1">Price</span>
                <span class="flex items-baseline gap-0.5">
                  <span class="text-muted">€</span>
                  <input
                    appFitWidth
                    name="price"
                    type="text"
                    inputmode="decimal"
                    placeholder="0.00"
                    autocomplete="off"
                    class="num bg-transparent text-right text-[17px] outline-none"
                    [value]="req.initial.pricePaid != null ? req.initial.pricePaid.toFixed(2) : ''"
                  />
                </span>
              </label>
              <!-- A DLC is bought on the PlayStation Store: no store to pick. -->
              @if (!dlc()) {
                <label class="row">
                  <span class="shrink-0">Bought from</span>
                  <input
                    #store
                    name="store"
                    type="text"
                    placeholder="Store"
                    autocomplete="off"
                    class="min-w-0 flex-1 bg-transparent text-right text-[17px] outline-none"
                    [value]="req.initial.boughtFrom ?? ''"
                    (input)="storeText.set(store.value)"
                  />
                </label>
                <!-- Your stores and common ones, one tap to fill the field (or type any store). -->
                <div class="row flex-wrap gap-2! py-2.5!">
                  @for (s of req.stores.slice(0, 6); track s) {
                    <button
                      type="button"
                      class="rounded-full px-3 py-1 text-[15px] active:opacity-60"
                      [class]="
                        storeText() === s ? 'bg-accent-fill text-white' : 'bg-pressed text-label'
                      "
                      (click)="store.value = s; storeText.set(s)"
                    >
                      {{ s }}
                    </button>
                  }
                </div>
              }
              <label class="row">
                <span class="flex-1">{{ req.dateLabel }}</span>
                <input
                  name="ordered"
                  type="date"
                  class="num rounded-lg bg-pressed px-2.5 py-1 text-[17px] outline-none scheme-dark"
                  [value]="req.initial.orderedOn ?? ''"
                  [max]="req.today"
                />
              </label>
            }
            @if (fields.purchase) {
              <!-- Sold: on a game's page, once you own it, for a physical copy (only those can be
                   sold; picking another copy turns it off). A game marked sold before this still
                   shows it. It stays in its list, with a euro sign on its cover. -->
              @if (
                req.statusEdit &&
                !dlc() &&
                status() !== 'wishlist' &&
                (copy() === 'physical' || sold())
              ) {
                <div class="row">
                  <p id="sheet-sold-label" class="flex-1">Sold</p>
                  <button
                    type="button"
                    role="switch"
                    class="switch"
                    aria-labelledby="sheet-sold-label"
                    [attr.aria-checked]="sold()"
                    (click)="sold.set(!sold())"
                  >
                    <span></span>
                  </button>
                </div>
                @if (sold()) {
                  <label
                    class="row"
                    data-field="soldFor"
                    [class.field-invalid]="err.field() === 'soldFor'"
                  >
                    <span class="flex-1">Sold for</span>
                    <span class="flex items-baseline gap-0.5">
                      <span class="text-muted">€</span>
                      <input
                        appFitWidth
                        name="soldFor"
                        type="text"
                        inputmode="decimal"
                        placeholder="Optional"
                        autocomplete="off"
                        class="num bg-transparent text-right text-[17px] outline-none"
                        [value]="req.initial.soldFor != null ? req.initial.soldFor.toFixed(2) : ''"
                      />
                    </span>
                  </label>
                }
              }
            }
          </div>
          @let extras = req.extras;
          @let art = extras?.artworks;
          @let bg = extras?.backgrounds;
          <!-- Artwork shows with the cover alone too, so a game with no artworks can frame it. -->
          @let hasArt = !!art?.cover || !!art?.choices?.length;
          @let hasBg = !!bg?.choices?.length;
          @if (hasArt || hasBg) {
            <!-- The art card: Artwork (the card's art: IGDB's cover, then its artworks, each cropped as
                 the card shows it) and Background (the screenshot across the top of the game's page),
                 each a closed row whose Edit opens its pictures, one row at a time. The pictures are
                 in a box of one height however many there are (.art-box), scrolling inside it; the
                 art loads as it's scrolled to. Adjust, under the box, frames the image ticked in
                 its place. -->
            <div #artCard class="grouped mt-2 rounded-[14px]! bg-sheet! backdrop-blur-xl">
              @if (hasArt) {
                <div class="row">
                  <h3 class="flex-1">Artwork</h3>
                  <button
                    type="button"
                    class="-my-2.75 -mr-4 px-4 py-2.75 text-accent-raised active:opacity-60"
                    aria-controls="sheet-artwork"
                    [attr.aria-label]="(artOpen() === 'artwork' ? 'Close ' : 'Edit ') + 'artwork'"
                    [attr.aria-expanded]="artOpen() === 'artwork'"
                    (click)="toggleArt('artwork')"
                  >
                    {{ artOpen() === 'artwork' ? 'Close' : 'Edit' }}
                  </button>
                </div>
              }
              @if (hasArt && artOpen() === 'artwork') {
                <div id="sheet-artwork" class="px-4 pb-4">
                  @if (adjusting() === 'artwork') {
                    <!-- The editor loads on first use, kept out of the app's first download; until
                       then a box the size of its frame holds the space. -->
                    @defer (on immediate) {
                      <app-art-adjust
                        [src]="artworkSrc()"
                        [imageId]="artworkShownId()!"
                        [aspect]="3 / 4"
                        [frame]="artworkFrameNow()"
                        (frameChange)="
                          artworkFrameEdit.set({ id: artworkShownId()!, frame: $event })
                        "
                        (done)="adjusting.set(null)"
                      />
                    } @placeholder {
                      <div
                        class="art-adjust-placeholder mx-auto aspect-(--aspect) w-2/3 rounded-[6px] bg-raised"
                        [style.--aspect]="3 / 4"
                      ></div>
                    }
                  } @else {
                    <div #artBox class="art-box">
                      <div class="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          class="relative rounded-[6px] active:opacity-70"
                          [class.art-picked]="artworkNow() === null"
                          aria-label="Artwork: IGDB cover"
                          [attr.aria-pressed]="artworkNow() === null"
                          (click)="artworkPick.set(null)"
                        >
                          <app-cover [coverId]="art!.cover" [name]="req.name" />
                          @if (artworkNow() === null) {
                            <span class="art-tick" aria-hidden="true">
                              <svg lucideCheck [size]="14" [strokeWidth]="3"></svg>
                            </span>
                          }
                        </button>
                        @for (id of art!.choices; track id; let i = $index) {
                          <button
                            type="button"
                            class="relative rounded-[6px] active:opacity-70"
                            [class.art-picked]="artworkNow() === id"
                            [attr.aria-label]="'Artwork ' + (i + 1)"
                            [attr.aria-pressed]="artworkNow() === id"
                            (click)="artworkPick.set(id)"
                          >
                            <app-cover [coverId]="id" [artwork]="true" [name]="''" />
                            @if (artworkNow() === id) {
                              <span class="art-tick" aria-hidden="true">
                                <svg lucideCheck [size]="14" [strokeWidth]="3"></svg>
                              </span>
                            }
                          </button>
                        }
                      </div>
                    </div>
                    @if (artworkShownId()) {
                      <button
                        type="button"
                        class="mt-3 w-full py-1 text-[17px] text-accent-raised active:opacity-60"
                        (click)="adjusting.set('artwork')"
                      >
                        Adjust artwork
                      </button>
                    }
                  }
                </div>
              }
              @if (hasBg) {
                <div class="row">
                  <h3 class="flex-1">Background</h3>
                  <button
                    type="button"
                    class="-my-2.75 -mr-4 px-4 py-2.75 text-accent-raised active:opacity-60"
                    aria-controls="sheet-background"
                    [attr.aria-label]="
                      (artOpen() === 'background' ? 'Close ' : 'Edit ') + 'background'
                    "
                    [attr.aria-expanded]="artOpen() === 'background'"
                    (click)="toggleArt('background')"
                  >
                    {{ artOpen() === 'background' ? 'Close' : 'Edit' }}
                  </button>
                </div>
              }
              @if (hasBg && artOpen() === 'background') {
                <div id="sheet-background" class="px-4 pb-4">
                  @if (adjusting() === 'background') {
                    @defer (on immediate) {
                      <app-art-adjust
                        [src]="coverUrl(backgroundNow()!, 'screenshot_big')"
                        [imageId]="backgroundNow()!"
                        [aspect]="bannerAspect()"
                        [frame]="backgroundFrameNow()"
                        (frameChange)="
                          backgroundFrameEdit.set({ id: backgroundNow()!, frame: $event })
                        "
                        (done)="adjusting.set(null)"
                      />
                    } @placeholder {
                      <div
                        class="art-adjust-placeholder aspect-(--aspect) rounded-[6px] bg-raised"
                        [style.--aspect]="bannerAspect()"
                      ></div>
                    }
                  } @else {
                    <div #artBox class="art-box">
                      <div class="grid grid-cols-2 gap-2">
                        @for (id of bg!.choices; track id; let i = $index) {
                          <button
                            type="button"
                            class="relative rounded-[6px] active:opacity-70"
                            [class.art-picked]="backgroundNow() === id"
                            [attr.aria-label]="'Background: screenshot ' + (i + 1)"
                            [attr.aria-pressed]="backgroundNow() === id"
                            (click)="backgroundPick.set(id)"
                          >
                            <img
                              [src]="coverUrl(id, 'screenshot_med')"
                              alt=""
                              loading="lazy"
                              class="block aspect-video w-full rounded-[6px] bg-raised object-cover"
                            />
                            @if (backgroundNow() === id) {
                              <span class="art-tick" aria-hidden="true">
                                <svg lucideCheck [size]="14" [strokeWidth]="3"></svg>
                              </span>
                            }
                          </button>
                        }
                      </div>
                    </div>
                    @if (backgroundNow()) {
                      <button
                        type="button"
                        class="mt-3 w-full py-1 text-[17px] text-accent-raised active:opacity-60"
                        (click)="adjusting.set('background')"
                      >
                        Adjust background
                      </button>
                    }
                  }
                </div>
              }
            </div>
          }
          @if (extras?.scores || extras?.action) {
            <!-- Scores: for the few games OpenCritic matches wrong (old ones, some editions). -->
            <div class="grouped mt-2 rounded-[14px]! bg-sheet! backdrop-blur-xl">
              <h3 class="px-4 pt-3 pb-1 text-[13px] leading-4.5 text-muted">Scores</h3>
              @if (extras?.scores; as scores) {
                <!-- Each score, then how many it's from (shown as the card's caption). -->
                <label
                  class="row"
                  data-field="critic"
                  [class.field-invalid]="err.field() === 'critic'"
                >
                  <span class="flex-1">Critic score</span>
                  <span class="flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      name="critic"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [placeholder]="scores.shown.critic ?? '–'"
                      [value]="scores.own.critic ?? ''"
                    />
                    <span class="text-muted">/100</span>
                  </span>
                </label>
                <label
                  class="row"
                  data-field="critics"
                  [class.field-invalid]="err.field() === 'critics'"
                >
                  <span class="flex-1">Critics</span>
                  <span class="flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      name="critics"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [placeholder]="scores.shown.critics ?? '–'"
                      [value]="scores.own.critics ?? ''"
                    />
                    <span class="text-muted">&nbsp;critics</span>
                  </span>
                </label>
                <label
                  class="row"
                  data-field="players"
                  [class.field-invalid]="err.field() === 'players'"
                >
                  <span class="flex-1">User score</span>
                  <span class="flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      name="players"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [placeholder]="scores.shown.players ?? '–'"
                      [value]="scores.own.players ?? ''"
                    />
                    <span class="text-muted">/100</span>
                  </span>
                </label>
                <label
                  class="row"
                  data-field="users"
                  [class.field-invalid]="err.field() === 'users'"
                >
                  <span class="flex-1">Users</span>
                  <span class="flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      name="users"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [placeholder]="scores.shown.users ?? '–'"
                      [value]="scores.own.users ?? ''"
                    />
                    <span class="text-muted">&nbsp;users</span>
                  </span>
                </label>
              }
              @if (extras?.action; as action) {
                <button
                  type="button"
                  class="row text-accent-raised disabled:opacity-40"
                  [disabled]="actionBusy()"
                  (click)="runAction(action)"
                >
                  {{ actionBusy() ? action.busyLabel : action.label }}
                </button>
                @if (actionResult()) {
                  <p class="px-4 pb-3 text-[13px] leading-4.5 text-muted" role="status">
                    {{ actionResult() }}
                  </p>
                }
              }
              @if (extras?.scores) {
                <p class="px-4 pb-3 text-[13px] leading-4.5 text-muted">
                  Only for games OpenCritic gets wrong. Typed-in scores replace OpenCritic’s for
                  everyone with the game; leave both empty to use OpenCritic’s.
                </p>
              }
            </div>
          }
          @if (extras?.hltbUrl; as hltbUrl) {
            <!-- HowLongToBeat has no API: its page is a tap away, its times typed in here. -->
            @let times = req.initial.hltb;
            <div class="grouped mt-2 rounded-[14px]! bg-sheet! backdrop-blur-xl">
              <a [href]="hltbUrl" target="_blank" rel="noopener" class="row text-accent-raised">
                <img src="icons/hltb.png" alt="" class="size-5 shrink-0 rounded-sm" />
                <span class="flex-1">HowLongToBeat</span>
                <svg lucideExternalLink [size]="16" [strokeWidth]="2" class="shrink-0"></svg>
              </a>
              @for (t of hltbTimes; track t.key) {
                @let time = times?.[t.key] ? splitPlaytime(times![t.key]!) : null;
                <div
                  class="row"
                  [attr.data-field]="'hltb-' + t.key"
                  [class.field-invalid]="err.field() === 'hltb-' + t.key"
                >
                  <span class="flex-1">{{ t.label }}</span>
                  <label class="flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      [name]="'hltb-' + t.key + '-h'"
                      type="text"
                      inputmode="numeric"
                      placeholder="0"
                      autocomplete="off"
                      [attr.aria-label]="t.label + ', hours'"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [value]="time?.hours || ''"
                    />
                    <span class="text-muted">h</span>
                  </label>
                  <label class="ml-0.5 flex items-baseline gap-0.5">
                    <input
                      appFitWidth
                      [name]="'hltb-' + t.key + '-m'"
                      type="text"
                      inputmode="numeric"
                      placeholder="0"
                      autocomplete="off"
                      [attr.aria-label]="t.label + ', minutes'"
                      class="num bg-transparent text-right text-[17px] outline-none"
                      [value]="time?.minutes || ''"
                    />
                    <span class="text-muted">m</span>
                  </label>
                </div>
              }
            </div>
          }
          <!-- Stays at the foot of the screen when the sheet is taller than it, with why it
               couldn't save just above Save, so that's never off screen. -->
          <div class="sticky bottom-[max(env(safe-area-inset-bottom),8px)] mt-2">
            @if (err.message(); as message) {
              <app-sheet-error [message]="message" />
            }
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="grouped min-h-14.25 rounded-[14px]! bg-sheet! text-[17px] text-accent-raised backdrop-blur-xl active:bg-pressed!"
                (click)="sheet.finish(null)"
              >
                {{ req.dismiss }}
              </button>
              <button
                type="submit"
                class="min-h-14.25 rounded-[14px] bg-accent-fill text-[17px] font-semibold text-white active:brightness-90"
              >
                {{ req.confirm ?? 'Save' }}
              </button>
            </div>
          </div>
        </form>
      }
    </dialog>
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
    /* The artwork picked: a blue outline and a tick in its corner. */
    /* About two rows, the next one cut off to show there's more. The padding (and the margin that
       undoes it) leaves room for the picked outline, which the scrolling would clip. */
    .art-box {
      position: relative;
      height: 256px;
      margin: -4px;
      padding: 4px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .art-picked {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
    .art-tick {
      position: absolute;
      right: 4px;
      bottom: 4px;
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: 9999px;
      background: var(--color-accent);
      color: #fff;
    }
  `,
})
export class DetailsSheetOutlet {
  protected readonly sheet = inject(DetailsSheet);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Why Save didn't save, and the field to fix. */
  protected readonly err = new SheetError(() => this.dialog().nativeElement);
  /** What's in the store field, so the matching store button shows as picked. */
  protected readonly storeText = signal('');
  /** Physical, digital, subscription or rent, as picked (null: not said). */
  protected readonly copy = signal<CopyType | null>(null);
  protected readonly sold = signal(false);
  protected readonly completion = signal<Completion | null>(null);
  /** How far you got: a DLC has no Platinum. */
  protected readonly completions = computed(() =>
    completionsFor(!!this.sheet.request()?.statusEdit?.dlc),
  );
  /** "Use PlayStation's date" was tapped: the date goes back in step with your trophies. */
  protected readonly backToPsn = signal(false);
  /** The card's art you tapped: an artwork's id, null for IGDB's cover; undefined: untouched. */
  protected readonly artworkPick = signal<string | null | undefined>(undefined);
  /** The art card's row whose pictures are open: the card's artwork or the page's background. */
  protected readonly artOpen = signal<'artwork' | 'background' | null>(null);
  private readonly artCard = viewChild<ElementRef<HTMLElement>>('artCard');
  private readonly artBox = viewChild<ElementRef<HTMLElement>>('artBox');
  /** Edit (or Close) on a row: one open at a time, on its pictures rather than Adjust. */
  protected toggleArt(art: 'artwork' | 'background'): void {
    this.artOpen.update((open) => (open === art ? null : art));
    this.adjusting.set(null);
  }
  /** The background screenshot you tapped; undefined: untouched. */
  protected readonly backgroundPick = signal<string | undefined>(undefined);
  /** The background shown as picked: your tap, else your saved pick, else the first screenshot. */
  protected readonly backgroundNow = computed(() => {
    const bg = this.sheet.request()?.extras?.backgrounds;
    return this.backgroundPick() ?? bg?.current ?? bg?.choices[0] ?? null;
  });
  /** The art ticked: what you tapped, else what the card has now. */
  protected readonly artworkNow = computed(() => {
    const pick = this.artworkPick();
    return pick !== undefined ? pick : (this.sheet.request()?.extras?.artworks?.current ?? null);
  });
  /** The art card's Adjust editor, open in place of its pictures; null: the pictures. */
  protected readonly adjusting = signal<'artwork' | 'background' | null>(null);
  /**
   * The last framing from Adjust (frame null: Reset), with the image it was made on; undefined:
   * untouched. It holds only while that image is shown. Saved with Save.
   */
  protected readonly artworkFrameEdit = signal<FrameEdit | undefined>(undefined);
  protected readonly backgroundFrameEdit = signal<FrameEdit | undefined>(undefined);
  /** The image the card shows as ticked: your artwork, else IGDB's cover (none without one). */
  protected readonly artworkShownId = computed(
    () => this.artworkNow() ?? this.sheet.request()?.extras?.artworks?.cover ?? null,
  );
  /** The ticked art at the size Adjust shows it: an artwork at a screenshot size, else the cover. */
  protected readonly artworkSrc = computed(() => {
    const id = this.artworkShownId();
    if (!id) return '';
    return coverUrl(id, this.artworkNow() === null ? 'cover_big' : 'screenshot_big');
  });
  /**
   * The framing shown for the ticked art: yours from Adjust if made on it, else the saved one if
   * it's for it.
   */
  protected readonly artworkFrameNow = computed(() =>
    shownFrame(
      this.artworkFrameEdit(),
      this.sheet.request()?.extras?.artworks?.frame,
      this.artworkShownId(),
    ),
  );
  protected readonly backgroundFrameNow = computed(() =>
    shownFrame(
      this.backgroundFrameEdit(),
      this.sheet.request()?.extras?.backgrounds?.frame,
      this.backgroundNow(),
    ),
  );
  /** The game page's banner: the phone's width by 300px. */
  protected bannerAspect(): number {
    return window.innerWidth / 300;
  }
  /** The Completed date is yours (and not being put back). */
  protected readonly dateYours = computed(
    () => !!this.sheet.request()?.statusEdit?.completedAtManual && !this.backToPsn(),
  );
  /** The Completed date as the date field shows it, in this phone's time zone. */
  protected readonly completedDay = computed(() => {
    const at = this.sheet.request()?.initial.completedAt;
    return at == null ? '' : localDay(at);
  });
  protected readonly statuses = STATUSES;
  protected statusesFor(edit: StatusEdit): typeof STATUSES {
    return edit.statuses ? STATUSES.filter((s) => edit.statuses!.includes(s.key)) : STATUSES;
  }
  /** The status picked in the sheet ("Edit my data" only). */
  protected readonly status = signal<Status | null>(null);
  protected readonly rating = signal<number | null>(null);
  protected readonly ratingPreview = signal<number | null>(null);
  /** The extra action (req.action) is running, and what it said. */
  protected readonly actionBusy = signal(false);
  protected readonly actionResult = signal('');

  protected async runAction(action: SheetAction): Promise<void> {
    if (this.actionBusy()) return;
    this.actionBusy.set(true);
    this.actionResult.set('');
    try {
      this.actionResult.set(await action.run());
    } catch {
      this.actionResult.set('That didn’t work. Try again in a moment.');
    } finally {
      this.actionBusy.set(false);
    }
  }
  /** A DLC: no hours, copy, store or Sold (see SheetRequest.dlc). */
  protected readonly dlc = computed(() => {
    const req = this.sheet.request();
    return !!(req?.dlc || req?.statusEdit?.dlc);
  });
  /** The fields shown: fixed, or following the status picked in "Edit my data". */
  protected readonly shownFields = computed((): SheetFields => {
    const req = this.sheet.request();
    if (!req) return { purchase: false, hours: false, completed: false };
    const edit = req.statusEdit;
    const status = this.status();
    if (!edit || !status) return this.dlc() ? { ...req.fields, hours: false } : req.fields;
    const owned = status !== 'wishlist';
    return {
      hours: owned && edit.released && !edit.hoursFromPsn && !this.dlc(),
      completed: status === 'completed',
      purchase: owned || edit.preordered,
    };
  });
  protected readonly splitPlaytime = splitPlaytime;
  protected readonly hltbTimes = HLTB_TIMES;
  protected readonly coverUrl = coverUrl;

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      const req = this.sheet.request();
      if (req && !el.open) {
        this.err.clear();
        this.storeText.set(req.initial.boughtFrom ?? '');
        this.copy.set(copyOf(req.initial));
        this.sold.set(!!req.initial.sold);
        this.completion.set(req.initial.completion ?? null);
        this.backToPsn.set(false);
        this.artworkPick.set(undefined);
        this.artOpen.set(null);
        this.backgroundPick.set(undefined);
        this.adjusting.set(null);
        this.artworkFrameEdit.set(undefined);
        this.backgroundFrameEdit.set(undefined);
        this.status.set(req.statusEdit?.status ?? null);
        this.rating.set(req.statusEdit?.rating ?? null);
        this.ratingPreview.set(null);
        this.actionBusy.set(false);
        this.actionResult.set('');
        el.showModal();
      }
      if (!req && el.open) el.close();
    });
    // Pictures just opened: on the ticked one, and with the whole card in view.
    afterRenderEffect(() => {
      const box = this.artBox()?.nativeElement;
      if (!box) return;
      const picked = box.querySelector<HTMLElement>('.art-picked');
      if (picked) box.scrollTop = picked.offsetTop - (box.clientHeight - picked.offsetHeight) / 2;
      this.artCard()?.nativeElement.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion() ? 'auto' : 'smooth',
      });
    });
  }

  /** Copy's choices: no Subscription or Rent for a pre-order (you're buying it). */
  protected copyTypesFor(req: SheetRequest): typeof COPY_TYPES {
    return req.preorder ? COPY_TYPES.filter((c) => !notBought(c.key)) : COPY_TYPES;
  }

  protected readonly notBought = notBought;

  /** Only a physical copy can be sold, so another choice turns Sold off. */
  protected pickCopy(copy: CopyType): void {
    this.copy.set(copy);
    if (copy !== 'physical') this.sold.set(false);
    // A message about a field Subscription or Rent hides goes with it.
    if (notBought(copy) && this.err.field() === 'price') this.err.clear();
  }

  protected save(event: Event): void {
    event.preventDefault();
    const req = this.sheet.request();
    if (!req) return;
    const form = event.target as HTMLFormElement;
    const field = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
    const data: SheetResult = {};
    const fields = this.shownFields();

    if (req.statusEdit && this.status()) {
      data.status = this.status()!;
      if (data.status === 'completed' && !this.completion()) {
        return this.err.show('completion', 'Pick how far you got before saving.');
      }
    }
    if (fields.hours) {
      const hours = parsePlaytime(field('hours'), field('minutes'));
      if (hours === undefined) {
        return this.err.show(
          'hours',
          'Playtime should be whole hours and minutes, up to 59 minutes.',
        );
      }
      data.hoursPlayed = hours;
    }
    if (fields.completed) {
      data.completion = this.completion() ?? req.initial.completion ?? null;
      if (req.statusEdit) data.rating = this.rating();
      if (this.backToPsn()) {
        data.completedAtManual = false;
      } else if (req.statusEdit && req.initial.completedAt != null) {
        const day = field('completedOn');
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day !== this.completedDay()) {
          data.completedAt = Date.parse(`${day}T12:00:00Z`);
          data.completedAtManual = true;
        }
      }
    }
    if (fields.purchase) {
      const price = parsePrice(field('price'));
      if (price === undefined) {
        return this.err.show('price', 'Price should be a number, like 69.99.');
      }
      const ordered = field('ordered');
      data.pricePaid = price;
      data.orderedOn = /^\d{4}-\d{2}-\d{2}$/.test(ordered) ? ordered : null;
      // A DLC's copy and store can't differ (DLC, the PlayStation Store): nothing to save.
      if (!this.dlc()) {
        data.boughtFrom = field('store').trim().slice(0, 60) || null;
        // With Subscription the price, store and date aren't shown, so they're saved empty.
        data.copy = this.copy();
        data.physical = this.copy() === 'physical';
      }
      if (req.statusEdit && !this.dlc() && this.status() !== 'wishlist') {
        const soldFor = this.sold() ? parsePrice(field('soldFor')) : null;
        if (soldFor === undefined) {
          return this.err.show('soldFor', 'Sold for should be a number, like 25.');
        }
        data.sold = this.sold();
        data.soldFor = soldFor;
      }
    }
    const extras = req.extras;
    // The card's art, only when you picked another one.
    const pick = this.artworkPick();
    if (extras?.artworks && pick !== undefined && pick !== extras.artworks.current) {
      data.artworkId = pick;
    }
    // The page's background, only when you picked another screenshot than the one it shows.
    const bg = extras?.backgrounds;
    const shot = this.backgroundPick();
    if (bg && shot !== undefined && shot !== (bg.current ?? bg.choices[0] ?? null)) {
      data.backgroundId = shot;
    }
    // A framing from Adjust, only when it differs from the saved one for the image shown.
    const changed = (now: ArtFrame | null, saved: ArtFrame | null, id: string | null) =>
      JSON.stringify(now) !== JSON.stringify(frameFor(saved, id));
    if (
      extras?.artworks &&
      this.artworkFrameEdit() !== undefined &&
      changed(this.artworkFrameNow(), extras.artworks.frame, this.artworkShownId())
    ) {
      data.artworkFrame = this.artworkFrameNow();
    }
    if (
      bg &&
      this.backgroundFrameEdit() !== undefined &&
      changed(this.backgroundFrameNow(), bg.frame, this.backgroundNow())
    ) {
      data.backgroundFrame = this.backgroundFrameNow();
    }
    if (extras?.scores) {
      const critic = parseScore(field('critic'));
      const players = parseScore(field('players'));
      const critics = parseCount(field('critics'));
      const users = parseCount(field('users'));
      const outOf100 = 'Scores should be whole numbers from 0 to 100.';
      if (critic === undefined) return this.err.show('critic', outOf100);
      if (players === undefined) return this.err.show('players', outOf100);
      const count = 'Critics and users should be whole numbers.';
      if (critics === undefined) return this.err.show('critics', count);
      if (users === undefined) return this.err.show('users', count);
      const own: OwnScores = { critic, critics, players, users };
      if (JSON.stringify(own) !== JSON.stringify(extras.scores.own)) data.scores = own;
    }
    if (extras?.hltbUrl) {
      const times: HltbTimes = { main: null, extra: null, completionist: null };
      for (const { key } of HLTB_TIMES) {
        const hours = parsePlaytime(field(`hltb-${key}-h`), field(`hltb-${key}-m`));
        if (hours === undefined) {
          return this.err.show(
            'hltb-' + key,
            'Times should be whole hours and minutes, up to 59 minutes.',
          );
        }
        times[key] = hours;
      }
      const hltb = Object.values(times).some((t) => t !== null) ? times : null;
      const before = req.initial.hltb ?? null;
      if (JSON.stringify(hltb) !== JSON.stringify(before)) data.hltb = hltb;
    }
    this.sheet.finish(data);
  }

  // Tapping the dimmed area outside the sheet closes it without saving.
  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.sheet.finish(null);
  }
}

/** A framing from Adjust (null: Reset) and the image it was made on. */
interface FrameEdit {
  id: string;
  frame: ArtFrame | null;
}

/**
 * The framing shown for an image: the edit from Adjust while it is for that image (so an edit made
 * on another one never hides this one's saved framing), else the saved framing if it's for it.
 */
function shownFrame(
  edit: FrameEdit | undefined,
  saved: ArtFrame | null | undefined,
  id: string | null,
): ArtFrame | null {
  return edit && edit.id === id ? frameFor(edit.frame, id) : frameFor(saved, id);
}

/** "2026-03-10": the day of a time, in this phone's time zone, as a date field shows it. */
function localDay(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
