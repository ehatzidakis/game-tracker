import { eventCompany } from '../../../../api/_lib/igdb-events.js';
import {
  type Completion,
  copyOf,
  eventEnd,
  type GamingEvent,
  type HltbTimes,
  type Status,
  type TrackedGame,
} from '../../../../api/_lib/models.js';
import { isReleased } from '../../core/dates';
import { playedHours, showsPlaytime } from '../../core/playtime';
import { searchable, titleMatcher } from '../../core/title-search';

/** Which copies a tab shows: everything, or only discs, downloads, subscription or rented games. */
/** A copy kind to show only, or all. DLC is every DLC (since 2026-12-08). */
export type CopyFilter = 'all' | 'physical' | 'digital' | 'subscription' | 'rent' | 'dlc';

/** The owned tabs, where physical or digital means something. */
export const COPY_TABS: readonly Status[] = ['completed', 'backlog', 'shelved'];

export function matchesCopy(game: TrackedGame, copy: CopyFilter): boolean {
  if (copy === 'all') return true;
  const type = copyOf(game);
  // Digital: also games whose copy you haven't said (most are downloads), as before copy types.
  // DLC is its own kind, so it's never Digital.
  if (copy === 'digital') return type === 'digital' || type === null;
  return type === copy;
}

export type Sort =
  // Recent (last changed first), taken off the menu on 2026-11-21; kept for if it comes back.
  // | 'recent'
  'name' | 'release' | 'completed' | 'rating' | 'playtime' | 'critics' | HltbSort | SaleSort;

/**
 * Only while the On sale filter is on: the biggest sale first (Sale %), or the cheapest first
 * (Price).
 */
export type SaleSort = 'discount' | 'price';
export const SALE_SORTS: readonly SaleSort[] = ['discount', 'price'];
export const HLTB_SORT_KEYS: readonly HltbSort[] = [
  'hltb-main',
  'hltb-extra',
  'hltb-completionist',
];

/** A game's sale, as the sorts need it: its price in cents and percent off. */
export interface SaleValue {
  cents: number;
  percent: number;
}

/**
 * Whether a sort can be picked now: HowLongToBeat's only while its times are on the covers, the
 * sale sorts only while the On sale filter is on.
 */
export function sortAvailable(sort: Sort, o: { hltb: boolean; sale: boolean }): boolean {
  if ((HLTB_SORT_KEYS as readonly Sort[]).includes(sort)) return o.hltb;
  if ((SALE_SORTS as readonly Sort[]).includes(sort)) return o.sale;
  return true;
}

/**
 * HowLongToBeat's three times as sorts (the Backlog's, and the Wishlist's for games already out):
 * Main story, Main + extra, Completionist.
 */
export type HltbSort = 'hltb-main' | 'hltb-extra' | 'hltb-completionist';
const HLTB_SORT_KEY: Record<HltbSort, keyof HltbTimes> = {
  'hltb-main': 'main',
  'hltb-extra': 'extra',
  'hltb-completionist': 'completionist',
};

/** Library tabs, in your order. */
export const LIBRARY_TABS: readonly Status[] = ['completed', 'wishlist', 'backlog', 'shelved'];

/** Each tab's sort until you pick another one. */
export const DEFAULT_SORT: Record<Status, Sort> = {
  completed: 'completed',
  backlog: 'release',
  wishlist: 'release',
  shelved: 'release',
};

const byName = (a: TrackedGame, b: TrackedGame) => a.name.localeCompare(b.name);

/**
 * Orders by a value, games without one last (in either direction), then by name.
 * `dir` 1 is highest first, -1 lowest first.
 */
function byValue<T extends number | string>(
  value: (g: TrackedGame) => T | null | undefined,
  dir: 1 | -1,
): (a: TrackedGame, b: TrackedGame) => number {
  return (a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va == null || vb == null) return Number(va == null) - Number(vb == null) || byName(a, b);
    const order = typeof va === 'number' ? (vb as number) - va : String(vb).localeCompare(va);
    return dir * order || byName(a, b);
  };
}

/** The order button's state: off, flipped, or (Wishlist by release date only) nearest first. */
export type OrderState = 'usual' | 'reversed' | 'nearest';

