import type { PricePoint, PsPriceRecord } from '../../../api/_lib/models.js';
import { isPriceStale, recordPrice } from '../../../api/_lib/ps-price-record.js';
import { payable, priceDropNotice, runPriceAlerts } from '../../../api/_lib/ps-prices.js';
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

  it('shows no current price when the page could not be read, keeping the history', () => {
    const first = recordPrice(null, 1, price(5999, 3899), '10000333', 'igdb', 1000);
    const failed = recordPrice(first, 1, null, '10000333', 'igdb', 2000);
    expect(failed.current).toBeNull();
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
      recordPrice(failed, 1, price(5999, null), '10000333', 'igdb', now).retryAt,
    ).toBeUndefined();
  });

  it('with no concept waits 7 days since the last lookup', () => {
    const none = recordPrice(null, 1, null, null, null, now - 6 * DAY);
    expect(isPriceStale({ ...none, lookedUpAt: now - 6 * DAY }, now)).toBe(false);
    expect(isPriceStale({ ...none, lookedUpAt: now - 7 * DAY }, now)).toBe(true);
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
      where: (field: string) => ({
        get: async () => ({
          docs: [...data.keys()]
            .filter((p) => p.startsWith(`${path}/`))
            .filter((p) => (data.get(p) as Record<string, unknown>)[field] != null)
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
    ...recordPrice(null, 7, price(5999, null), '10000333', 'igdb', 1),
    igdbId: 7,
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
  });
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
    expect((first.data.get('psPrices/7') as PsPriceRecord).alertFrom).toBeNull();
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
    expect((data.get('psPrices/7') as PsPriceRecord).alertFrom).toBeNull();
  });

  it('does not alert a price rise', async () => {
    const { sent } = await run({
      'psPrices/7': record({ at: 2, final: 5999, plusFinal: 5999 }),
      'users/ann': { psn: { plus: true } },
      'users/ann/games/7': wishlist,
    });
    expect(sent).toEqual([]);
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
      expect((data.get('psPrices/7') as PsPriceRecord).alertFrom).toBeNull();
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
      expect((data.get('psPrices/7') as PsPriceRecord).alertFrom).not.toBeNull();
    });
  });
});
