import type { TrackedGame } from '../../../../api/_lib/models.js';
import {
  newestFirst,
  oldestFirst,
  type BrowseKind,
  type CollectionGame,
  type ListOrder,
  type ListPage,
  type ListPageKind,
} from '../../core/igdb';
import { gameMarks, yearOf, type GridCard, type GridFilter } from '../../shared/card-grid';

/** IGDB's cancelled status. */
const CANCELLED = 6;
/** IGDB game types counted as remakes and remasters (remake, remaster, expanded game). */
const REMADE_TYPES = [8, 9, 10];

/** Played means Completed or Shelved; Playing, Backlog and Wishlist games are still to play. */
function played(game: TrackedGame | undefined): boolean {
  return game?.status === 'completed' || game?.status === 'shelved';
}

/** The grid's filters, in this order (the pill lists only ones that would leave something out). */
export const COLLECTION_FILTERS: GridFilter[] = [
  { key: 'unplayed', title: 'Not played' },
  { key: 'main', title: 'Main games' },
  { key: 'remakes', title: 'Remakes and remasters' },
  { key: 'mine', title: 'In my library' },
];

/** The page's order: newest first unless you pick oldest first (kept on this device). */
export type CollectionOrder = 'newest' | 'oldest';
export const COLLECTION_ORDERS: readonly { key: CollectionOrder; title: string; short: string }[] =
  [
    { key: 'newest', title: 'Newest first', short: 'Newest' },
    { key: 'oldest', title: 'Oldest first', short: 'Oldest' },
  ];
export const COLLECTION_ORDER_KEY = 'collection-order';

/** Genres, themes and keywords: pages of games to find something to play next. */
export function isBrowse(kind: ListPageKind): kind is BrowseKind {
  return kind === 'genre' || kind === 'theme' || kind === 'keyword';
}

/** Their order opens best rated, kept on this device apart from the series pages' order. */
export const BROWSE_ORDERS: readonly { key: ListOrder; title: string; short: string }[] = [
  { key: 'rated', title: 'Best rated', short: 'Best rated' },
  ...COLLECTION_ORDERS,
];
export const BROWSE_ORDER_KEY = 'browse-order';

/** The games in the order picked (cancelled ones always last). */
export function collectionInOrder(
  games: readonly CollectionGame[],
  order: CollectionOrder,
): CollectionGame[] {
  return order === 'newest' ? newestFirst(games) : oldestFirst(games);
}

/**
 * The games as cards, in the order given: year (or Cancelled, greyed), your status, filter tags.
 * With `rating`, the year is followed by IGDB's rating ("2017 · 94").
 */
export function collectionCards(
  games: readonly CollectionGame[],
  library: ReadonlyMap<number, TrackedGame>,
  options: { rating?: boolean } = {},
): GridCard[] {
  return games.map((game) => {
    const mine = library.get(game.id);
    const cancelled = game.game_status === CANCELLED;
    const tags = [REMADE_TYPES.includes(game.game_type ?? 0) ? 'remakes' : 'main'];
    if (!played(mine)) tags.push('unplayed');
    if (mine) tags.push('mine');
    return {
      id: game.id,
      link: ['/game', game.id],
      name: game.name,
      coverId: game.cover?.image_id,
      line: cancelled ? 'Cancelled' : cardLine(game, !!options.rating),
      dim: cancelled,
      tags,
      ...gameMarks(mine),
    };
  });
}

function cardLine(game: CollectionGame, rating: boolean): string {
  const year = yearOf(game.first_release_date);
  return rating && game.total_rating != null ? `${year} · ${Math.round(game.total_rating)}` : year;
}

const NOUN: Record<ListPageKind, string> = {
  series: 'Series',
  franchise: 'Franchise',
  character: 'Character',
  engine: 'Engine',
  genre: 'Genre',
  theme: 'Theme',
  keyword: 'Keyword',
};

/**
 * "Series · 16 games · 7 played" ("Franchise · 1 game · 0 played"); an engine whose games come in
 * pages: "Engine · 4,213 games" from IGDB's count, without played (that needs every page).
 */
export function listSummary(
  kind: ListPageKind,
  page: ListPage,
  library: ReadonlyMap<number, TrackedGame>,
): string {
  const count = page.complete ? page.games.length : page.total;
  const games = `${NOUN[kind]} · ${count.toLocaleString('en-GB')} ${count === 1 ? 'game' : 'games'}`;
  if (!page.complete) return games;
  const playedCount = page.games.filter((g) => played(library.get(g.id))).length;
  return `${games} · ${playedCount} played`;
}

/** An engine's games all at once (up to 500), or 100 at a time from IGDB. */
export function engineMode(page: ListPage): 'all' | 'paged' {
  return page.complete ? 'all' : 'paged';
}

/** The paged games' query key: a new order is a new list, fetched from its first page. */
export function pagedGamesKey(kind: 'engine' | BrowseKind, id: number, order: ListOrder) {
  return ['igdb-paged-games', kind, id, order] as const;
}

/** What the page says when the thing isn't there, has no games, or didn't load. */
export function listPageCopy(kind: ListPageKind): {
  missing: string;
  empty: string;
  error: string;
} {
  return {
    missing: `There’s no such ${kind}.`,
    empty: `IGDB lists no games for this ${kind}.`,
    error: `Couldn’t load this ${kind}. Check your connection and try again.`,
  };
}