/**
 * The order button's next state on a tap: off → reversed → nearest first → off where nearest
 * first applies (`nearest`: the Wishlist by release date), else just on and off. A nearest-first
 * state kept from there counts as off anywhere else.
 */
export function nextOrder(state: OrderState, nearest: boolean): OrderState {
  if (state === 'reversed') return nearest ? 'nearest' : 'usual';
  if (state === 'nearest' && nearest) return 'usual';
  return 'reversed';
}

/** What `compareBy` takes for a button state: nearest first only where it applies. */
export function orderFor(state: OrderState, nearest: boolean): boolean | 'nearest' {
  if (state === 'reversed') return true;
  return state === 'nearest' && nearest ? 'nearest' : false;
}

/**
 * Each sort's usual order, or the opposite when `reversed`. Games missing the value (no date,
 * no rating, no playtime, no OpenCritic score) stay last either way.
 * - (Recent, commented out: last changed first.) Name: A–Z. Date completed: latest first. Rating: highest first.
 *   Playtime: most played first (DLC has none, so it goes last). Release date: newest first. OpenCritic: highest Top Critic
 *   Average first, from `scores` (by IGDB id). HowLongToBeat (Main story, Main + extra,
 *   Completionist): shortest first, so the quick ones lead a backlog. On the Wishlist only games
 *   already out count (the ones whose cover shows the times); the rest go last.
 * - Sale % (the On sale filter): the biggest sale first. Price: the cheapest first. Games without
 *   a sale in `sales` go last.
 * - On the Wishlist, release date means what's coming soonest: upcoming games nearest first, then
 *   games without a date, then ones already out (newest first). Reversed, that whole order flips.
 *   `'nearest'`, the third order: closest to today first, already out first (newest first), then
 *   upcoming games (soonest first), then games without a date.
 */
export function compareBy(
  sort: Sort,
  tab: Status,
  today: string,
  reversed: boolean | 'nearest' = false,
  scores: Readonly<Record<string, number>> = {},
  sales: Readonly<Record<string, SaleValue>> = {},
): (a: TrackedGame, b: TrackedGame) => number {
  // Nearest first is the Wishlist's release order only; any other sort takes it as the usual one.
  const flipped = reversed === true;
  const dir = flipped ? -1 : 1;
  switch (sort) {
    case 'discount':
      return byValue((g) => sales[g.igdbId]?.percent, dir);
    case 'price':
      return byValue((g) => sales[g.igdbId]?.cents, flipped ? 1 : -1);
    case 'critics':
      return byValue((g) => scores[g.igdbId], dir);
    case 'name':
      return (a, b) => dir * byName(a, b);
    case 'completed':
      return byValue((g) => g.completedAt, dir);
    case 'rating':
      return byValue((g) => g.rating, dir);
    case 'playtime':
      return byValue(playedHours, dir);
    case 'hltb-main':
    case 'hltb-extra':
    case 'hltb-completionist': {
      const key = HLTB_SORT_KEY[sort];
      const counts = (g: TrackedGame) => tab !== 'wishlist' || isReleased(g, today);
      return byValue((g) => (counts(g) ? g.hltb?.[key] || null : null), flipped ? 1 : -1);
    }
    case 'release':
      if (tab === 'wishlist' && reversed === 'nearest') {
        const near = (g: TrackedGame) => (!g.releaseDate ? 2 : g.releaseDate < today ? 0 : 1);
        return (a, b) =>
          near(a) - near(b) ||
          (near(a) === 0
            ? b.releaseDate!.localeCompare(a.releaseDate!)
            : (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '')) ||
          byName(a, b);
      }
      if (tab === 'wishlist') {
        const rank = (g: TrackedGame) => (!g.releaseDate ? 1 : g.releaseDate >= today ? 0 : 2);
        return (a, b) =>
          dir *
            (rank(a) - rank(b) ||
              (rank(a) === 0
                ? a.releaseDate!.localeCompare(b.releaseDate!)
                : (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))) || byName(a, b);
      }
      return byValue((g) => g.releaseDate, dir);
    // Recent, taken off the menu: last changed first.
    // case 'recent':
    //   return (a, b) => dir * (b.updatedAt - a.updatedAt);
  }
}

export interface YearGroup {
  /** Stable id, used to remember whether the group is collapsed. */
  key: string;
  /** "4 in 2026", "3 without a date", "2 already out". */
  title: string;
  games: TrackedGame[];
}

