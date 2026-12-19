import type { PlatformKey } from './platforms.js';
import type { StorePrice } from './ps-store.js';

export type Status = 'wishlist' | 'backlog' | 'shelved' | 'completed';
export type Completion = 'main' | 'main_sides' | 'platinum';
export type ReleasePrecision = 'day' | 'month' | 'quarter' | 'year' | 'tbd';

/** HowLongToBeat's three times for a game, in hours (34h 21m is 34.35); null where not known. */
export interface HltbTimes {
  main: number | null;
  extra: number | null;
  completionist: number | null;
}

/** HowLongToBeat's kinds of time, in its order, with our names for them. */
export const HLTB_TIMES: readonly { key: keyof HltbTimes; label: string }[] = [
  { key: 'main', label: 'Main story' },
  { key: 'extra', label: 'Main + extra' },
  { key: 'completionist', label: 'Completionist' },
];

/** Display order everywhere (Library filters, status pickers). */
export const STATUSES: readonly { key: Status; label: string; hint: string }[] = [
  { key: 'backlog', label: 'Backlog', hint: 'Own it, not finished' },
  { key: 'wishlist', label: 'Wishlist', hint: 'Upcoming or not bought yet' },
  { key: 'shelved', label: 'Shelved', hint: 'Stopped for now' },
  { key: 'completed', label: 'Completed', hint: 'Finished it' },
];

export const COMPLETIONS: readonly { key: Completion; label: string }[] = [
  { key: 'main', label: 'Main story' },
  { key: 'main_sides', label: 'Main + sides' },
  { key: 'platinum', label: 'Platinum' },
];

export function statusLabel(status: Status): string {
  return STATUSES.find((s) => s.key === status)?.label ?? status;
}

/** How far you got, as offered: DLC has no Platinum (its trophy group has none). */
export function completionsFor(dlc: boolean): readonly { key: Completion; label: string }[] {
  return dlc ? COMPLETIONS.filter((c) => c.key !== 'platinum') : COMPLETIONS;
}

export function completionLabel(completion: Completion | null | undefined): string | null {
  return COMPLETIONS.find((c) => c.key === completion)?.label ?? null;
}

/**
 * How you have a game: on disc, as a download, in a subscription (PS Plus, Game Pass…), or rented
 * (most likely borrowed from a friend; disc or download doesn't matter, since it isn't yours).
 * DLC is its own kind (since 2026-12-08): every DLC is, worked out from it being DLC, never picked.
 */
export type CopyType = 'physical' | 'digital' | 'subscription' | 'rent' | 'dlc';

export const COPY_TYPES: readonly { key: CopyType; label: string }[] = [
  { key: 'physical', label: 'Physical' },
  { key: 'digital', label: 'Digital' },
  { key: 'subscription', label: 'Subscription' },
  { key: 'rent', label: 'Rent' },
];

/** A copy's name: the picker's label, or "DLC". */
export function copyLabel(copy: CopyType): string {
  return copy === 'dlc' ? 'DLC' : (COPY_TYPES.find((c) => c.key === copy)?.label ?? '');
}

/** Where a game was bought: what you typed; every DLC is bought on the PlayStation Store. */
export function storeOf(game: {
  parentId?: number | null;
  boughtFrom?: string | null;
}): string | null {
  return game.parentId != null ? 'PlayStation Store' : (game.boughtFrom ?? null);
}

/** How a picked image is framed: where it sits (x, y: 0-1) and how far it is zoomed (1-3). */
export interface ArtFrame {
  id: string;
  x: number;
  y: number;
  zoom: number;
}

/** A framing applies only to the image it was made for: another image is centred, unzoomed. */
export function frameFor(
  frame: ArtFrame | null | undefined,
  id: string | null | undefined,
): ArtFrame | null {
  return frame && id && frame.id === id ? frame : null;
}

/** What a game's card shows: the artwork you picked, else IGDB's cover, and how it is framed. */
export function cardArt(game: Pick<TrackedGame, 'coverId' | 'artworkId' | 'artworkFrame'>): {
  id: string | null;
  artwork: boolean;
  frame: ArtFrame | null;
} {
  const id = game.artworkId || (game.coverId ?? null);
  return { id, artwork: !!game.artworkId, frame: frameFor(game.artworkFrame, id) };
}

/** Copies you didn't buy: no price, store or date, and never on a pre-order. */
export function notBought(copy: CopyType | null): boolean {
  return copy === 'subscription' || copy === 'rent';
}

/**
 * A game's copy, or null if you haven't said. Every DLC is DLC, whatever was saved. Games saved
 * before `copy` existed (2026-11-28) only have `physical`: true reads as Physical; false was the
 * switch left off, which says nothing.
 */
