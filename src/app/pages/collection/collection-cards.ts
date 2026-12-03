import type { TrackedGame } from '../../../../api/_lib/models.js';
import {
  newestFirst,
  oldestFirst,
  type CollectionGame,
  type CollectionKind,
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

/** The games in the order picked (cancelled ones always last). */
export function collectionInOrder(
  games: readonly CollectionGame[],
  order: CollectionOrder,
): CollectionGame[] {
  return order === 'newest' ? newestFirst(games) : oldestFirst(games);
}

/** The games as cards, in the order given: year (or Cancelled, greyed), your status, filter tags. */
export function collectionCards(
  games: readonly CollectionGame[],
  library: ReadonlyMap<number, TrackedGame>,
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
      line: cancelled ? 'Cancelled' : yearOf(game.first_release_date),
      dim: cancelled,
      tags,
      ...gameMarks(mine),
    };
  });
}

/** "Series · 16 games · 7 played" ("Franchise · 1 game · 0 played"). */
export function collectionSummary(
  kind: CollectionKind,
  games: readonly CollectionGame[],
  library: ReadonlyMap<number, TrackedGame>,
): string {
  const count = games.length;
  const playedCount = games.filter((g) => played(library.get(g.id))).length;
  const noun = kind === 'series' ? 'Series' : 'Franchise';
  return `${noun} · ${count} ${count === 1 ? 'game' : 'games'} · ${playedCount} played`;
}
