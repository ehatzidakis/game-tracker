import type { TrackedGame } from '../../../../api/_lib/models.js';
import { trackedLabel } from './discover-lists';

describe('trackedLabel', () => {
  it('names a DLC’s list like a game’s, not "Owned"', () => {
    const dlc = (status: TrackedGame['status']) =>
      ({ igdbId: 2, name: 'DLC', status, parentId: 1 }) as TrackedGame;
    expect(trackedLabel(dlc('backlog'))).toBe('Backlog');
    expect(trackedLabel(dlc('shelved'))).toBe('Shelved');
    expect(trackedLabel(dlc('wishlist'))).toBe('Wishlist');
  });
});
