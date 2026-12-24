import type { EditionRecord, PricePoint, PsPriceRecord } from '../../../api/_lib/models.js';
import {
  chooseEdition,
  isPriceRecord,
  isPriceStale,
  priceViewOf,
  recordPrice,
  saleOf,
} from '../../../api/_lib/ps-price-record.js';
import { payable, priceDropNotice, runPriceAlerts } from '../../../api/_lib/ps-prices.js';
import type { StoreEditions, StorePrice } from '../../../api/_lib/ps-store.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const offer = (final: number, base = 5999) => ({ base, final, discount: null, endsAt: null });
const price = (final: number, plus: number | null, productId = 'P'): StorePrice => ({
  conceptId: '10000333',
  productId,
  edition: 'ELDEN RING PS4 & PS5',
  free: false,
  price: offer(final),
  plusPrice: plus === null ? null : offer(plus),
  launch: null,
  lowest30: null,
});
/** What the store page gave: the first edition is the default. */
const editions = (...prices: StorePrice[]): StoreEditions => ({
  conceptId: '10000333',
  defaultProductId: prices[0].productId,
  editions: prices,
});
/** A single edition, P, as the store page gave it. */
const one = (final: number, plus: number | null) => editions(price(final, plus));

describe('recordPrice', () => {
  it('records the first price without anything to alert', () => {
    const record = recordPrice(null, 119133, one(5999, 3899), '10000333', 'igdb', 1000);
    expect(record.editions['P'].history).toEqual([{ at: 1000, final: 5999, plusFinal: 3899 }]);
    expect(record.editions['P'].alertFrom).toBeNull();
    expect(record.alertPending).toBe(false);
    expect(record).toMatchObject({
      igdbId: 119133,
      conceptId: '10000333',
      foundBy: 'igdb',
      defaultProductId: 'P',
      checkedAt: 1000,
    });
  });

  it("records every edition, in the store's order, with its first history point", () => {
    const record = recordPrice(
      null,
      1,
      editions(price(5999, null, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      1000,
    );
    expect(record.order).toEqual(['A', 'B']);
    expect(record.editions['B'].history).toEqual([{ at: 1000, final: 7999, plusFinal: null }]);
    expect(record.editions['A'].current?.price?.final).toBe(5999);
    expect(record.alertPending).toBe(false);
  });

  it('marks the history point of a free edition, without a price to alert on', () => {
    const free: StorePrice = { ...price(0, null), free: true, price: null };
    const first = recordPrice(null, 1, editions(free), '10000333', 'igdb', 1000);
    expect(first.editions['P'].history).toEqual([
      { at: 1000, final: null, plusFinal: null, free: true },
    ]);
    const again = recordPrice(first, 1, editions(free), '10000333', 'igdb', 2000);
    expect(again.editions['P'].history).toHaveLength(1);
    expect(again.editions['P'].alertFrom).toBeNull();
    const paid = recordPrice(null, 1, one(5999, null), '10000333', 'igdb', 1000);
    expect('free' in paid.editions['P'].history[0]).toBe(false);
  });

  it('leaves the history alone when the price is the same', () => {
    const first = recordPrice(null, 1, one(5999, 3899), '10000333', 'igdb', 1000);
    const again = recordPrice(first, 1, one(5999, 3899), '10000333', 'igdb', 2000);
    expect(again.editions['P'].history).toEqual(first.editions['P'].history);
    expect(again.checkedAt).toBe(2000);
    expect(again.editions['P'].alertFrom).toBeNull();
  });

  it('prepends a change and remembers the point before it', () => {
    const first = recordPrice(null, 1, one(5999, 3899), '10000333', 'igdb', 1000);
    const next = recordPrice(first, 1, one(4499, 3899), '10000333', 'igdb', 2000);
    expect(next.editions['P'].history).toEqual([
      { at: 2000, final: 4499, plusFinal: 3899, base: 5999 },
      { at: 1000, final: 5999, plusFinal: 3899 },
    ]);
    expect(next.editions['P'].alertFrom).toEqual({ at: 1000, final: 5999, plusFinal: 3899 });
    expect(next.alertPending).toBe(true);
  });

  it('saves the full price on a point only while the price is on sale', () => {
    const first = recordPrice(null, 1, one(5999, null), '10000333', 'igdb', 1000);
    const sale = recordPrice(first, 1, one(3599, null), '10000333', 'igdb', 2000);
    expect(sale.editions['P'].history[0]).toEqual({
      at: 2000,
      final: 3599,
      plusFinal: null,
      base: 5999,
    });
    expect('base' in sale.editions['P'].history[1]).toBe(false);
  });

  it('keeps the older alertFrom through a second change', () => {
    const first = recordPrice(null, 1, one(5999, 3899), '10000333', 'igdb', 1000);
    const second = recordPrice(first, 1, one(4499, null), '10000333', 'igdb', 2000);
    const third = recordPrice(second, 1, one(3999, null), '10000333', 'igdb', 3000);
    expect(third.editions['P'].history).toHaveLength(3);
    expect(third.editions['P'].alertFrom).toEqual({ at: 1000, final: 5999, plusFinal: 3899 });
  });

  it('sets alertFrom only on the edition whose price changed', () => {
    const first = recordPrice(
      null,
      1,
      editions(price(5999, null, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      1000,
    );
    const next = recordPrice(
      first,
      1,
      editions(price(4999, null, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      2000,
    );
    expect(next.editions['A'].alertFrom).toEqual({ at: 1000, final: 5999, plusFinal: null });
    expect(next.editions['B'].alertFrom).toBeNull();
    expect(next.editions['B'].history).toHaveLength(1);
    expect(next.alertPending).toBe(true);
  });

  it("keeps a missing edition's history and alert, with no current price", () => {
    const first = recordPrice(
      null,
      1,
      editions(price(5999, null, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      1000,
    );
    const dropped = recordPrice(
      first,
      1,
      editions(price(5999, null, 'A'), price(6999, null, 'B')),
      '10000333',
      'igdb',
      2000,
    );
    const next = recordPrice(
      dropped,
      1,
      editions(price(5999, null, 'A')),
      '10000333',
      'igdb',
      3000,
    );
    expect(next.editions['B'].current).toBeNull();
    expect(next.editions['B'].history).toEqual(dropped.editions['B'].history);
    expect(next.editions['B'].alertFrom).toEqual(dropped.editions['B'].alertFrom);
    expect(next.editions['B'].alertFrom).not.toBeNull();
    expect(next.order).toEqual(['A', 'B']);
    expect(next.alertPending).toBe(true);
  });

  it("drops every current price when the page can't be read, keeping histories", () => {
    const first = recordPrice(
      null,
      1,
      editions(price(5999, 3899, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      1000,
    );
    const failed = recordPrice(first, 1, null, '10000333', 'igdb', 2000);
    expect(failed.editions['A'].current).toBeNull();
    expect(failed.editions['B'].current).toBeNull();
    expect(failed.editions['A'].history).toEqual(first.editions['A'].history);
    expect(failed.editions['B'].history).toEqual(first.editions['B'].history);
    expect(failed.defaultProductId).toBe('A');
    expect(failed.order).toEqual(['A', 'B']);
    expect(failed.checkedAt).toBe(2000);
  });

  it('records no editions for a game with no price and no record', () => {
    const none = recordPrice(null, 1, null, null, null, 1000);
    expect(none.editions).toEqual({});
    expect(none.order).toEqual([]);
    expect(none.defaultProductId).toBeNull();
    expect(none.conceptId).toBeNull();
    expect(none.alertPending).toBe(false);
  });
});

describe('chooseEdition', () => {
  const list = [
    { productId: 'A', current: null },
    { productId: 'B', current: 'b' },
    { productId: 'C', current: 'c' },
  ];

  it('is the pick when it has a current price', () => {
    expect(chooseEdition(list, 'B', 'C')?.productId).toBe('C');
  });

  it('is the default when the pick has no current price or is unknown', () => {
    expect(chooseEdition(list, 'B', 'A')?.productId).toBe('B');
    expect(chooseEdition(list, 'B', 'Z')?.productId).toBe('B');
    expect(chooseEdition(list, 'B', null)?.productId).toBe('B');
  });

  it('is the first priced edition when the default has no price', () => {
    expect(chooseEdition(list, 'A', null)?.productId).toBe('B');
  });

  it('is null when nothing has a price', () => {
    expect(chooseEdition([{ productId: 'A', current: null }], 'A', 'A')).toBeNull();
    expect(chooseEdition([], null, null)).toBeNull();
  });
});

describe('isPriceRecord', () => {
  it('treats an old-shape record as missing', () => {
    expect(isPriceRecord({ current: null, history: [] })).toBe(false);
    expect(isPriceRecord(undefined)).toBe(false);
    expect(isPriceRecord(recordPrice(null, 1, one(5999, null), '1', 'igdb', 1))).toBe(true);
  });

  it('reads a record without addOnId as missing', () => {
    const { addOnId: _dropped, ...before } = recordPrice(null, 1, one(5999, null), '1', 'igdb', 1);
    expect(isPriceRecord(before)).toBe(false);
    expect(isPriceRecord({ ...before, addOnId: null })).toBe(true);
    expect(isPriceRecord({ ...before, addOnId: 'EP1-X' })).toBe(true);
  });
});

describe('recordPrice for an add-on', () => {
  it('writes null add-on fields for a game', () => {
    const record = recordPrice(null, 1, one(5999, null), '10000333', 'igdb', 1000);
    expect(record.addOnId).toBeNull();
    expect(record.addOnOf).toBeNull();
  });

  it("writes the add-on's product id and its main game's IGDB id", () => {
    const record = recordPrice(
      null,
      404917,
      one(999, null),
      '10011556',
      'igdb',
      1000,
      'EP1-X',
      320137,
    );
    expect(record).toMatchObject({ addOnId: 'EP1-X', addOnOf: 320137, conceptId: '10011556' });
    const missing = recordPrice(record, 404917, null, '10011556', 'igdb', 2000, null, 320137);
    expect(missing).toMatchObject({ addOnId: null, addOnOf: 320137 });
  });
});

describe('priceViewOf', () => {
  it('opens the add-on page, else the concept page, else nothing', () => {
    const game = recordPrice(null, 1, one(5999, null), '10000333', 'igdb', 1000);
    expect(priceViewOf(game).storeUrl).toBe('https://store.playstation.com/en-gr/concept/10000333');
    const addOn = { ...game, addOnId: 'EP1-X', addOnOf: 9 };
    expect(priceViewOf(addOn).storeUrl).toBe('https://store.playstation.com/en-gr/product/EP1-X');
    const none = recordPrice(null, 1, null, null, null, 1000);
    expect(priceViewOf(none).storeUrl).toBeNull();
    expect(priceViewOf(null)).toEqual({
      conceptId: null,
      defaultProductId: null,
      editions: [],
      storeUrl: null,
    });
  });

  it('lists the editions in order', () => {
    const record = recordPrice(
      null,
      1,
      editions(price(5999, null, 'A'), price(7999, null, 'B')),
      '10000333',
      'igdb',
      1000,
    );
    expect(priceViewOf(record).editions.map((e) => e.productId)).toEqual(['A', 'B']);
  });
});

describe('isPriceStale', () => {
  const now = 100 * DAY;
  const withConcept = recordPrice(null, 1, one(5999, null), '10000333', 'igdb', now - 19 * HOUR);

  it('is fresh at 19 hours and stale at 20', () => {
    expect(isPriceStale({ ...withConcept, checkedAt: now - 19 * HOUR }, now)).toBe(false);
    expect(isPriceStale({ ...withConcept, checkedAt: now - 20 * HOUR }, now)).toBe(true);
  });

  it('checks a page that showed no price again after 2 hours', () => {
    const empty = recordPrice(null, 1, null, '10000333', 'igdb', now);
    expect(isPriceStale({ ...empty, checkedAt: now - 1 * HOUR }, now)).toBe(false);
    expect(isPriceStale({ ...empty, checkedAt: now - 2 * HOUR }, now)).toBe(true);
  });

  it('waits for retryAt after a failed check, then is due again', () => {
    const failed = { ...withConcept, checkedAt: now - 30 * HOUR, retryAt: now + HOUR };
    expect(isPriceStale(failed, now)).toBe(false);
    expect(isPriceStale(failed, now + HOUR)).toBe(true);
  });

  it('drops retryAt once a check succeeds', () => {
    const failed = { ...withConcept, retryAt: now + HOUR };
    expect(
      recordPrice(failed, 1, one(5999, null), '10000333', 'igdb', now).retryAt,
    ).toBeUndefined();
  });

  it('with no concept waits 7 days since the last lookup', () => {
    const none = recordPrice(null, 1, null, null, null, now - 6 * DAY);
    expect(isPriceStale({ ...none, lookedUpAt: now - 6 * DAY }, now)).toBe(false);
    expect(isPriceStale({ ...none, lookedUpAt: now - 7 * DAY }, now)).toBe(true);
  });

  it("searches again for a DLC's missing add-on only 7 days after the last lookup", () => {
    const missing = recordPrice(null, 1, null, '10011556', 'igdb', now, null, 9);
    // Not the 2-hour recheck of an empty page: the add-on search waits 7 days.
    expect(
      isPriceStale({ ...missing, checkedAt: now - 3 * HOUR, lookedUpAt: now - 6 * DAY }, now),
    ).toBe(false);
    expect(
      isPriceStale({ ...missing, checkedAt: now - 3 * HOUR, lookedUpAt: now - 7 * DAY }, now),
    ).toBe(true);
    const waiting = { ...missing, lookedUpAt: now - 8 * DAY, retryAt: now + HOUR };
    expect(isPriceStale(waiting, now)).toBe(false);
  });

  it('goes by `since` alone when given, whatever the age', () => {
    const since = now - 22 * HOUR;
    expect(isPriceStale({ ...withConcept, checkedAt: since - 1 }, now, since)).toBe(true);
    expect(isPriceStale({ ...withConcept, checkedAt: since }, now, since)).toBe(false);
    const empty = recordPrice(null, 1, null, '1', 'igdb', now - 3 * HOUR);
    expect(isPriceStale(empty, now, since)).toBe(false);
  });

  it('keeps the concept wait and retryAt whatever `since` says', () => {
    const none = recordPrice(null, 1, null, null, null, now - DAY);
    expect(isPriceStale(none, now, now)).toBe(false);
    const waiting = { ...withConcept, checkedAt: now - HOUR, retryAt: now + HOUR };
    expect(isPriceStale(waiting, now, now)).toBe(false);
  });

  it('keeps the usual rechecks for an add-on that was found', () => {
    const found = recordPrice(null, 1, one(999, null), '10011556', 'igdb', now, 'EP1-X', 9);
    expect(
      isPriceStale({ ...found, lookedUpAt: now - 30 * DAY, checkedAt: now - 19 * HOUR }, now),
    ).toBe(false);
    expect(
      isPriceStale({ ...found, lookedUpAt: now - 30 * DAY, checkedAt: now - 20 * HOUR }, now),
    ).toBe(true);
  });
});

describe('payable', () => {
  // Everyone pays 47.99, PS Plus members 38.99 (stacked sales).
  const point: PricePoint = { at: 1, final: 4799, plusFinal: 3899 };

  it('is the lower price for a member and for an unknown account', () => {
    expect(payable(point, true)).toBe(3899);
    expect(payable(point, undefined)).toBe(3899);
  });

  it('is what everyone pays for a non-member', () => {
    expect(payable(point, false)).toBe(4799);
  });

  it('is null when not for sale, and ignores a missing Plus price', () => {
    expect(payable({ at: 1, final: null, plusFinal: null }, true)).toBeNull();
    expect(payable({ at: 1, final: 4799, plusFinal: null }, true)).toBe(4799);
  });
});

describe('priceDropNotice', () => {
  const game = { igdbId: 7, name: 'Elden Ring', coverId: 'co1' };
  const sale = (final: number, discount: string): StorePrice => ({
    ...price(5999, null),
    price: { base: 5999, final, discount, endsAt: null },
  });

  it('starts the body with a real euro sign', () => {
    const current: StorePrice = { ...price(5999, null), price: offer(3999) };
    expect(priceDropNotice(game, current, true)?.body.charCodeAt(0)).toBe(0x20ac);
  });

  it('names the PS Plus price and its discount', () => {
    const current: StorePrice = {
      ...sale(4799, '-20%'),
      plusPrice: { base: 5999, final: 3899, discount: '-35%', endsAt: null },
    };
    expect(priceDropNotice(game, current, true)).toEqual({
      title: 'Elden Ring is cheaper',
      body: '€38.99 (-35%) with PS Plus',
      url: '/game/7',
      tag: 'price-7',
      icon: 'https://images.igdb.com/igdb/image/upload/t_cover_small/co1.jpg',
    });
  });

  it('names the everyone price for a non-member', () => {
    const current: StorePrice = {
      ...sale(4799, '-20%'),
      plusPrice: { base: 5999, final: 3899, discount: '-35%', endsAt: null },
    };
    expect(priceDropNotice(game, current, false)?.body).toBe('€47.99 (-20%)');
  });

  it('leads with the edition name when one is given', () => {
    const current: StorePrice = { ...sale(7999, '-20%') };
    expect(priceDropNotice(game, current, true, 'Deluxe Edition')?.body).toBe(
      'Deluxe Edition: €79.99 (-20%)',
    );
  });

  it('is null with nothing to pay', () => {
    expect(priceDropNotice(game, { ...price(5999, null), price: null }, true)).toBeNull();
  });
});

/** Just enough Firestore for the alerts: psPrices (queried), users and their games. */
function alertDb(docs: Record<string, object>, beforeUpdate: (path: string) => void = () => {}) {
  const data = new Map(Object.entries(docs).map(([k, v]) => [k, structuredClone(v)]));
  /** Bumped on every write, like Firestore's updateTime. */
  const versions = new Map<string, number>();
  const snap = (path: string) => ({
    id: path.split('/').pop()!,
    exists: data.has(path),
    data: () => (data.has(path) ? structuredClone(data.get(path)) : undefined),
    updateTime: versions.get(path) ?? 0,
    ref: docRef(path),
  });
  const docRef = (path: string): never =>
    ({
      id: path.split('/').pop(),
      path,
      get: async () => snap(path),
      update: async (fields: object, precondition?: { lastUpdateTime?: number }) => {
        beforeUpdate(path);
        if (precondition && precondition.lastUpdateTime !== (versions.get(path) ?? 0)) {
          throw new Error('FAILED_PRECONDITION');
        }
        versions.set(path, (versions.get(path) ?? 0) + 1);
        data.set(path, { ...data.get(path), ...fields });
      },
      collection: (name: string) => collection(`${path}/${name}`),
    }) as never;
  const collection = (path: string): never =>
    ({
      doc: (id: string) => docRef(`${path}/${id}`),
      where: (field: string, _op: string, value: unknown) => ({
        get: async () => ({
          docs: [...data.keys()]
            .filter((p) => p.startsWith(`${path}/`))
            .filter((p) => (data.get(p) as Record<string, unknown>)[field] === value)
            .map(snap),
        }),
      }),
      listDocuments: async () => {
        const ids = new Set(
          [...data.keys()]
            .filter((p) => p.startsWith(`${path}/`))
            .map((p) => p.slice(path.length + 1).split('/')[0]),
        );
        return [...ids].map((id) => docRef(`${path}/${id}`));
      },
    }) as never;
  const touch = (path: string) => versions.set(path, (versions.get(path) ?? 0) + 1);
  return { db: { collection } as never, data, touch };
}

describe('runPriceAlerts', () => {
  const was: PricePoint = { at: 1, final: 4799, plusFinal: 4799 };
  const record = (now: PricePoint, from: PricePoint = was): PsPriceRecord => ({
    ...recordPrice(null, 7, one(5999, null), '10000333', 'igdb', 1),
    igdbId: 7,
    alertPending: true,
    editions: {
      P: {
        productId: 'P',
        current: {
          ...price(now.final ?? 0, now.plusFinal),
          price: { base: 5999, final: now.final ?? 0, discount: '-20%', endsAt: null },
          plusPrice:
            now.plusFinal === null || now.plusFinal === now.final
              ? null
              : { base: 5999, final: now.plusFinal, discount: '-35%', endsAt: null },
        },
        history: [now, from],
        alertFrom: from,
      },
    },
  });
  const alertFromOf = (data: Map<string, unknown>) =>
    (data.get('psPrices/7') as PsPriceRecord).editions['P'].alertFrom;
  const wishlist = { igdbId: 7, name: 'Elden Ring', coverId: 'c', status: 'wishlist' };
  const run = async (
    docs: Record<string, object>,
  ): Promise<{ sent: string[]; data: Map<string, unknown> }> => {
    const { db, data } = alertDb(docs);
    const sent: string[] = [];
    await runPriceAlerts(db, 10, async (ref, payload) => {
      sent.push(`${(ref as unknown as { id: string }).id}: ${payload.body}`);
      return 1;
    });
    return { sent, data };
  };
  // Plus price drops, everyone's does not.
  const plusDrop = record({ at: 2, final: 4799, plusFinal: 3899 });
  const everyoneDrop = record({ at: 2, final: 3999, plusFinal: 3999 });

  it('alerts a member once, then has nothing left to send', async () => {
    const docs = {
      'psPrices/7': plusDrop,
      'users/ann': { psn: { plus: true } },
      'users/ann/games/7': wishlist,
    };
    const first = await run(docs);
    expect(first.sent).toEqual(['ann: €38.99 (-35%) with PS Plus']);
    expect(alertFromOf(first.data)).toBeNull();
    expect((first.data.get('psPrices/7') as PsPriceRecord).alertPending).toBe(false);
    const second = await run(Object.fromEntries(first.data) as Record<string, object>);
    expect(second.sent).toEqual([]);
  });

  it('does not alert a non-member or an unknown account about a Plus-only drop', async () => {
    const { sent } = await run({
      'psPrices/7': plusDrop,
      'users/ann': { psn: { plus: false } },
      'users/ann/games/7': wishlist,
      'users/bob': { psn: { onlineId: 'b' } },
      'users/bob/games/7': wishlist,
      'users/cat': {},
      'users/cat/games/7': wishlist,
    });
    expect(sent).toEqual([]);
  });

  it('alerts non-members and unknown accounts when what everyone pays dropped', async () => {
    const { sent } = await run({
      'psPrices/7': everyoneDrop,
      'users/ann': { psn: { plus: false } },
      'users/ann/games/7': wishlist,
      'users/bob': {},
      'users/bob/games/7': wishlist,
    });
    expect(sent).toEqual(['ann: €39.99 (-20%)', 'bob: €39.99 (-20%)']);
  });

  it('skips pre-orders, other statuses, games not owned and turned-off alerts', async () => {
    const { sent, data } = await run({
      'psPrices/7': everyoneDrop,
      'users/ann': { priceAlerts: false },
      'users/ann/games/7': wishlist,
      'users/bob': {},
      'users/bob/games/7': { ...wishlist, preordered: true },
      'users/cat': {},
      'users/cat/games/7': { ...wishlist, status: 'backlog' },
      'users/dan': {},
    });
    expect(sent).toEqual([]);
    expect(alertFromOf(data)).toBeNull();
  });

  it('does not alert a price rise', async () => {
    const { sent } = await run({
      'psPrices/7': record({ at: 2, final: 5999, plusFinal: 5999 }),
      'users/ann': { psn: { plus: true } },
      'users/ann/games/7': wishlist,
    });
    expect(sent).toEqual([]);
  });

  describe('by edition', () => {
    const point = (final: number): PricePoint => ({ at: 1, final, plusFinal: final });
    const NAMES: Record<string, string> = {
      A: 'ELDEN RING PS4 & PS5',
      B: 'ELDEN RING Deluxe Edition PS4 & PS5',
      C: 'ELDEN RING Collector Edition PS5',
    };
    /** An edition now at `final`; `from` set means it dropped from there and is waiting to alert. */
    const edition = (
      id: string,
      final: number | null,
      from: number | null = null,
    ): EditionRecord => ({
      productId: id,
      current:
        final === null
          ? null
          : { ...price(final, null, id), edition: NAMES[id], price: offer(final, 7999) },
      history: final === null ? [] : from === null ? [point(final)] : [point(final), point(from)],
      alertFrom: from === null ? null : point(from),
    });
    const many = (...eds: EditionRecord[]): PsPriceRecord => ({
      ...record(was),
      defaultProductId: 'A',
      order: eds.map((e) => e.productId),
      editions: Object.fromEntries(eds.map((e) => [e.productId, e])),
      alertPending: eds.some((e) => e.alertFrom !== null),
    });
    const pickedBy = (pick?: string) => ({ ...wishlist, ...(pick ? { psEdition: pick } : {}) });
    const editionsOf = (data: Map<string, unknown>) =>
      (data.get('psPrices/7') as PsPriceRecord).editions;

    it('alerts a user about the edition they picked', async () => {
      const { sent } = await run({
        'psPrices/7': many(edition('A', 5999), edition('B', 5999, 7999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy('B'),
        'users/bob': {},
        'users/bob/games/7': pickedBy(),
      });
      expect(sent).toEqual(['ann: Deluxe Edition: €59.99']);
    });

    it("names an edition titled like the game by the store's edition name", async () => {
      const deluxe = edition('B', 5999, 7999);
      deluxe.current = { ...deluxe.current!, edition: NAMES['A'], editionName: 'Deluxe Edition' };
      const { sent } = await run({
        'psPrices/7': many(edition('A', 5999), deluxe),
        'users/ann': {},
        'users/ann/games/7': pickedBy('B'),
      });
      expect(sent).toEqual(['ann: Deluxe Edition: €59.99']);
    });

    it('keeps the euro sign real in a named-edition body', async () => {
      const { sent } = await run({
        'psPrices/7': many(edition('A', 5999), edition('B', 5999, 7999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy('B'),
      });
      expect(sent[0].split(': ')[2].charCodeAt(0)).toBe(0x20ac);
    });

    it('alerts a user without a pick about the default edition, with the body as before', async () => {
      const { sent } = await run({
        'psPrices/7': many(edition('A', 4999, 5999), edition('B', 7999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy(),
        'users/bob': {},
        'users/bob/games/7': pickedBy('B'),
      });
      expect(sent).toEqual(['ann: €49.99']);
    });

    it('uses the default for a pick that has no price now', async () => {
      const { sent } = await run({
        'psPrices/7': many(edition('A', 4999, 5999), edition('C', null)),
        'users/ann': {},
        'users/ann/games/7': pickedBy('C'),
      });
      expect(sent).toEqual(['ann: €49.99']);
    });

    it('sends the default-edition user nothing for a change on an edition nobody picked', async () => {
      const { sent, data } = await run({
        'psPrices/7': many(edition('A', 5999), edition('B', 5999, 7999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy(),
      });
      expect(sent).toEqual([]);
      expect(editionsOf(data)['B'].alertFrom).toBeNull();
    });

    it('clears every edition alertFrom and alertPending, even when the send throws', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { db, data } = alertDb({
        'psPrices/7': many(edition('A', 4999, 5999), edition('B', 5999, 7999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy('B'),
      });
      await runPriceAlerts(db, 10, async () => {
        throw new Error('push failed');
      });
      expect(editionsOf(data)['A'].alertFrom).toBeNull();
      expect(editionsOf(data)['B'].alertFrom).toBeNull();
      expect((data.get('psPrices/7') as PsPriceRecord).alertPending).toBe(false);
    });

    it('never alerts for a switch of pick', async () => {
      // Nothing is pending (B was cheaper all along): the query returns no record.
      const { sent } = await run({
        'psPrices/7': many(edition('A', 5999), edition('B', 4999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy('B'),
      });
      expect(sent).toEqual([]);
    });

    it('skips a pending document of the wrong shape and still handles the others', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { sent } = await run({
        'psPrices/9': { igdbId: 9, alertPending: true },
        'psPrices/7': many(edition('A', 4999, 5999)),
        'users/ann': {},
        'users/ann/games/7': pickedBy(),
      });
      expect(sent).toEqual(['ann: €49.99']);
      expect(error).toHaveBeenCalled();
    });
  });

  describe('when something goes wrong', () => {
    const two = {
      'psPrices/7': everyoneDrop,
      'users/ann': {},
      'users/ann/games/7': wishlist,
      'users/bob': {},
      'users/bob/games/7': wishlist,
    };
    const flaky = (sent: string[]) => async (ref: unknown, payload: { body: string }) => {
      const id = (ref as { id: string }).id;
      if (id === 'ann') throw new Error('push failed');
      sent.push(`${id}: ${payload.body}`);
      return 1;
    };
    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));

    it('still sends to the next user when one send throws', async () => {
      const { db } = alertDb(two);
      const sent: string[] = [];
      await runPriceAlerts(db, 10, flaky(sent));
      expect(sent).toEqual(['bob: €39.99 (-20%)']);
    });

    it('clears alertFrom even when every send throws, so a second run sends nothing', async () => {
      const { db, data } = alertDb(two);
      const failing = async () => {
        throw new Error('push failed');
      };
      await runPriceAlerts(db, 10, failing);
      expect(alertFromOf(data)).toBeNull();
      const sent: string[] = [];
      await runPriceAlerts(db, 10, async (_ref, payload) => {
        sent.push(payload.body);
        return 1;
      });
      expect(sent).toEqual([]);
    });

    it('skips a record a game-page refresh rewrote meanwhile, leaving it for the next run', async () => {
      // The refresh lands between the read and the clearing.
      let refreshed = (): void => {};
      const { db, data, touch } = alertDb(two, (path) => {
        if (path === 'psPrices/7') refreshed();
      });
      refreshed = () => touch('psPrices/7');
      const sent: string[] = [];
      const result = await runPriceAlerts(db, 10, async (_ref, payload) => {
        sent.push(payload.body);
        return 1;
      });
      expect(sent).toEqual([]);
      expect(result.sent).toBe(0);
      expect(alertFromOf(data)).not.toBeNull();
    });
  });
});

describe('saleOf', () => {
  const now = 1_000 * DAY;
  const record = (...prices: StorePrice[]) =>
    recordPrice(null, 1, editions(...prices), '10000333', 'igdb', now - HOUR);

  it('gives the default edition’s offers when one is on sale, the full-price one as null', () => {
    expect(saleOf(record(price(2999, null)), null, now)).toEqual({
      price: offer(2999),
      plusPrice: null,
    });
    expect(saleOf(record(price(5999, 4999)), null, now)).toEqual({
      price: null,
      plusPrice: offer(4999),
    });
  });

  it('is null at full price, for a free game, and once the sale has ended', () => {
    expect(saleOf(record(price(5999, null)), null, now)).toBeNull();
    expect(saleOf(record({ ...price(0, null), free: true, price: null }), null, now)).toBeNull();
    const ended = { ...price(2999, null), price: { ...offer(2999), endsAt: now - 1 } };
    expect(saleOf(record(ended), null, now)).toBeNull();
    const running = { ...price(2999, null), price: { ...offer(2999), endsAt: now + DAY } };
    expect(saleOf(record(running), null, now)?.price?.final).toBe(2999);
  });

  it('shows the edition with the biggest sale while yours isn’t on sale', () => {
    const r = record(price(5999, null, 'STD'), price(3999, null, 'DLX'));
    expect(saleOf(r, 'STD', now)?.price?.final).toBe(3999);
    expect(saleOf(r, null, now)?.price?.final).toBe(3999);
  });

  it('keeps your edition when its sale is as big as any', () => {
    const r = record(price(2999, null, 'STD'), price(2999, null, 'DLX'));
    expect(saleOf(r, 'DLX', now)?.price).toEqual(offer(2999));
    const bigger = record(price(2999, null, 'STD'), price(4499, null, 'DLX'));
    expect(saleOf(bigger, 'DLX', now)?.price?.final).toBe(2999);
  });

  it('counts a PS Plus-only sale for members, not for those without PS Plus', () => {
    // STD: -60% with PS Plus only; DLX: -33% for everyone.
    const r = record(price(5999, 2399, 'STD'), price(3999, null, 'DLX'));
    expect(saleOf(r, 'DLX', now)?.plusPrice?.final).toBe(2399);
    expect(saleOf(r, 'DLX', now, true)?.plusPrice?.final).toBe(2399);
    expect(saleOf(r, 'STD', now, false)).toMatchObject({ price: offer(3999), plusPrice: null });
  });

  it('says which edition it is, when there is more than one', () => {
    const deluxe = { ...price(2999, null, 'DLX'), edition: 'ELDEN RING Deluxe Edition' };
    expect(saleOf(record(price(5999, null, 'STD'), deluxe), 'STD', now)?.edition).toEqual({
      edition: 'ELDEN RING Deluxe Edition',
    });
    const named = { ...price(2999, null, 'DLX'), editionName: 'Deluxe Edition' };
    expect(saleOf(record(price(5999, null, 'STD'), named), 'STD', now)?.edition).toEqual({
      edition: 'ELDEN RING PS4 & PS5',
      editionName: 'Deluxe Edition',
    });
  });

  it('names no edition when only one is for sale', () => {
    expect(saleOf(record(price(2999, null)), null, now)).not.toHaveProperty('edition');
    const demo = { ...price(0, null, 'DEMO'), free: true };
    expect(saleOf(record(price(2999, null, 'STD'), demo), null, now)).not.toHaveProperty('edition');
  });
});
