import type { Firestore } from 'firebase-admin/firestore';
import type { PsPriceRecord } from '../../../api/_lib/models.js';
import { runPsPriceRefresh, type PsPriceQueue } from '../../../api/_lib/ps-prices.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.parse('2026-12-18T12:00:00Z');

/** Just enough of Firestore (admin) for the price queue, counting library reads. */
function fakeDb(docs: Record<string, object>) {
  const data = new Map(Object.entries(docs).map(([path, value]) => [path, structuredClone(value)]));
  const stats = { libraryReads: 0 };
  const snap = (path: string) => {
    const value = data.get(path);
    return {
      id: path.split('/').pop()!,
      exists: value !== undefined,
      data: () => (value === undefined ? undefined : structuredClone(value)),
    };
  };
  const docRef = (path: string): unknown => ({
    id: path.split('/').pop(),
    path,
    get: async () => snap(path),
    set: async (value: object) => {
      data.set(path, structuredClone(value));
    },
    collection: (name: string) => collectionRef(`${path}/${name}`),
  });
  const collectionRef = (path: string) => ({
    doc: (id: string) => docRef(`${path}/${id}`),
    get: async () => {
      const paths = [...data.keys()].filter(
        (p) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'),
      );
      if (path.endsWith('/games')) stats.libraryReads += paths.length;
      return { docs: paths.map(snap) };
    },
    listDocuments: async () => {
      const ids = new Set(
        [...data.keys()]
          .filter((p) => p.startsWith(`${path}/`))
          .map((p) => p.slice(path.length + 1).split('/')[0]),
      );
      return [...ids].map((id) => docRef(`${path}/${id}`));
    },
  });
  return { db: { collection: collectionRef } as unknown as Firestore, data, stats };
}

const record = (igdbId: number, checkedAt: number): PsPriceRecord => ({
  igdbId,
  conceptId: '1',
  foundBy: 'igdb',
  lookedUpAt: checkedAt,
  defaultProductId: null,
  order: [],
  editions: {},
  alertPending: false,
  checkedAt,
  addOnId: null,
  addOnOf: null,
});

describe('PS price queue', () => {
  const refresh = vi.fn(async (_db: Firestore, igdbId: number, _stored: unknown, at: number) =>
    record(igdbId, at),
  );
  beforeEach(() => refresh.mockClear());

  const library = {
    'users/ann/games/1': { platforms: [167] },
    'users/ann/games/2': { platforms: [6] },
    'users/bob/games/1': { platforms: [48, 6] },
    'users/bob/games/3': { platforms: [48] },
    'users/bob/games/4': {},
  };

  it('builds the queue from PS4 and PS5 games in any library', async () => {
    const { db, data } = fakeDb(library);
    const result = await runPsPriceRefresh(db, now, 0, { rebuild: true, refresh });
    expect(result).toMatchObject({ built: true });
    const queue = data.get('meta/psPriceQueue') as PsPriceQueue;
    expect(queue.builtAt).toBe(now);
    expect([...queue.ids].sort()).toEqual([1, 3]);
  });

  it('refreshes only stale records, at most maxFetches, and drops done ids', async () => {
    const queue: PsPriceQueue = { builtAt: now - HOUR, ids: [1, 2, 3, 4] };
    const { db, data, stats } = fakeDb({
      ...library,
      'meta/psPriceQueue': queue,
      // 1: fresh, 2: stale, 3: stale, 4: never looked up.
      'psPrices/1': record(1, now - HOUR),
      'psPrices/2': record(2, now - 2 * DAY),
      'psPrices/3': record(3, now - 2 * DAY),
    });
    const result = await runPsPriceRefresh(db, now, 2, { refresh });
    expect(result).toMatchObject({ built: false, refreshed: 2 });
    expect(refresh.mock.calls.map((c) => c[1])).toEqual([2, 3]);
    expect(stats.libraryReads).toBe(0);
    // 1 was fresh, 2 and 3 refreshed: only 4 is left.
    expect((data.get('meta/psPriceQueue') as PsPriceQueue).ids).toEqual([4]);
  });

  it('stops starting lookups after 60 seconds and leaves the rest on the queue', async () => {
    let time = 0;
    const slow = vi.fn(async (_db: Firestore, igdbId: number, _stored: unknown, at: number) => {
      time += 25_000;
      return record(igdbId, at);
    });
    const { db, data } = fakeDb({
      'meta/psPriceQueue': { builtAt: now - HOUR, ids: [1, 2, 3, 4, 5] } satisfies PsPriceQueue,
    });
    const result = await runPsPriceRefresh(db, now, 40, { refresh: slow, clock: () => time });
    // Started at 0, 25 and 50 seconds; at 75 the budget is spent.
    expect(slow.mock.calls.map((c) => c[1])).toEqual([1, 2, 3]);
    expect(result).toMatchObject({ refreshed: 3, waiting: 2 });
    expect((data.get('meta/psPriceQueue') as PsPriceQueue).ids).toEqual([4, 5]);
  });

  it('keeps a game on the queue when its refresh fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = vi.fn(async () => {
      throw new Error('store down');
    });
    const { db, data } = fakeDb({
      'meta/psPriceQueue': { builtAt: now - HOUR, ids: [5] } satisfies PsPriceQueue,
    });
    const result = await runPsPriceRefresh(db, now, 10, { refresh: failing });
    expect(result).toMatchObject({ refreshed: 0, failed: 1 });
    expect((data.get('meta/psPriceQueue') as PsPriceQueue).ids).toEqual([5]);
  });

  it('builds the queue when there is none, or when a daily build was missed', async () => {
    const { db } = fakeDb(library);
    expect(await runPsPriceRefresh(db, now, 0, { refresh })).toMatchObject({ built: true });
    const old = fakeDb({ ...library, 'meta/psPriceQueue': { builtAt: now - 2 * DAY, ids: [] } });
    expect(await runPsPriceRefresh(old.db, now, 0, { refresh })).toMatchObject({ built: true });
  });
});