export function copyOf(game: {
  copy?: CopyType | null;
  physical?: boolean;
  parentId?: number | null;
}): CopyType | null {
  if (game.parentId != null) return 'dlc';
  return game.copy ?? (game.physical ? 'physical' : null);
}

/** One release date as IGDB reports it, trimmed to what we use. */
export interface ReleaseDateInfo {
  platform: number;
  /** Unix seconds. For vague dates IGDB gives the end of the period. */
  date: number | null;
  /** IGDB date_format: 0 day, 1 month, 2 year, 3–6 Q1–Q4, 7 TBD. */
  format: number;
  /** IGDB release_region: 1 Europe, 8 worldwide, … */
  region: number | null;
  human: string | null;
}

export interface Release {
  /** "YYYY-MM-DD". For vague dates this is the last day of the period, so sorting still works. */
  date: string | null;
  precision: ReleasePrecision;
  /** "19 Nov 2026", "Nov 2026", "Q3 2027", "2027" or "TBA". */
  label: string;
}

/** A release date a game had before it moved, and when we saw it change. */
export interface ReleaseChange extends Release {
  /** When the date changed to the next one (ms). */
  changedAt: number;
}

/** A game in the library: users/{uid}/games/{igdbId}. */
export interface TrackedGame {
  igdbId: number;
  // Copied from IGDB, refreshed by the daily job.
  name: string;
  slug: string | null;
  coverId: string | null;
  /**
   * The card's art you picked from IGDB's artworks (an image id); null or missing: IGDB's cover.
   * Yours: the daily job and the sync never write it. Read it with cardArt().
   */
  artworkId?: string | null;
  /** How the card's art is framed. Yours: the daily job and the sync never write it. */
  artworkFrame?: ArtFrame | null;
  /**
   * The screenshot across the top of the game's page you picked (an image id); null or missing:
   * the first screenshot. Yours: the daily job and the sync never write it.
   */
  backgroundId?: string | null;
  /** How the background is framed. Yours: the daily job and the sync never write it. */
  backgroundFrame?: ArtFrame | null;
  /** The PS Store edition (a product id) whose price, history and alerts you see; missing: the default. */
  psEdition?: string | null;
  genres: string[];
  developer: string | null;
  /** IGDB platform IDs the game is on. */
  platforms: number[];
  releaseDate: string | null;
  releasePrecision: ReleasePrecision;
  releaseLabel: string;
  igdbSyncedAt: number;
  /** IGDB says its makers cancelled it (game_status 6). Copied like the release date. */
  cancelled?: boolean;
  /**
   * Its PlayStation Store page from IGDB, null when IGDB has none; missing on games stored before
   * 2026-12-18 until the next refresh. Copied so the logo under the name shows with the name.
   */
  psStoreUrl?: string | null;
  /**
   * The dates it had before, oldest first, kept from 2026-11-12 on: IGDB only has the current
   * date, so each move is saved when the daily job (or opening the game) sees it.
   */
  releaseHistory?: ReleaseChange[];

  /**
   * From your PlayStation, written by the sync while this game is matched to a PlayStation game
   * (or has a trophy list). Its playtime also goes into hoursPlayed.
   */
  playstation?: PlaystationData | null;
  /** The hours you had typed in before PlayStation's first replaced them (kept, never shown). */
  hoursPlayedManual?: number | null;

  // Yours.
  status: Status;
  completion: Completion | null;
  myPlatform: PlatformKey;
  hoursPlayed: number | null;
  rating: number | null;
  notes: string;
  notify: boolean;
  /**
   * You're playing it now: a Backlog game, at most MAX_PLAYING at once. (Before 2026-11-09 this
   * was a status of its own; old "playing" data reads as Backlog + playing.)
   */
  playing?: boolean;

  // Pre-order or purchase (optional details). Pre-ordering an upcoming game moves it from
  // Wishlist to Backlog.
  preordered?: boolean;
  /** In euros. */
  pricePaid?: number | null;
  boughtFrom?: string | null;
  /** "YYYY-MM-DD": when you pre-ordered or bought it. */
  orderedOn?: string | null;
  /** Physical, digital, in a subscription or rented; null or missing: not said. Read it with copyOf(). */
  copy?: CopyType | null;
  /**
   * On disc. Before `copy` (2026-11-28) the only choice; still written, as copy === 'physical',
   * for app versions that only know it.
   */
  physical?: boolean;
  /** You sold it (only a physical copy): it stays in its list, with a euro sign on its cover. */
  sold?: boolean;
  /** What you sold it for, in euros (optional). */
  soldFor?: number | null;

