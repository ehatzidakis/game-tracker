import { eventEnd, type GamingEvent, type TrackedGame } from '../../../../api/_lib/models.js';

/** A row in the Calendar: a game coming out, or a gaming event. */
export type CalendarItem =
  | { type: 'game'; id: string; game: TrackedGame }
  | { type: 'event'; id: string; event: GamingEvent; date: string };

export interface CalendarGroup {
  key: string;
  title: string;
  items: CalendarItem[];
}

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "YYYY-MM-DD" of a time, in your time zone. */
export function localDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTH_LONG = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const QUARTER_MONTHS = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'];

/**
 * A game without an exact day, in words its header ("Later in 2027", "TBA") doesn't already say:
 * "In November", "Jul–Sep", or "Date not announced" for a year alone or no date at all.
 */
export function vagueDate(
  game: Pick<TrackedGame, 'releaseDate' | 'releasePrecision' | 'releaseLabel'>,
): string {
  const date = game.releaseDate ? new Date(`${game.releaseDate}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Date not announced';
  if (game.releasePrecision === 'month') return `In ${MONTH_LONG.format(date)}`;
  if (game.releasePrecision === 'quarter') {
    const q = /^Q([1-4])\b/.exec(game.releaseLabel)?.[1];
    return QUARTER_MONTHS[q ? Number(q) - 1 : Math.floor(date.getUTCMonth() / 3)];
  }
  if (game.releasePrecision === 'day') return game.releaseLabel;
  return 'Date not announced';
}

const MONTH_SHORT = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

/**
 * A game without an exact day where no header gives the year (the Calendar's cards): "Nov 2027",
 * "Jul–Sep 2027", "2028", or "TBA" (short enough for a cover's foot).
 */
export function vagueDateWithYear(
  game: Pick<TrackedGame, 'releaseDate' | 'releasePrecision' | 'releaseLabel'>,
): string {
  const date = game.releaseDate ? new Date(`${game.releaseDate}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime())) return 'TBA';
  const year = date.getUTCFullYear();
  if (game.releasePrecision === 'month') return `${MONTH_SHORT.format(date)} ${year}`;
  if (game.releasePrecision === 'quarter') return `${vagueDate(game)} ${year}`;
  if (game.releasePrecision === 'day') return game.releaseLabel;
  return String(year);
}

/**
 * The next games to come out: every game on the earliest exact day, today or later, among games
 * the Calendar lists (not completed or shelved). Their countdowns are the blue ones, in the
 * Calendar and the Library alike; two games out the same day are both blue.
 */
export function nextReleaseIds(games: readonly TrackedGame[], today: string): ReadonlySet<number> {
  let day: string | null = null;
  let ids = new Set<number>();
  for (const g of games) {
    if (g.status === 'completed' || g.status === 'shelved' || g.cancelled) continue;
    if (g.releasePrecision !== 'day' || !g.releaseDate || g.releaseDate < today) continue;
    if (day === null || g.releaseDate < day) {
      day = g.releaseDate;
      ids = new Set([g.igdbId]);
    } else if (g.releaseDate === day) {
      ids.add(g.igdbId);
    }
  }
  return ids;
}

/**
 * The Calendar's next items (ids): every game and event on the earliest exact day, today or later.
 * Their countdowns are the blue ones; a game and an event the same day are both blue. Events
 * under way since an earlier day don't count (they have no countdown).
 */
export function nextItemIds(groups: readonly CalendarGroup[], today: string): ReadonlySet<string> {
  let day: string | null = null;
  let ids = new Set<string>();
  for (const item of groups.flatMap((g) => g.items)) {
    const date =
      item.type === 'event'
        ? item.date
        : item.game.releasePrecision === 'day'
          ? item.game.releaseDate
          : null;
    if (!date || date < today) continue;
    if (day === null || date < day) {
      day = date;
      ids = new Set([item.id]);
    } else if (date === day) {
      ids.add(item.id);
    }
  }
  return ids;
}

