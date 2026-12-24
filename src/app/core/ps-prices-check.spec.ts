import type { Firestore } from 'firebase-admin/firestore';
import type { PsPriceRecord } from '../../../api/_lib/models.js';
import { recordPrice } from '../../../api/_lib/ps-price-record.js';
import { checkedSales } from '../../../api/_lib/ps-prices.js';
import type { StorePrice } from '../../../api/_lib/ps-store.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = Date.parse('2026-12-21T12:00:00Z');

/** Just enough of Firestore (admin) for psPrices reads and writes. */
function fakeDb(docs: Record<string, object>) {
  const data = new Map(Object.entries(docs).map(([path, value]) => [path, structuredClone(value)]));
  const snap = (path: string) => {
    const value = data.get(path);
    return {
      id: path.split('/').pop()!,
      exists: value !== undefined,
      data: () => (value === undefined ? undefined : structuredClone(value)),
    };
  };
  const docRef = (path: string) => ({
    id: path.split('/').pop(),
    path,
    get: async () => snap(path),
    set: async (value: object) => {
      data.set(path, structuredClone(value));
    },
  });
  const db = {
    collection: (name: string) => ({ doc: (id: string) => docRef(`${name}/${id}`) }),
    getAll: async (...refs: { path: string }[]) => refs.map((r) => snap(r.path)),
  };
  return { db: db as unknown as Firestore, data };
}

const price = (final: number, base = 5999): StorePrice => ({
  conceptId: '1',
  productId: 'P',
  edition: 'Game',
  free: false,
  price: { base, final, discount: null, endsAt: null },
  plusPrice: null,
  launch: null,
  lowest30: null,
});
/** A record for one edition at `final`, checked at `checkedAt`. */
const stored = (id: number, final: number, checkedAt: number): PsPriceRecord =>
  recordPrice(
    null,
    id,
    { conceptId: '1', defaultProductId: 'P', editions: [price(final)] },
    '1',
    'igdb',
    checkedAt,
  );
const docs = (...records: PsPriceRecord[]) =>
  Object.fromEntries(records.map((r) => [`psPrices/${r.igdbId}`, r]));

describe('checkedSales', () => {
  it('leaves out a PS Plus-only sale for someone without PS Plus', async () => {
    const plusOnly: StorePrice = {
      ...price(5999),
      plusPrice: { base: 5999, final: 2999, discount: null, endsAt: null },
    };
    const r = recordPrice(
      null,
      1,
      { conceptId: '1', defaultProductId: 'P', editions: [plusOnly] },
      '1',
      'igdb',
      now - MINUTE,
    );
    const { db } = fakeDb(docs(r));
    expect(await checkedSales(db, [{ id: 1 }], now, { plus: false })).toEqual({ 1: null });
    expect((await checkedSales(db, [{ id: 1 }], now, { plus: true }))['1']?.plusPrice?.final).toBe(
      2999,
    );
  });

  it('refreshes a price last checked yesterday and answers from the new record', async () => {
    // A minute before the store's day ended (23:59 UTC), 12 hours ago.
    const { db } = fakeDb(docs(stored(1, 5999, Date.parse('2026-12-20T23:59:00Z'))));
    const refresh = vi.fn(async (_db: Firestore, id: number) => stored(id, 2999, now));
    const sales = await checkedSales(db, [{ id: 1 }], now, { refresh });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sales['1']?.price?.final).toBe(2999);
  });

  it('leaves a price checked earlier today alone, until the day ends', async () => {
    const { db } = fakeDb(docs(stored(1, 2999, Date.parse('2026-12-21T00:00:00Z'))));
    const refresh = vi.fn();
    const lastMinute = Date.parse('2026-12-21T23:59:59Z');
    const sales = await checkedSales(db, [{ id: 1 }], lastMinute, { refresh });
    expect(refresh).not.toHaveBeenCalled();
    expect(sales['1']?.price?.final).toBe(2999);
  });

  it('keeps the stored sale and waits an hour when the store fails', async () => {
    const { db, data } = fakeDb(docs(stored(1, 2999, now - DAY)));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const refresh = vi.fn(async () => {
      throw new Error('store down');
    });
    const sales = await checkedSales(db, [{ id: 1 }], now, { refresh });
    expect(sales['1']?.price?.final).toBe(2999);
    expect((data.get('psPrices/1') as PsPriceRecord).retryAt).toBe(now + HOUR);
  });

  it('says null for a game seen at full price, and nothing for one with no readable price', async () => {
    const { db } = fakeDb(docs(stored(1, 5999, now - DAY), stored(2, 2999, now - DAY)));
    const refresh = vi.fn(async (_db: Firestore, id: number) => {
      const record = stored(id, 5999, now);
      if (id === 2) for (const e of Object.values(record.editions)) e.current = null;
      return record;
    });
    const sales = await checkedSales(db, [{ id: 1 }, { id: 2 }], now, { refresh });
    expect(sales).toEqual({ 1: null });
  });

  it('skips a game with nothing stored when the check fails', async () => {
    const { db } = fakeDb({});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const refresh = vi.fn(async () => {
      throw new Error('store down');
    });
    await expect(checkedSales(db, [{ id: 7 }], now, { refresh })).resolves.toEqual({});
  });

  it('checks at most 3 at once', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => i + 1);
    const { db } = fakeDb(docs(...ids.map((id) => stored(id, 5999, now - DAY))));
    let running = 0;
    let most = 0;
    const refresh = vi.fn(async (_db: Firestore, id: number) => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return stored(id, 5999, now);
    });
    await checkedSales(
      db,
      ids.map((id) => ({ id })),
      now,
      { refresh },
    );
    expect(refresh).toHaveBeenCalledTimes(12);
    expect(most).toBeLessThanOrEqual(3);
  });

  it('stops starting checks after 20 seconds and answers from what is stored', async () => {
    const ids = Array.from({ length: 8 }, (_, i) => i + 1);
    const { db } = fakeDb(docs(...ids.map((id) => stored(id, 2999, now - DAY))));
    let time = 0;
    const clock = () => time;
    const refresh = vi.fn(async (_db: Firestore, id: number) => {
      await Promise.resolve();
      time += 21_000;
      return stored(id, 1999, now);
    });
    const sales = await checkedSales(
      db,
      ids.map((id) => ({ id })),
      now,
      { refresh, clock },
    );
    // The first wave of 3 had started; none after the budget ran out.
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(sales['1']?.price?.final).toBe(1999);
    expect(sales['8']?.price?.final).toBe(2999);
  });
});