  /** HowLongToBeat's times, typed in from its page (it has no API). */
  hltb?: HltbTimes | null;

  // DLC and expansions are stored like games, plus the main game's IGDB ID and name. They show
  // in the Library like games (owned DLC too, since 2026-12-08) and on the main game's page.
  parentId?: number | null;
  parentName?: string | null;
  /**
   * DLC: the main game's trophy group you picked for it on its page; null with trophyGroupBy
   * 'manual' means "None". Without a pick, the sync matches a group by name.
   */
  trophyGroupId?: string | null;
  /**
   * The id of the list (NPWR…) the group was picked on: the pick holds on that list only (from
   * 2026-12-08; earlier picks have none and hold by id on every list).
   */
  trophyGroupList?: string | null;
  trophyGroupBy?: 'manual';

  // Milliseconds since 1970, or null.
  addedAt: number;
  purchasedAt: number | null;
  startedAt: number | null;
  shelvedAt: number | null;
  completedAt: number | null;
  /** You set the completion date yourself: the PlayStation sync never moves it. */
  completedAtManual?: boolean;
  updatedAt: number;

  /** Set by the alert job: the release date the alert was sent for, so it's sent once. */
  notifiedFor?: string | null;
}

/**
 * A pre-order whose day has come: on your Wishlist, pre-ordered, with an exact release day that
 * is today or past (in your time zone), not cancelled. It moves to your Backlog then: you own it now.
 */
export function preorderArrived(
  game: Pick<
    TrackedGame,
    'status' | 'preordered' | 'releaseDate' | 'releasePrecision' | 'cancelled'
  >,
  today: string,
): boolean {
  return (
    game.status === 'wishlist' &&
    // A cancelled game never comes out, though IGDB often keeps its old date.
    !game.cancelled &&
    !!game.preordered &&
    game.releasePrecision === 'day' &&
    !!game.releaseDate &&
    game.releaseDate <= today
  );
}

/**
 * When a game marked Completed was finished: the last time it was played on PlayStation, else
 * when its last trophy was earned, else now (a game PlayStation doesn't know).
 */
export function completedOn(game: Pick<TrackedGame, 'playstation'>, now: number): number {
  const ps = game.playstation;
  return ps?.lastPlayedAt ?? ps?.trophies?.lastEarnedAt ?? now;
}

/** How many games can be marked Playing at once. */
export const MAX_PLAYING = 3;

/** Reads a stored game, turning the old "playing" status into Backlog + playing. */
export function normalizeGame(game: TrackedGame): TrackedGame {
  return (game.status as string) === 'playing'
    ? { ...game, status: 'backlog', playing: true }
    : game;
}

/** True for DLC and expansions you track. */
export function isDlc(game: Pick<TrackedGame, 'parentId'>): boolean {
  return game.parentId != null;
}

/** Library tabs list every game, DLC included (owned DLC too, since 2026-12-08). */
export function shownInLibrary(_game: Pick<TrackedGame, 'parentId' | 'status'>): boolean {
  return true;
}

/** Who holds a gaming event, for its icon: the three platforms, or a showcase (Summer Game Fest, The Game Awards…). */
export type EventKind = 'playstation' | 'xbox' | 'nintendo' | 'showcase' | 'other';

export const EVENT_KINDS: readonly { key: EventKind; label: string }[] = [
  { key: 'playstation', label: 'PlayStation' },
  { key: 'xbox', label: 'Xbox' },
  { key: 'nintendo', label: 'Nintendo' },
  { key: 'showcase', label: 'Showcase' },
  { key: 'other', label: 'Other' },
];

/**
 * users/{uid}/events/{id}: a gaming event in your calendar (State of Play, Nintendo Direct,
 * Summer Game Fest…), added from IGDB or made by hand. Shows in the Calendar tab until it's over,
 * then in the Library's Events tab, and always in the calendar feed.
 */
export interface GamingEvent {
  id: string;
  title: string;
  /** When it starts (ms). */
  startsAt: number;
  /** How long it runs, if you know (minutes). The iPhone Calendar shows an hour without it. */
  durationMinutes?: number | null;
  link: string | null;
  kind: EventKind;
  /** Done with: hidden from the Calendar and the Library. Still listed in Settings. */
  archived: boolean;
  /** For an event added from IGDB: its id there. It follows IGDB (time, name) and isn't edited. */
  igdbId?: number | null;
  /** IGDB image id of its logo. */
  logoId?: string | null;
  /** Set by the alert job: the start time the event alert was sent for, so it's sent once. */
  alertedFor?: number | null;
  createdAt: number;
  updatedAt: number;
}