/**
 * A card's countdown from countdown(): "43 days", "Tomorrow", "Out today" ("Today" for an event);
 * four a row, where a card is about 76px wide, "43d", "1d", "Today".
 */
export function cardBadge(countdown: string, dense: boolean, isEvent = false): string {
  const days = /^in (\d+) days$/.exec(countdown)?.[1];
  if (dense) {
    if (days) return `${days}d`;
    if (countdown === 'Tomorrow') return '1d';
    return 'Today';
  }
  if (days) return `${days} days`;
  return isEvent && countdown === 'Out today' ? 'Today' : countdown;
}

const gameItem = (game: TrackedGame): CalendarItem => ({
  type: 'game',
  id: `game-${game.igdbId}`,
  game,
});

/**
 * Upcoming games in calendar order: exact dates by month (a game stays until the day it comes
 * out and is gone the day after; it's in the Library all along), then vague dates
 * by year ("Later in 2027"), then TBA. Completed, shelved and cancelled games are left out.
 * Gaming events join the months on the day they start, each before that day's games, until
 * they're over (the Library's Events tab has them too, and keeps them). Archived ones are left out.
 */
export function calendarGroups(
  games: readonly TrackedGame[],
  today: string,
  events: readonly GamingEvent[] = [],
  dateOf: (ms: number) => string = localDate,
  now = Date.now(),
): CalendarGroup[] {
  // Cancelled games never come out: they're only in the Wishlist's Cancelled group.
  const relevant = games.filter(
    (g) => g.status !== 'completed' && g.status !== 'shelved' && !g.cancelled,
  );
  const byDate = (a: TrackedGame, b: TrackedGame) =>
    (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || a.name.localeCompare(b.name);

  const groups: CalendarGroup[] = [];
  const add = (key: string, title: string, item: CalendarItem) => {
    let group = groups.find((g) => g.key === key);
    if (!group) groups.push((group = { key, title, items: [] }));
    group.items.push(item);
  };

  // Exact days, games and events together: by day, events first (by time), then games by name.
  const dated: { date: string; order: number; item: CalendarItem }[] = [
    ...events
      .filter((e) => !e.archived && eventEnd(e) > now)
      .map((e) => ({ event: e, date: dateOf(e.startsAt) }))
      .map(({ event, date }) => ({
        date,
        order: event.startsAt,
        item: { type: 'event', id: `event-${event.id}`, event, date } as CalendarItem,
      })),
    ...relevant
      .filter((g) => g.releasePrecision === 'day' && g.releaseDate! >= today)
      .map((g) => ({ date: g.releaseDate!, order: Number.MAX_SAFE_INTEGER, item: gameItem(g) })),
  ];
  const nameOf = (item: CalendarItem) => (item.type === 'game' ? item.game.name : item.event.title);
  dated.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.order - b.order ||
      nameOf(a.item).localeCompare(nameOf(b.item)),
  );
  for (const { date, item } of dated) {
    const month = date.slice(0, 7);
    add(month, MONTH.format(new Date(`${month}-01T00:00:00Z`)), item);
  }

  const vague = relevant
    .filter(
      (g) =>
        g.releasePrecision !== 'day' && g.releasePrecision !== 'tbd' && g.releaseDate! >= today,
    )
    .sort(byDate);
  for (const g of vague) {
    const year = g.releaseDate!.slice(0, 4);
    add(`later-${year}`, `Later in ${year}`, gameItem(g));
  }

  const tba = relevant.filter((g) => !g.releaseDate).sort((a, b) => a.name.localeCompare(b.name));
  for (const g of tba) add('tba', 'TBA', gameItem(g));

  return groups;
}

/**
 * The Calendar's games, in order, for swiping between them on a game's page: events are left out,
 * and so are a folded month's games (you didn't see them).
 */
export function calendarBrowseOrder(
  groups: readonly CalendarGroup[],
  folded: (key: string) => boolean,
): number[] {
  return groups
    .filter((g) => !folded(g.key))
    .flatMap((g) => g.items)
    .flatMap((item) => (item.type === 'game' ? [item.game.igdbId] : []));
}
