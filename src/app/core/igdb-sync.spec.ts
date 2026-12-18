import {
  announceNewDate,
  cancelledNotice,
  newlyCancelled,
  releaseMoved,
  syncChanged,
  syncedFields,
  syncUpdate,
  type SyncedFields,
} from '../../../api/_lib/igdb-sync.js';
import type { ReleaseChange, TrackedGame } from '../../../api/_lib/models.js';

const now = Date.parse('2026-11-12T11:00:00Z');

type Stored = Pick<
  TrackedGame,
  'releaseDate' | 'releasePrecision' | 'releaseLabel' | 'releaseHistory'
>;
const stored = (extra: Partial<Stored> = {}): Stored => ({
  releaseDate: '2026-05-26',
  releasePrecision: 'day',
  releaseLabel: '26 May 2026',
  ...extra,
});
const synced = (extra: Partial<SyncedFields> = {}): SyncedFields => ({
  name: 'Game',
  slug: null,
  coverId: null,
  genres: [],
  developer: null,
  platforms: [],
  releaseDate: '2026-11-19',
  releasePrecision: 'day',
  releaseLabel: '19 Nov 2026',
  igdbSyncedAt: now,
  cancelled: false,
  psStoreUrl: null,
  ...extra,
});

describe('release date history', () => {
  it('saves the date a game had when IGDB moves it', () => {
    const update = syncUpdate(stored(), synced(), now);
    expect(update.releaseDate).toBe('2026-11-19');
    expect(update.releaseHistory).toEqual([
      { date: '2026-05-26', precision: 'day', label: '26 May 2026', changedAt: now },
    ]);
  });

  it('adds to the dates saved before, oldest first', () => {
    const earlier: ReleaseChange = {
      date: '2026-12-31',
      precision: 'year',
      label: '2026',
      changedAt: 1,
    };
    const update = syncUpdate(stored({ releaseHistory: [earlier] }), synced(), now);
    expect(update.releaseHistory?.map((c) => c.label)).toEqual(['2026', '26 May 2026']);
  });

  it('keeps the history as it is when only the name or cover changed', () => {
    const same = synced({
      name: 'New name',
      releaseDate: '2026-05-26',
      releaseLabel: '26 May 2026',
    });
    expect(releaseMoved(stored(), same)).toBe(false);
    expect(syncUpdate(stored(), same, now)).toBe(same);
  });

  it('saves nothing for a game that had no date yet', () => {
    const tba = stored({ releaseDate: null, releasePrecision: 'tbd', releaseLabel: 'TBA' });
    expect(releaseMoved(tba, synced())).toBe(true);
    expect(syncUpdate(tba, synced(), now).releaseHistory).toBeUndefined();
  });

  it('saves the date when a game goes back to TBA', () => {
    const update = syncUpdate(
      stored(),
      synced({ releaseDate: null, releasePrecision: 'tbd', releaseLabel: 'TBA' }),
      now,
    );
    expect(update.releaseHistory?.map((c) => c.label)).toEqual(['26 May 2026']);
  });

  it('keeps the latest 12 dates', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      date: '2026-01-01',
      precision: 'day' as const,
      label: `old ${i}`,
      changedAt: i,
    }));
    const history = syncUpdate(stored({ releaseHistory: many }), synced(), now).releaseHistory!;
    expect(history).toHaveLength(12);
    expect(history[0].label).toBe('old 1');
    expect(history.at(-1)?.label).toBe('26 May 2026');
  });
});

describe('cancelled games', () => {
  it('copies IGDB’s cancelled status', () => {
    expect(syncedFields({ id: 1, name: 'Mudang', game_status: 6 }, 'ps5').cancelled).toBe(true);
    expect(syncedFields({ id: 1, name: 'Mudang' }, 'ps5').cancelled).toBe(false);
    expect(syncedFields({ id: 1, name: 'Mudang', game_status: 0 }, 'ps5').cancelled).toBe(false);
  });

  it('counts a cancellation, or its reversal, as a change', () => {
    const game = {
      name: 'Game',
      coverId: null,
      releaseDate: '2026-11-19',
      releaseLabel: '19 Nov 2026',
    };
    expect(syncChanged(game, synced())).toBe(false);
    expect(syncChanged(game, synced({ cancelled: true }))).toBe(true);
    expect(syncChanged({ ...game, cancelled: true }, synced({ cancelled: false }))).toBe(true);
    expect(syncChanged({ ...game, cancelled: true }, synced({ cancelled: true }))).toBe(false);
  });

  it('notifies only when a Wishlist game turns cancelled', () => {
    expect(newlyCancelled({ status: 'wishlist' }, { cancelled: true })).toBe(true);
    expect(newlyCancelled({ status: 'wishlist', cancelled: true }, { cancelled: true })).toBe(
      false,
    );
    expect(newlyCancelled({ status: 'backlog' }, { cancelled: true })).toBe(false);
    expect(newlyCancelled({ status: 'wishlist', cancelled: true }, { cancelled: false })).toBe(
      false,
    );
  });

  it('sends no New date push for a cancelled game, even on the day it is cancelled', () => {
    const game = { releaseDate: '2026-12-31', releaseLabel: '2026' };
    const moved = { releaseDate: null, releaseLabel: 'TBA' };
    expect(announceNewDate(game, synced(moved))).toBe(true);
    expect(announceNewDate(game, synced({ ...moved, cancelled: true }))).toBe(false);
    expect(
      announceNewDate({ ...game, cancelled: true }, synced({ ...moved, cancelled: true })),
    ).toBe(false);
    expect(announceNewDate(game, synced({ releaseDate: '2026-12-31', releaseLabel: '2026' }))).toBe(
      false,
    );
  });

  it('says which game was cancelled and where it went', () => {
    expect(cancelledNotice({ igdbId: 7, name: 'Mudang' })).toEqual({
      title: 'Mudang was cancelled',
      body: 'It’s moved to the bottom of your Wishlist, under Cancelled.',
      url: '/game/7',
      tag: 'cancelled-7',
    });
  });
});

describe('PlayStation Store page', () => {
  const store = 'https://store.playstation.com/en-gb/concept/1';
  const game = {
    name: 'Game',
    coverId: null,
    releaseDate: '2026-11-19',
    releaseLabel: '19 Nov 2026',
  };

  it('copies the store page IGDB lists, https only', () => {
    const fields = (websites: { url: string; type?: { type: string } }[]) =>
      syncedFields({ id: 1, name: 'Game', websites }, 'ps5').psStoreUrl;
    expect(
      fields([
        { url: 'https://x.com', type: { type: 'Official Website' } },
        { url: store, type: { type: 'Playstation' } },
      ]),
    ).toBe(store);
    expect(
      fields([{ url: 'http://store.playstation.com/x', type: { type: 'Playstation' } }]),
    ).toBeNull();
    expect(syncedFields({ id: 1, name: 'Game' }, 'ps5').psStoreUrl).toBeNull();
  });

  it('counts a new, changed or removed store page as a change', () => {
    expect(syncChanged(game, synced({ psStoreUrl: store }))).toBe(true);
    expect(syncChanged({ ...game, psStoreUrl: store }, synced({ psStoreUrl: store }))).toBe(false);
    expect(syncChanged({ ...game, psStoreUrl: store }, synced())).toBe(true);
    // Stored before the page was copied, and IGDB has none: nothing to write.
    expect(syncChanged(game, synced())).toBe(false);
  });
});