/** Events without a duration count as an hour long. */
export const DEFAULT_EVENT_MINUTES = 60;

/** When an event is over (ms). */
export function eventEnd(event: Pick<GamingEvent, 'startsAt' | 'durationMinutes'>): number {
  return event.startsAt + (event.durationMinutes || DEFAULT_EVENT_MINUTES) * 60_000;
}

/**
 * Your PlayStation account, linked in Settings (written by the server after checking it with
 * PlayStation). The sync reads its games and trophies.
 */
export interface PsnLink {
  /** The public PlayStation name, as PlayStation writes it ("Tatius94"). */
  onlineId: string;
  accountId: string;
  /** Whether the played games (with playtime) and the trophies could be read when it was linked. */
  games: boolean;
  trophies: boolean;
  linkedAt: number;
  /** Whether the account has PS Plus (kept up to date by the sync); missing means unknown. */
  plus?: boolean;
}

/**
 * users/{uid}/psnGames/{conceptId}: a game on your PlayStation as the sync last read it (demos
 * and apps left out, PS4 and PS5 versions together), and which library game it is. Written by
 * the server; you can change igdbId in the app (matchedBy becomes 'manual', and stays).
 */
export interface PsnGameRecord {
  conceptId: number;
  name: string;
  titleIds: string[];
  /** Over all versions, in seconds. */
  playSeconds: number;
  /** ms */
  firstPlayedAt: number | null;
  lastPlayedAt: number | null;
  /** The library game, or null when it isn't in your library. */
  igdbId: number | null;
  matchedBy: 'store' | 'name' | 'manual' | null;
  /** When the sync last read it (ms). */
  seenAt: number;
  /**
   * The IGDB game it is, for adding it to the library (looked up while it isn't in the library):
   * null when IGDB has none, missing when not looked up yet. See psn-igdb.ts.
   */
  igdb?: { id: number; name: string; coverId: string | null } | null;
  /** When IGDB was last asked (ms); a game it didn't find is asked again after a week. */
  igdbCheckedAt?: number;
  /** PS5 if you played a PS5 version, else PS4. */
  platform?: 'ps5' | 'ps4';
  /** It has a Platinum trophy, and you earned it (from its trophy lists). */
  hasPlatinum?: boolean;
  platinumEarned?: boolean;
}

/** users/{uid} */
export interface UserSettings {
  calendarKey: string | null;
  timezone: string;
  /** "HH:mm" */
  notifyTime: string;
  notifyDaysBefore: number;
  /** Minutes before each of your events to alert (120, 60, 30 or 15). Off when unset or null. */
  eventAlertMinutes?: number | null;
  defaultPlatform: PlatformKey;
  /** A notification when the app gets something new (What's new). On unless turned off. */
  updateAlerts?: boolean;
  /** Release-day alerts for bell games, and new-date and cancelled notifications for every game. On unless turned off. */
  releaseAlerts?: boolean;
  /** A notification when a Wishlist game's PS Store price drops. On unless turned off. */
  priceAlerts?: boolean;
  /** PS Store prices on library games outside the Wishlist. On unless turned off. */
  ownedPrices?: boolean;
  /** The Now playing area at the top of the Calendar. On unless turned off. */
  nowPlaying?: boolean;
  /** The Playing game it shows (igdbId); the most recently played one when unset or not Playing. */
  nowPlayingId?: number | null;
  /** The Library's tabs in your order; it opens on the first. Today's order when unset. */
  libraryTabs?: (Status | 'events')[];
  psn?: PsnLink | null;
  /** How the last PlayStation sync went (written by the server). */
  psnSync?: PsnSyncState | null;
}

export interface TrophyCounts {
  bronze: number;
  silver: number;
  gold: number;
  platinum: number;
}

/** A game's trophy progress, from one of its PlayStation trophy lists. */
export interface TrophyProgress {
  earned: TrophyCounts;
  defined: TrophyCounts;
  /** 0–100, as PlayStation counts it (weighted by grade). */
  progress: number;
  /** When the last trophy was earned (ms). */
  lastEarnedAt: number | null;
  /** "PS5", "PS4", "PS5,PSPC"… */
  platform: string;
  /** PlayStation's id of the list (NPWR…), for the game's Trophies page. Kept from 2026-11-26. */
  listId?: string;
  /** DLC: its trophy group in its main game's list. */
  groupId?: string;
  /** "trophy" for PS4 lists, "trophy2" for PS5 ones: needed to ask for the list's trophies. */
  serviceName?: 'trophy' | 'trophy2';
}