/**
 * Hours played across some of the Completed games (a year's group), as their covers show them: a
 * DLC adds none, its time is part of its main game's.
 */
export function countedHours(group: readonly TrackedGame[]): number {
  return group.reduce((sum, g) => sum + (playedHours(g) ?? 0), 0);
}

/**
 * Splits an already-sorted tab into year groups, when its sort calls for it:
 * - Completed by date completed: the year you finished each game, latest first.
 * - Wishlist by release date: the year each upcoming game comes out, soonest first, then games
 *   without a date, then games already out.
 * - Wishlist, any sort: cancelled games last, in their own group ("1 cancelled"); with a sort
 *   that isn't grouped, the rest go above it in one group without a title.
 * Other tabs and sorts aren't grouped (null).
 */
export function groupByYear(
  tab: Status,
  sort: Sort,
  games: readonly TrackedGame[],
  today: string,
): YearGroup[] | null {
  if (tab === 'completed' && sort === 'completed') {
    return consecutive(games, (g) =>
      g.completedAt ? String(new Date(g.completedAt).getFullYear()) : 'none',
    );
  }
  if (tab === 'wishlist') {
    const live = games.filter((g) => !g.cancelled);
    const cancelled = games.filter((g) => g.cancelled);
    const groups =
      sort === 'release'
        ? consecutive(live, (g) =>
            !g.releaseDate ? 'none' : g.releaseDate < today ? 'out' : g.releaseDate.slice(0, 4),
          )
        : cancelled.length && live.length
          ? [{ key: 'all', title: '', games: live }]
          : null;
    if (!cancelled.length) return groups;
    const last = { key: 'cancelled', title: `${cancelled.length} cancelled`, games: cancelled };
    return [...(groups ?? []), last];
  }
  return null;
}

/** Groups neighbours with the same key, keeping the sort order. */
function consecutive(
  games: readonly TrackedGame[],
  keyOf: (g: TrackedGame) => string,
): YearGroup[] {
  const groups: YearGroup[] = [];
  for (const g of games) {
    const key = keyOf(g);
    const last = groups.at(-1);
    if (last?.key === key) last.games.push(g);
    else groups.push({ key, title: '', games: [g] });
  }
  for (const group of groups) {
    const n = group.games.length;
    group.title =
      group.key === 'none'
        ? `${n} without a date`
        : group.key === 'out'
          ? `${n} already out`
          : `${n} in ${group.key}`;
  }
  return groups;
}

/**
 * Your games whose title has every word you typed, ignoring case, accents and punctuation.
 * Titles that start with what you typed come first, then ones with a word starting with it,
 * then the rest, each A–Z.
 */
export function searchLibrary(games: readonly TrackedGame[], query: string): TrackedGame[] {
  const matches = titleMatcher(query);
  if (!matches) return [];
  const q = searchable(query);
  const rank = (name: string) => (name.startsWith(q) ? 0 : ` ${name}`.includes(` ${q}`) ? 1 : 2);
  return games
    .filter((game) => matches(game.name))
    .map((game) => ({ game, rank: rank(searchable(game.name)) }))
    .sort((x, y) => x.rank - y.rank || byName(x.game, y.game))
    .map(({ game }) => game);
}

/** How the Library's Events tab can be sorted. */
export type EventSort = 'airdate' | 'company' | 'year';

/** In the menu A–Z. */
export const EVENT_SORTS: readonly { key: EventSort; label: string }[] = [
  { key: 'airdate', label: 'Air date' },
  { key: 'company', label: 'Company' },
  { key: 'year', label: 'Year' },
];
export const DEFAULT_EVENT_SORT: EventSort = 'year';

/**
 * Events in their sort's order: by air date (and by year) the latest first; by company A–Z, the
 * ones without a company last, each company's latest first. `reversed` flips the main order;
 * events without a company stay last either way.
 */
export function sortEvents(
  events: readonly GamingEvent[],
  sort: EventSort,
  reversed = false,
): GamingEvent[] {
  const dir = reversed ? -1 : 1;
  const latest = (a: GamingEvent, b: GamingEvent) => b.startsAt - a.startsAt;
  if (sort !== 'company') return [...events].sort((a, b) => dir * latest(a, b));
  const name = (e: GamingEvent) => eventCompany(e)?.name ?? null;
  return [...events].sort((a, b) => {
    const na = name(a);
    const nb = name(b);
    if (na === null || nb === null)
      return Number(na === null) - Number(nb === null) || latest(a, b);
    return dir * na.localeCompare(nb) || latest(a, b);
  });
}

