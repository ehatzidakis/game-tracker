import type { TrackedGame } from '../../../../api/_lib/models.js';
import type { CollectionGame } from '../../core/igdb';
import {
  COLLECTION_ORDERS,
  collectionCards,
  collectionInOrder,
  collectionSummary,
} from './collection-cards';

const game = (id: number, extra: Partial<CollectionGame> = {}) =>
  ({
    id,
    name: `G${id}`,
    first_release_date: 1_000_000 + id,
    game_type: 0,
    ...extra,
  }) as CollectionGame;
const mine = (id: number, status: TrackedGame['status']) =>
  [id, { igdbId: id, status } as TrackedGame] as const;

describe('a series or franchise page', () => {
  it('lists newest first by default, or oldest first', () => {
    const games = [game(1), game(3), game(2, { first_release_date: undefined })];
    expect(COLLECTION_ORDERS.map((o) => [o.key, o.title, o.short])).toEqual([
      ['newest', 'Newest first', 'Newest'],
      ['oldest', 'Oldest first', 'Oldest'],
    ]);
    expect(collectionInOrder(games, 'newest').map((g) => g.id)).toEqual([2, 3, 1]);
    expect(collectionInOrder(games, 'oldest').map((g) => g.id)).toEqual([1, 3, 2]);
  });

  it('counts games and the ones played (Completed or Shelved)', () => {
    const lib = new Map([
      mine(1, 'completed'),
      mine(2, 'shelved'),
      mine(3, 'backlog'),
      mine(99, 'completed'),
    ]);
    expect(collectionSummary('series', [game(1), game(2), game(3), game(4)], lib)).toBe(
      'Series · 4 games · 2 played',
    );
    expect(collectionSummary('franchise', [game(5)], new Map())).toBe(
      'Franchise · 1 game · 0 played',
    );
  });

  it('tags cards for Not played, remakes, your library, and greys cancelled games', () => {
    const lib = new Map([mine(1, 'completed'), mine(2, 'wishlist')]);
    const cards = collectionCards(
      [game(1), game(2, { game_type: 9 }), game(3, { game_status: 6 })],
      lib,
    );
    expect(cards.map((c) => c.tags)).toEqual([
      ['main', 'mine'],
      ['remakes', 'unplayed', 'mine'],
      ['main', 'unplayed'],
    ]);
    expect(cards[2]).toMatchObject({ line: 'Cancelled', dim: true });
    expect(cards[0].link).toEqual(['/game', 1]);
  });
});