/** What the sync keeps on a library game (TrackedGame.playstation). */
export interface PlaystationData {
  /** Over all its PlayStation versions (PS4 and PS5 added, demos left out); 0 when none. */
  playSeconds: number;
  /** ms */
  firstPlayedAt: number | null;
  lastPlayedAt: number | null;
  trophies: TrophyProgress | null;
  /** The trophy groups of the list shown (base game, then add-ons), when the sync read them. */
  groups?: TrophyGroupData[];
  /** That list's "last updated" when its groups were read: read again only when it moves. */
  groupsReadFor?: string;
  /**
   * The game's other trophy lists (a PS5 one beside the PS4 one shown), in the order the list
   * shown is picked by: for the Trophies page, and for DLC played on another list. Left out when
   * the game has one list.
   */
  otherLists?: OtherTrophyList[];
  syncedAt: number;
}

/** One of a game's other trophy lists, with its groups when the sync read them. */
export interface OtherTrophyList {
  trophies: TrophyProgress;
  groups?: TrophyGroupData[];
  groupsReadFor?: string;
}

/** One trophy group of a list (the base game's, an add-on's or an update's), as you have it. */
export interface TrophyGroupData {
  /** "default" for the base game, then "001", "002"… */
  id: string;
  name: string;
  earned: TrophyCounts;
  defined: TrophyCounts;
  /** 0–100, as PlayStation counts it. */
  progress: number;
  /** When a trophy in it was last earned (PlayStation's "last updated"), ms. */
  lastEarnedAt: number | null;
}

export interface PsnSyncState {
  /** When it last ran (ms). */
  at: number;
  ok: boolean;
  /** Why it failed, when it did. */
  error?: string | null;
  /** When it last worked. */
  lastOkAt?: number | null;
  /** Library games it changed, last time it worked. */
  changed?: number;
  /** Games a new Platinum moved to Completed, last time it worked. */
  platinums?: number;
  /** It failed because the app's PlayStation sign-in stopped working: PSN_NPSSO needs renewing. */
  needsToken?: boolean;
  /** When you were told it isn't working (once per outage; cleared when it works again). */
  alertedAt?: number | null;
}

/** How often the PlayStation sync runs by itself (you can also run it from Settings). */
export const PSN_SYNC_EVERY_MS = 8 * 3_600_000;

export const DEFAULT_SETTINGS: UserSettings = {
  calendarKey: null,
  timezone: 'Europe/Athens',
  notifyTime: '13:00',
  notifyDaysBefore: 1,
  defaultPlatform: 'ps5',
};

/** One moment of a game's PS Store price, in cents (what everyone pays, and the PS Plus price). */
export interface PricePoint {
  at: number;
  /** Null: not for sale. */
  final: number | null;
  plusFinal: number | null;
  /** The full price, set only while the everyone price is on sale (for the history's "-40%"). */
  base?: number;
  /** Set only when the edition is free (final stays null, so alerts ignore it). */
  free?: true;
}

/** One edition's price and how it has changed. */
export interface EditionRecord {
  productId: string;
  current: StorePrice | null;
  /** Newest first. */
  history: PricePoint[];
  /** The price before this edition's changes not yet alerted; null: nothing pending. */
  alertFrom: PricePoint | null;
}

/** psPrices/{igdbId}: a game's Greek PS Store prices, per edition, and how they changed. Server only. */
export interface PsPriceRecord {
  igdbId: number;
  conceptId: string | null;
  foundBy: 'igdb' | 'website' | 'product' | 'search' | null;
  /** When the concept was last looked for. */
  lookedUpAt: number;
  defaultProductId: string | null;
  /** Product ids in the store's order; editions gone from the page stay, after the rest. */
  order: string[];
  editions: Record<string, EditionRecord>;
  /** Some edition has alertFrom set: what the alert step queries. */
  alertPending: boolean;
  checkedAt: number;
  /** After a check that failed (the store or IGDB didn't answer): not checked again before this. */
  retryAt?: number;
  /** The add-on's product id when this game is a DLC sold under its main game's concept; null otherwise. */
  addOnId: string | null;
  /** The main game's IGDB id when this game took the add-on path; null for games. */
  addOnOf: number | null;
}

export type EditionView = Pick<EditionRecord, 'productId' | 'current' | 'history'>;

/** What the game page gets. */
export interface PsPriceView {
  conceptId: string | null;
  defaultProductId: string | null;
  /** In `order`. */
  editions: EditionView[];
  /** The Greek store page to open: the add-on's product page, else the concept page; null with neither. */
  storeUrl: string | null;
}