/** Already-sorted events split by the year they aired: "3 in 2026", then the next year. */
export function eventYearGroups(
  events: readonly GamingEvent[],
): { key: string; title: string; events: GamingEvent[] }[] {
  const groups: { key: string; title: string; events: GamingEvent[] }[] = [];
  for (const e of events) {
    const key = String(new Date(e.startsAt).getFullYear());
    const last = groups.at(-1);
    if (last?.key === key) last.events.push(e);
    else groups.push({ key, title: '', events: [e] });
  }
  for (const g of groups) g.title = `${g.events.length} in ${g.key}`;
  return groups;
}

/** Hours on a cover badge, whole: 23.5 → "24", under half an hour "<1", none "–". */
export function wholeHours(h: number | null | undefined): string {
  return !h ? '–' : h < 0.5 ? '<1' : String(Math.round(h));
}

/**
 * A cover's HowLongToBeat times: Main story, Main + extra and Completionist in whole hours
 * (["12", "20", "45"]), "–" for a time not typed in. Empty without any time.
 */
export function hltbHours(times: HltbTimes | null | undefined): string[] {
  if (!times || (!times.main && !times.extra && !times.completionist)) return [];
  return [times.main, times.extra, times.completionist].map(wholeHours);
}

/** A completed game you got the Platinum in: its cover shows a small trophy left of your time. */
export function isPlatinum(game: TrackedGame): boolean {
  return game.status === 'completed' && game.completion === 'platinum';
}

/** Which of HowLongToBeat's times matches how far you got: a Platinum is its Completionist. */
const COMPLETION_CELL: Record<Completion, number> = { main: 0, main_sides: 1, platinum: 2 };

/** A cover's HowLongToBeat badge, with your own time over the matching one. */
export interface CoverHltb {
  /** Main story, Main + extra, Completionist: ["12", "24", "31"]. */
  cells: string[];
  /** Your time played in whole hours ("34"), on covers that show it and have one. */
  mine: string | null;
  /**
   * A completed game you got the Platinum in: the trophy sits left of your time, over
   * Completionist.
   */
  platinum: boolean;
  /**
   * The badge's grid column your time (and trophy) sits in, over the time it compares with: 2, 4 or 6 for
   * Main story, Main + extra or Completionist (between them are the hairlines), or 1, over the
   * logo, without a completion style (a game you're playing, or one shelved).
   */
  mineColumn: number;
  /** How many DLC your time includes, for the puzzle piece after it; 0 without a time. */
  dlc: number;
}

/**
 * HowLongToBeat's times for a cover, when it has some: on every tab, except Wishlist games not
 * out yet. Covers that show your time played put it over the matching time instead of in a
 * badge of its own; a Platinum puts its trophy there too, over Completionist. `dlc` is how many
 * DLC that time includes.
 */
export function coverHltb(game: TrackedGame, today: string, dlc = 0): CoverHltb | null {
  if (game.status === 'wishlist' && !isReleased(game, today)) return null;
  const cells = hltbHours(game.hltb);
  if (!cells.length) return null;
  const hours = showsPlaytime(game) ? playedHours(game) : null;
  const mine = hours ? wholeHours(hours) : null;
  const cell = game.completion ? COMPLETION_CELL[game.completion] : null;
  return {
    cells,
    mine,
    platinum: isPlatinum(game),
    mineColumn: cell === null ? 1 : 2 + cell * 2,
    dlc: mine ? dlc : 0,
  };
}

/** A Library cover's width on a screen this wide (the frame stops growing at 448px). */
export function coverWidth(screen: number, dense: boolean): number {
  const inner = Math.min(screen, 448) - 32;
  return dense ? (inner - 24) / 4 : (inner - 24) / 3;
}

/** A digit's width by its size: iPhone's font, the widest of the phones' (semibold, tabular). */
const DIGIT = 0.64;

