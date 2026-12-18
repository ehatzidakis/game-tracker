import { isPriceRecord, psPriceFor } from '../../../api/_lib/ps-prices.js';
import type { PsPriceRecord } from '../../../api/_lib/models.js';

const HOUR = 3_600_000;
const now = 1_000 * HOUR;

function fakeDb(docs: Record<string, object>) {
  const data = new Map(Object.entries(docs).map(([path, value]) => [path, structuredClone(value)]));
  const db = {
    collection: (name: string) => ({
      doc: (id: string) => ({
        get: async () => {
          const value = data.get(`${name}/${id}`);
          return {
            exists: value !== undefined,
            data: () => (value === undefined ? undefined : structuredClone(value)),
          };
        },
        set: async (value: object) => {
          data.set(`${name}/${id}`, structuredClone(value));
        },
      }),
    }),
  };
  return { db: db as never, data };
}

const stored: PsPriceRecord = {
  igdbId: 119133,
  conceptId: '10000333',
  foundBy: 'igdb',
  lookedUpAt: now - 100 * HOUR,
  defaultProductId: 'P',
  order: ['P'],
  editions: {
    P: {
      productId: 'P',
      current: {
        conceptId: '10000333',
        productId: 'P',
        edition: 'ELDEN RING PS4 & PS5',
        free: false,
        price: { base: 5999, final: 5999, discount: null, endsAt: null },
        plusPrice: null,
        launch: null,
        lowest30: null,
      },
      history: [{ at: now - 100 * HOUR, final: 5999, plusFinal: null }],
      alertFrom: null,
    },
  },
  alertPending: false,
  checkedAt: now - 30 * HOUR,
};
const edition = stored.editions['P'];

const igdbGame = [
  {
    id: 119133,
    name: 'Elden Ring',
    platforms: [167],
    external_games: [{ uid: '10000333', external_game_source: 36 }],
  },
];

describe('psPriceFor when the lookup goes wrong', () => {
  let storeCalls: number;
  let igdbStatus: number;
  let storeFetch: () => Promise<Response>;

  beforeEach(() => {
    storeCalls = 0;
    igdbStatus = 200;
    storeFetch = async () => new Response('<html></html>', { status: 200 });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('id.twitch.tv')) {
        return Response.json({ access_token: 't', expires_in: 100_000 });
      }
      if (url.includes('api.igdb.com')) {
        return igdbStatus === 200
          ? Response.json(igdbGame)
          : new Response('down', { status: igdbStatus });
      }
      storeCalls++;
      return storeFetch();
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects when nothing is stored, so the endpoint can answer 502', async () => {
    igdbStatus = 500;
    const { db } = fakeDb({});
    await expect(psPriceFor(db, 119133, now)).rejects.toThrow(/IGDB/);
  });

  it('serves the stored record when the refresh fails, and retries only after an hour', async () => {
    igdbStatus = 500;
    const { db, data } = fakeDb({ 'psPrices/119133': stored });
    const first = await psPriceFor(db, 119133, now);
    expect(first).toMatchObject({ editions: stored.editions });
    expect(first?.retryAt).toBe(now + HOUR);
    expect((data.get('psPrices/119133') as PsPriceRecord).retryAt).toBe(now + HOUR);

    // A minute later IGDB has recovered, but the record waits for its retry time.
    igdbStatus = 200;
    storeFetch = async () => new Response('<html></html>', { status: 200 });
    await psPriceFor(db, 119133, now + 60_000);
    expect(storeCalls).toBe(0);
    await psPriceFor(db, 119133, now + HOUR);
    expect(storeCalls).toBe(1);
  });

  it('keeps the last price when the store times out, and tries again within the hour', async () => {
    storeFetch = async () => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    };
    const { db } = fakeDb({ 'psPrices/119133': stored });
    const record = await psPriceFor(db, 119133, now);
    expect(storeCalls).toBe(1);
    expect(record?.editions['P'].current).toEqual(edition.current);
    expect(record?.editions['P'].history).toEqual(edition.history);
    expect(record?.retryAt).toBe(now + HOUR);
  });

  it('keeps the last price when the store answers with an error status', async () => {
    storeFetch = async () => new Response('busy', { status: 503 });
    const { db } = fakeDb({ 'psPrices/119133': stored });
    const record = await psPriceFor(db, 119133, now);
    expect(record?.editions['P'].current).toEqual(edition.current);
  });

  it('saves nothing for a first lookup the store does not answer, so the next visit tries again', async () => {
    storeFetch = async () => new Response('busy', { status: 503 });
    const { db, data } = fakeDb({});
    await expect(psPriceFor(db, 119133, now)).rejects.toThrow(/PS Store/);
    expect(data.has('psPrices/119133')).toBe(false);
  });

  it('shows no price when the page loads but carries none', async () => {
    const { db } = fakeDb({ 'psPrices/119133': stored });
    const record = await psPriceFor(db, 119133, now);
    expect(record?.editions['P'].current).toBeNull();
    expect(record?.editions['P'].history).toEqual(edition.history);
    expect(record?.checkedAt).toBe(now);
  });

  it('rebuilds an old-shape stored record in the new shape', async () => {
    const oldShape = {
      igdbId: 119133,
      conceptId: '10000333',
      foundBy: 'igdb',
      lookedUpAt: now - 100 * HOUR,
      current: edition.current,
      history: edition.history,
      checkedAt: now - 30 * HOUR,
      alertFrom: null,
    };
    const { db, data } = fakeDb({ 'psPrices/119133': oldShape });
    const record = await psPriceFor(db, 119133, now);
    expect(isPriceRecord(record)).toBe(true);
    expect(isPriceRecord(data.get('psPrices/119133'))).toBe(true);
  });
});
