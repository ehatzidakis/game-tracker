import { isPriceStale, recordPrice } from '../../../api/_lib/ps-price-record.js';
import type { StorePrice } from '../../../api/_lib/ps-store.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const offer = (final: number, base = 5999) => ({ base, final, discount: null, endsAt: null });
const price = (final: number, plus: number | null): StorePrice => ({
  conceptId: '10000333',
  productId: 'EP0700-PPSA04609_00-ELDENRING0000000',
  edition: 'ELDEN RING PS4 & PS5',
  free: false,
  price: offer(final),
  plusPrice: plus === null ? null : offer(plus),
  launch: null,
  lowest30: null,
});

describe('recordPrice', () => {
  it('records the first price without anything to alert', () => {
    const record = recordPrice(null, 119133, price(5999, 3899), '10000333', 'igdb', 1000);
    expect(record.history).toEqual([{ at: 1000, final: 5999, plusFinal: 3899 }]);
    expect(record.alertFrom).toBeNull();
    expect(record).toMatchObject({
      igdbId: 119133,
      conceptId: '10000333',
      foundBy: 'igdb',
      checkedAt: 1000,
    });
  });

  it('leaves the history alone when the price is the same', () => {
    const first = recordPrice(null, 1, price(5999, 3899), '10000333', 'igdb', 1000);
    const again = recordPrice(first, 1, price(5999, 3899), '10000333', 'igdb', 2000);
    expect(again.history).toEqual(first.history);
    expect(again.checkedAt).toBe(2000);
    expect(again.alertFrom).toBeNull();
  });

  it('prepends a change and remembers the point before it', () => {
    const first = recordPrice(null, 1, price(5999, 3899), '10000333', 'igdb', 1000);
    const next = recordPrice(first, 1, price(4499, 3899), '10000333', 'igdb', 2000);
    expect(next.history).toEqual([
      { at: 2000, final: 4499, plusFinal: 3899 },
      { at: 1000, final: 5999, plusFinal: 3899 },
    ]);
    expect(next.alertFrom).toEqual({ at: 1000, final: 5999, plusFinal: 3899 });
  });

  it('keeps the older alertFrom through a second change', () => {
    const first = recordPrice(null, 1, price(5999, 3899), '10000333', 'igdb', 1000);
    const second = recordPrice(first, 1, price(4499, null), '10000333', 'igdb', 2000);
    const third = recordPrice(second, 1, price(3999, null), '10000333', 'igdb', 3000);
    expect(third.history).toHaveLength(3);
    expect(third.alertFrom).toEqual({ at: 1000, final: 5999, plusFinal: 3899 });
  });

  it('keeps current and history when the page could not be read', () => {
    const first = recordPrice(null, 1, price(5999, 3899), '10000333', 'igdb', 1000);
    const failed = recordPrice(first, 1, null, '10000333', 'igdb', 2000);
    expect(failed.current).toEqual(first.current);
    expect(failed.history).toEqual(first.history);
    expect(failed.alertFrom).toEqual(first.alertFrom);
    expect(failed.checkedAt).toBe(2000);
  });

  it('records no history for a game with no price and no record', () => {
    const none = recordPrice(null, 1, null, null, null, 1000);
    expect(none.history).toEqual([]);
    expect(none.conceptId).toBeNull();
    expect(none.current).toBeNull();
  });
});

describe('isPriceStale', () => {
  const now = 100 * DAY;
  const withConcept = recordPrice(null, 1, price(5999, null), '10000333', 'igdb', now - 19 * HOUR);

  it('is fresh at 19 hours and stale at 20', () => {
    expect(isPriceStale({ ...withConcept, checkedAt: now - 19 * HOUR }, now)).toBe(false);
    expect(isPriceStale({ ...withConcept, checkedAt: now - 20 * HOUR }, now)).toBe(true);
  });

  it('with no concept waits 7 days since the last lookup', () => {
    const none = recordPrice(null, 1, null, null, null, now - 6 * DAY);
    expect(isPriceStale({ ...none, lookedUpAt: now - 6 * DAY }, now)).toBe(false);
    expect(isPriceStale({ ...none, lookedUpAt: now - 7 * DAY }, now)).toBe(true);
  });
});