/** The width the DLC marker adds after your time: a puzzle piece, and how many from two up. */
function dlcMark(dlc: number, dense: boolean): number {
  if (!dlc) return 0;
  return 3 + (dense ? 9 : 10) + (dlc > 1 ? 1 + String(dlc).length * 11 * DIGIT : 0);
}

/**
 * Whether the badge with your time ("137h 51m") is too wide for its cover with a Platinum's trophy
 * and the DLC marker beside it, so it's drawn tighter: 4px from the edge and 4px of padding.
 */
export function clockTight(
  clock: string,
  o: { platinum: boolean; dlc: number; cover: number; dense: boolean },
): boolean {
  const digits = clock.replace(/\D/g, '').length * 11 * DIGIT;
  const units = clock.includes('m') ? 18 : 7;
  const trophy = o.platinum ? (o.dense ? 11 : 12) : 0;
  // Its padding, then 6px of cover left of it and 4px right of it.
  return digits + units + trophy + dlcMark(o.dlc, o.dense) + 12 + 10 > o.cover;
}

/**
 * Whether HowLongToBeat's badge fits its cover as it is, or is drawn compact: no logo beside the
 * times, tighter, and in smaller figures if that's still too wide (three-digit times, four a row).
 */
export function hltbFit(
  hltb: CoverHltb,
  cover: number,
  dense: boolean,
): { compact: boolean; size: number; gap: number } {
  const normalGap = dense ? 4 : 5;
  const trophy = hltb.platinum ? (dense ? 11 : 12) : 0;
  const mine = (hltb.mine?.length ?? 0) * 11 * DIGIT + trophy + dlcMark(hltb.dlc, dense);
  const columns = hltb.cells.map((cell, i) =>
    Math.max(cell.length * 11 * DIGIT, hltb.mineColumn === i * 2 + 2 ? mine : 0),
  );
  const logo = Math.max(dense ? 10 : 12, hltb.mineColumn === 1 ? mine : 0);
  // Padding, the two hairlines and five gaps; 6px of cover left of it, 2px or more right of it.
  const fixed = dense ? 10 + 2 + 20 : 11 + 2 + 25;
  const full = logo + fixed + columns.reduce((a, b) => a + b, 0);
  if (full + 8 <= cover) return { compact: false, size: 11, gap: normalGap };
  // Compact: 4px either side of it, 6px of padding, two hairlines and four gaps of 2px or more. Over the last
  // column the trophy and your time reach leftwards, so they don't widen it; nor does a time with
  // the DLC marker, which reaches past its column.
  const digits = hltb.cells.reduce((sum, cell, i) => {
    const widens = hltb.mineColumn === i * 2 + 2 && !hltb.platinum && !hltb.dlc;
    const own = widens ? (hltb.mine?.length ?? 0) : 0;
    return sum + Math.max(cell.length, own);
  }, 0);
  const fit = Math.floor(((cover - 24) / (digits * DIGIT)) * 2) / 2;
  const size = Math.min(11, Math.max(8, fit));
  // Room left over goes back into the gaps, up to the usual ones.
  const spare = Math.floor((cover - 16 - digits * DIGIT * size) / 4);
  return { compact: true, size, gap: Math.min(normalGap, Math.max(2, spare)) };
}

/**
 * The Library's Events tab: the events in your calendar still to come (or on now), soonest
 * first, which lead the tab whatever its sort, and the ones that are over. Archived ones (gone
 * from the Calendar) are kept apart, for their own group at the end of the tab.
 */
export function splitEvents(
  events: readonly GamingEvent[],
  now: number,
): { upcoming: GamingEvent[]; past: GamingEvent[]; archived: GamingEvent[] } {
  const shown = events.filter((e) => !e.archived);
  return {
    upcoming: shown.filter((e) => eventEnd(e) > now).sort((a, b) => a.startsAt - b.startsAt),
    past: shown.filter((e) => eventEnd(e) <= now),
    archived: events.filter((e) => e.archived),
  };
}

/**
 * The games a tab shows, in order, for swiping between them on a game's page: a folded year's
 * games are left out (you didn't see them).
 */
export function browseOrder(
  groups: readonly YearGroup[] | null,
  shown: readonly TrackedGame[],
  folded: (key: string) => boolean,
): number[] {
  const games = groups ? groups.filter((g) => !folded(g.key)).flatMap((g) => g.games) : shown;
  return games.map((g) => g.igdbId);
}
