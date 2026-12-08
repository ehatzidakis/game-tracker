import { addedTo, statusStamps } from './library.service';
import type { TrackedGame } from '../../../api/_lib/models.js';

describe('statusStamps', () => {
  it('dates a game completed again by the app, not by a date you set before', () => {
    const replayed = {
      status: 'backlog',
      purchasedAt: 1,
      startedAt: null,
      completedAtManual: true,
    } as TrackedGame;
    expect(statusStamps(replayed, 'completed', 500)).toMatchObject({
      completedAt: 500,
      completedAtManual: false,
    });
  });
});

describe('addedTo', () => {
  it('says the list a game went to, DLC you own included', () => {
    expect(addedTo('backlog')).toBe('Added to Backlog');
    expect(addedTo('wishlist')).toBe('Added to Wishlist');
    expect(addedTo('completed')).toBe('Added to Completed');
  });
});
