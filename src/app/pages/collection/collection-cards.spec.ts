import type { TrackedGame } from '../../../../api/_lib/models.js';
import type { CollectionGame, ListPage } from '../../core/igdb';
import {
  COLLECTION_ORDERS,
  collectionCards,
  collectionInOrder,
  BROWSE_ORDERS,
  engineMode,
  isBrowse,
  pagedGamesKey,
  listPageCopy,
  listSummary,
} from './collection-cards';

const game = (id: number, extra: Partial<CollectionGame> = {}) =>
  ({
    id,
    name: `G${id}`,
    first_release_date: 1_000_000 + id,
    game_type: 0,
    ...extra,
  }) as CollectionGame;
const page = (games: CollectionGame[]): ListPage => ({
  name: 'X',
  image: null,
  makers: [],
  games,
  total: games.length,
  complete: true,
});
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
    const games = [game(1), game(2), game(3), game(4)];
    expect(listSummary('series', page(games), lib)).toBe('Series · 4 games · 2 played');
    expect(listSummary('franchise', page([game(5)]), new Map())).toBe(
      'Franchise · 1 game · 0 played',
    );
    expect(listSummary('character', page([game(1), game(7), game(8)]), lib)).toBe(
      'Character · 3 games · 1 played',
    );
    expect(listSummary('engine', page(games), lib)).toBe('Engine · 4 games · 2 played');
  });

  it('gives a paged engine IGDB’s count and no played (it would need every page)', () => {
    const paged = { ...page([game(1)]), total: 4213, complete: false };
    expect(listSummary('engine', paged, new Map([mine(1, 'completed')]))).toBe(
      'Engine · 4,213 games',
    );
  });

  it('loads an engine’s games at once up to 500, else in pages', () => {
    expect(engineMode(page([game(1)]))).toBe('all');
    expect(engineMode({ ...page([]), total: 501, complete: false })).toBe('paged');
  });

  it('pages games by kind and order, so switching order starts again from the other end', () => {
    expect(pagedGamesKey('engine', 7, 'oldest')).toEqual([
      'igdb-paged-games',
      'engine',
      7,
      'oldest',
    ]);
    expect(pagedGamesKey('genre', 31, 'rated')).toEqual(['igdb-paged-games', 'genre', 31, 'rated']);
    expect(pagedGamesKey('engine', 7, 'newest')).not.toEqual(pagedGamesKey('engine', 7, 'oldest'));
  });

  it('says what each kind is missing', () => {
    expect(listPageCopy('character')).toEqual({
      missing: 'There’s no such character.',
      empty: 'IGDB lists no games for this character.',
      error: 'Couldn’t load this character. Check your connection and try again.',
    });
    expect(listPageCopy('engine').missing).toBe('There’s no such engine.');
    expect(listPageCopy('series').empty).toBe('IGDB lists no games for this series.');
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

describe('a genre, theme or keyword page', () => {
  it('gives IGDB’s count of its games', () => {
    const paged = { ...page([]), total: 41203, complete: false };
    expect(listSummary('genre', paged, new Map())).toBe('Genre · 41,203 games');
    expect(listSummary('theme', { ...paged, total: 1 }, new Map())).toBe('Theme · 1 game');
    expect(listSummary('keyword', paged, new Map())).toBe('Keyword · 41,203 games');
  });

  it('shows each card’s rating after its year when ordered by rating', () => {
    const rated = game(1, { first_release_date: Date.UTC(2017, 2, 3) / 1000, total_rating: 93.6 });
    const unrated = game(2, { first_release_date: Date.UTC(2019, 0, 1) / 1000 });
    expect(collectionCards([rated], new Map(), { rating: true })[0].line).toBe('2017 · 94');
    expect(collectionCards([unrated], new Map(), { rating: true })[0].line).toBe('2019');
    expect(collectionCards([rated], new Map())[0].line).toBe('2017');
  });

  it('opens best rated first, with newest and oldest to pick', () => {
    expect(BROWSE_ORDERS.map((o) => o.key)).toEqual(['rated', 'newest', 'oldest']);
    expect(BROWSE_ORDERS[0].title).toBe('Best rated');
    expect(isBrowse('genre') && isBrowse('theme') && isBrowse('keyword')).toBe(true);
    expect(isBrowse('engine')).toBe(false);
  });

  it('says when there’s no such one', () => {
    expect(listPageCopy('keyword').missing).toBe('There’s no such keyword.');
    expect(listPageCopy('genre').empty).toBe('IGDB lists no games for this genre.');
  });
});
