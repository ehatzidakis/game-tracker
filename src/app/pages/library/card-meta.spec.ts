import type { TrackedGame } from '../../../../api/_lib/models.js';
import { cardMeta, cardRating } from './card-meta';

const game = (extra: Partial<TrackedGame>) =>
  ({ igdbId: 1, name: 'Game', status: 'completed', ...extra }) as TrackedGame;
const options = { searching: false, nextIds: new Set<number>(), today: '2026-11-30' };
const soon = {
  releaseDate: '2026-12-03',
  releasePrecision: 'day',
  releaseLabel: '3 Dec 2026',
} as const;

describe('your rating on a Library card', () => {
  it('shows only while sorting by rating', () => {
    expect(cardRating(game({ rating: 7.5 }), { searching: false, sort: 'rating' })).toBe(7.5);
    for (const sort of ['completed', 'opencritic', 'name', 'playtime']) {
      expect(cardRating(game({ rating: 7.5 }), { searching: false, sort })).toBeNull();
    }
  });

  it('not without a rating, and not while searching (the sort isn’t in use)', () => {
    expect(cardRating(game({ rating: null }), { searching: false, sort: 'rating' })).toBeNull();
    expect(cardRating(game({ rating: 9 }), { searching: true, sort: 'rating' })).toBeNull();
  });
});

describe('what a Library card says besides the name', () => {
  it('says nothing about DLC in the caption: its copy icon does', () => {
    const dlc = { parentId: 9, parentName: 'Main' };
    expect(cardMeta(game({ ...dlc, status: 'backlog', playing: true }), options)?.text).toBe(
      'Playing',
    );
    expect(cardMeta(game({ ...dlc }), options)).toBeNull();
    expect(cardMeta(game({ ...dlc }), { ...options, searching: true })?.text).toBe('Completed');
  });

  it('a completed game: nothing, rated or not, so no empty foot is drawn', () => {
    expect(cardMeta(game({ rating: 9 }), options)).toBeNull();
    expect(cardMeta(game({ rating: null }), options)).toBeNull();
    expect(cardMeta(game({ status: 'shelved', rating: 7 }), options)).toBeNull();
    expect(cardMeta(game({ status: 'backlog', releaseDate: '2020-01-01' }), options)).toBeNull();
  });

  it('leaves Sold to the cover, so a sold game alone has no foot', () => {
    expect(cardMeta(game({ rating: 9, sold: true }), options)).toBeNull();
    const meta = cardMeta(game({ status: 'backlog', playing: true, sold: true }), options);
    expect(meta).toMatchObject({ text: 'Playing', accent: true });
    expect('sold' in meta!).toBe(false);
  });

  it('while searching: the list it’s in', () => {
    expect(cardMeta(game({ rating: 9 }), { ...options, searching: true })).toEqual({
      text: 'Completed',
      accent: false,
      dim: false,
    });
  });

  it('says Cancelled, greyed, for a cancelled Wishlist game', () => {
    const cancelled = game({ status: 'wishlist', ...soon, cancelled: true });
    expect(cardMeta(cancelled, { ...options, nextIds: new Set([1]) })).toEqual({
      text: 'Cancelled',
      accent: false,
      dim: true,
    });
    expect(cardMeta(game({ status: 'wishlist', ...soon }), options)?.dim).toBe(false);
  });

  it('a Wishlist game: its countdown (accent for the next one), or its date', () => {
    const wish = game({ status: 'wishlist', ...soon });
    expect(cardMeta(wish, options)).toMatchObject({ text: 'in 3 days', accent: false });
    expect(cardMeta(wish, { ...options, nextIds: new Set([1]) })).toMatchObject({ accent: true });
    const vague = game({
      status: 'wishlist',
      releasePrecision: 'quarter',
      releaseLabel: 'Q1 2027',
    });
    expect(cardMeta(vague, options)).toMatchObject({ text: 'Q1 2027' });
  });

  it('a Backlog game: Playing, or its countdown', () => {
    expect(cardMeta(game({ status: 'backlog', playing: true }), options)).toMatchObject({
      text: 'Playing',
      accent: true,
    });
    expect(cardMeta(game({ status: 'backlog', ...soon }), options)).toMatchObject({
      text: 'in 3 days',
    });
  });
});
