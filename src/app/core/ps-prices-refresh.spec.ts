import { isPriceRecord, lookUpPrice, psPriceFor } from '../../../api/_lib/ps-prices.js';
import { priceViewOf } from '../../../api/_lib/ps-price-record.js';
import type { PsPriceRecord } from '../../../api/_lib/models.js';
import lazarusPage from './fixtures/ps-store-product-lazarus.json';
import lazarusSearch from './fixtures/psn-addon-search-lazarus.json';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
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
  addOnId: null,
  addOnOf: null,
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

describe('a DLC', () => {
  const LAZARUS_ID = 'EP4176-PPSA24096_00-TITAN0LAZARUSDLC';
  const MAIN = 'https://store.playstation.com/en-gr/concept/10011556';
  const noToken = async () => ({ accessToken: 'token' });
  const page = (fixture: unknown) =>
    `<html><script type="application/json">${JSON.stringify(fixture)}</script></html>`;
  const nothing = { domainResponses: [{ domain: 'MobileAddOns', results: [] }] };
  const hit = (productId: string, conceptId: number, name: string) => ({
    domainResponses: [
      {
        results: [{ conceptProductMetadata: { id: productId, conceptId, name, nameEn: name } }],
      },
    ],
  });

  const cronos = {
    id: 320137,
    name: 'Cronos: The New Dawn',
    platforms: [167],
    external_games: [{ uid: '10011556', external_game_source: 36 }],
  };
  const dlc = (over: object = {}, parent: object = cronos) => [
    {
      id: 404917,
      name: 'Cronos: Lazarus',
      game_type: 1,
      platforms: [167],
      parent_game: parent,
      ...over,
    },
  ];

  let igdb: object[];
  let igdbQueries: string[];
  /** The search terms asked of PlayStation, by domain. */
  let searches: { domain: string; term: string }[];
  let addOnSearch: (term: string) => Response;
  let gameSearch: () => object;
  let productPage: (id: string) => Response;
  let requested: string[];
  const addOnTerms = () => searches.filter((s) => s.domain === 'MobileAddOns').map((s) => s.term);

  /** The shared PlayStation account's stored sign-in, good for good: no network to renew it. */
  let signedIn: object;
  /** A fake database that already holds the PlayStation sign-in. */
  const dlcDb = (docs: Record<string, object>) => fakeDb({ 'meta/psnAuth': signedIn, ...docs });

  beforeEach(async () => {
    vi.stubEnv('PSN_NPSSO', 'test-npsso');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('test-npsso'));
    signedIn = {
      accessToken: 'token',
      accessExpiresAt: Number.MAX_SAFE_INTEGER,
      refreshToken: 'refresh',
      refreshExpiresAt: Number.MAX_SAFE_INTEGER,
      npssoFingerprint: [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join(''),
      updatedAt: 0,
    };
    igdb = dlc();
    igdbQueries = [];
    searches = [];
    requested = [];
    addOnSearch = () => Response.json(lazarusSearch);
    gameSearch = () => ({ domainResponses: [] });
    productPage = () => new Response(page(lazarusPage), { status: 200 });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('id.twitch.tv')) {
        return Response.json({ access_token: 't', expires_in: 100_000 });
      }
      if (url.includes('api.igdb.com')) {
        igdbQueries.push(String(init?.body));
        return Response.json(igdb);
      }
      if (url.includes('/universalSearch')) {
        const body = JSON.parse(String(init?.body)) as {
          searchTerm: string;
          domainRequests: { domain: string }[];
        };
        const domain = body.domainRequests[0].domain;
        searches.push({ domain, term: body.searchTerm });
        return domain === 'MobileAddOns'
          ? addOnSearch(body.searchTerm)
          : Response.json(gameSearch());
      }
      requested.push(url);
      if (url.includes('/en-gr/product/')) return productPage(url.split('/product/')[1]);
      return new Response('<html></html>', { status: 200 });
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("finds a DLC's add-on by search and prices it from its product page", async () => {
    const { db, data } = dlcDb({});
    const record = (await psPriceFor(db, 404917, now))!;
    expect(record).toMatchObject({
      addOnId: LAZARUS_ID,
      addOnOf: 320137,
      conceptId: '10011556',
      defaultProductId: LAZARUS_ID,
      order: [LAZARUS_ID],
    });
    expect(record.editions[LAZARUS_ID].current?.price?.final).toBe(999);
    expect(data.get('psPrices/404917')).toMatchObject({ addOnId: LAZARUS_ID });
    expect(priceViewOf(record).storeUrl).toBe(
      `https://store.playstation.com/en-gr/product/${LAZARUS_ID}`,
    );
    expect(addOnTerms()).toEqual(['Cronos: Lazarus']);
    expect(igdbQueries[0]).toContain('parent_game.external_games.uid');
    expect(igdbQueries[0]).toContain('game_type');
  });

  it("rejects a hit from another game's concept, and links the main game", async () => {
    addOnSearch = () =>
      Response.json(hit('EP4062-CUSA03067_00-AOMAGENTLAZARUS2', 211321, 'Cronos: Lazarus'));
    const { db } = dlcDb({});
    const record = (await psPriceFor(db, 404917, now))!;
    expect(record).toMatchObject({
      addOnId: null,
      addOnOf: 320137,
      conceptId: '10011556',
      editions: {},
    });
    expect(priceViewOf(record).storeUrl).toBe(MAIN);
    expect(requested.filter((u) => u.includes('/product/'))).toEqual([]);
  });

  it("rejects Agents of Mayhem's pack even when it is named exactly like the DLC", async () => {
    igdb = dlc({ name: 'Agents of Mayhem - Lazarus Agent Pack' });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({
      conceptId: '10011556',
      addOnId: null,
      addOnOf: 320137,
      editions: null,
    });
    expect(requested.filter((u) => u.includes('/product/'))).toEqual([]);
  });

  it("rejects a product page whose concept isn't the main game's", async () => {
    productPage = () =>
      new Response(page(lazarusPage).replaceAll('10011556', '99999'), { status: 200 });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({ addOnId: null, addOnOf: 320137, editions: null });
  });

  it("uses IGDB's EP link without searching", async () => {
    igdb = dlc({
      websites: [{ url: `https://store.playstation.com/en-gr/product/${LAZARUS_ID}` }],
    });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({ addOnId: LAZARUS_ID, addOnOf: 320137 });
    expect(found.editions?.editions[0].price?.final).toBe(999);
    expect(searches).toEqual([]);
  });

  it('ignores a UP link and searches instead', async () => {
    igdb = dlc({
      websites: [
        { url: 'https://store.playstation.com/en-us/product/UP4176-PPSA24096_00-TITAN0LAZARUSDLC' },
      ],
    });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found.addOnId).toBe(LAZARUS_ID);
    expect(addOnTerms()).toEqual(['Cronos: Lazarus']);
    expect(requested.some((u) => u.includes('UP4176'))).toBe(false);
  });

  it("searches '<main> <DLC>' only when the first search finds nothing and the name lacks the main game's", async () => {
    igdb = dlc({ name: 'Lazarus' });
    addOnSearch = (term) =>
      term === 'Lazarus'
        ? Response.json(nothing)
        : Response.json(hit(LAZARUS_ID, 10011556, 'Cronos: The New Dawn - Lazarus'));
    const found = await lookUpPrice(404917, null, noToken);
    expect(found.addOnId).toBe(LAZARUS_ID);
    expect(addOnTerms()).toEqual(['Lazarus', 'Cronos: The New Dawn Lazarus']);
  });

  it('does not search a second time when the name already starts with the main game', async () => {
    igdb = dlc({ name: 'Cronos: The New Dawn - Lazarus' });
    addOnSearch = () => Response.json(nothing);
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({ addOnId: null, addOnOf: 320137 });
    expect(addOnTerms()).toEqual(['Cronos: The New Dawn - Lazarus']);
  });

  it('does not search a second time once the first found it', async () => {
    igdb = dlc({ name: 'Lazarus' });
    addOnSearch = () => Response.json(hit(LAZARUS_ID, 10011556, 'Cronos: The New Dawn - Lazarus'));
    await lookUpPrice(404917, null, noToken);
    expect(addOnTerms()).toEqual(['Lazarus']);
  });

  it('finds the main game by search like a game when IGDB has no link for it', async () => {
    igdb = dlc({}, { id: 320137, name: 'Cronos: The New Dawn' });
    gameSearch = () => ({
      domainResponses: [{ results: [{ name: 'Cronos: The New Dawn', conceptId: 10011556 }] }],
    });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({ conceptId: '10011556', foundBy: 'search', addOnId: LAZARUS_ID });
  });

  it('has no price and no concept when the main game is not on the store', async () => {
    igdb = dlc({}, { id: 320137, name: 'Cronos: The New Dawn' });
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({
      conceptId: null,
      addOnId: null,
      addOnOf: 320137,
      editions: null,
    });
    expect(addOnTerms()).toEqual([]);
  });

  it('refreshes a found add-on from its product page with no search', async () => {
    const { db } = dlcDb({});
    await psPriceFor(db, 404917, now);
    expect(searches).toHaveLength(1);
    productPage = () =>
      new Response(page(lazarusPage).replaceAll('"discountedValue":999', '"discountedValue":799'), {
        status: 200,
      });
    const later = (await psPriceFor(db, 404917, now + 21 * HOUR))!;
    expect(searches).toHaveLength(1);
    expect(requested.filter((u) => u.includes(`/product/${LAZARUS_ID}`))).toHaveLength(2);
    expect(later.addOnId).toBe(LAZARUS_ID);
    expect(later.editions[LAZARUS_ID].current?.price?.final).toBe(799);
    expect(later.editions[LAZARUS_ID].history).toHaveLength(2);
  });

  it('searches again for a missing add-on only after 7 days', async () => {
    addOnSearch = () => Response.json(nothing);
    const { db, data } = dlcDb({});
    await psPriceFor(db, 404917, now);
    const first = addOnTerms().length;
    expect(first).toBeGreaterThan(0);
    await psPriceFor(db, 404917, now + 6 * DAY);
    expect(addOnTerms()).toHaveLength(first);
    addOnSearch = () => Response.json(lazarusSearch);
    const record = (await psPriceFor(db, 404917, now + 7 * DAY))!;
    expect(record.addOnId).toBe(LAZARUS_ID);
    expect(addOnTerms()).toHaveLength(first + 1);
    expect((data.get('psPrices/404917') as PsPriceRecord).addOnId).toBe(LAZARUS_ID);
  });

  it('moves the 7-day wait forward when the new search finds nothing again', async () => {
    addOnSearch = () => Response.json(nothing);
    const { db } = dlcDb({});
    await psPriceFor(db, 404917, now);
    const first = addOnTerms().length;
    const again = (await psPriceFor(db, 404917, now + 7 * DAY))!;
    expect(again.lookedUpAt).toBe(now + 7 * DAY);
    await psPriceFor(db, 404917, now + 8 * DAY);
    // Searched at 7 days (the same searches again), not again at 8.
    expect(addOnTerms()).toHaveLength(first * 2);
  });

  describe('when the PSN search does not answer', () => {
    it('keeps the last record and retries in an hour', async () => {
      addOnSearch = () => Response.json(nothing);
      const { db, data } = dlcDb({});
      const first = (await psPriceFor(db, 404917, now))!;
      addOnSearch = () => new Response('down', { status: 500 });
      const later = (await psPriceFor(db, 404917, now + 7 * DAY))!;
      expect(later).toEqual({ ...first, retryAt: now + 7 * DAY + HOUR });
      expect((data.get('psPrices/404917') as PsPriceRecord).retryAt).toBe(now + 7 * DAY + HOUR);
    });

    it('treats an error reply without results as a failure too', async () => {
      addOnSearch = () => Response.json({ error: { message: 'Unauthorized' } }, { status: 401 });
      await expect(lookUpPrice(404917, null, noToken)).rejects.toThrow(/search/i);
    });

    it('saves nothing on a first lookup, so the next visit tries again', async () => {
      addOnSearch = () => new Response('down', { status: 500 });
      const { db, data } = dlcDb({});
      await expect(psPriceFor(db, 404917, now)).rejects.toThrow();
      expect(data.has('psPrices/404917')).toBe(false);
    });

    it('is a failed check when the sign-in itself fails', async () => {
      const failing = async (): Promise<{ accessToken: string }> => {
        throw new Error('NPSSO expired');
      };
      await expect(lookUpPrice(404917, null, failing)).rejects.toThrow(/NPSSO/);
    });
  });

  it('keeps a standalone expansion (game_type 4) on the game path', async () => {
    igdb = dlc(
      { game_type: 4, external_games: [{ uid: '555', external_game_source: 36 }] },
      cronos,
    );
    const found = await lookUpPrice(404917, null, noToken);
    expect(found).toMatchObject({
      conceptId: '555',
      foundBy: 'igdb',
      addOnId: null,
      addOnOf: null,
    });
    expect(searches).toEqual([]);
    expect(requested).toEqual(['https://store.playstation.com/en-gr/concept/555']);
  });

  describe("when IGDB's view of the game has changed since the record was saved", () => {
    it('looks a former DLC up afresh on the game path, never pricing the main game', async () => {
      igdb = dlc({ game_type: 4, external_games: [{ uid: '555', external_game_source: 36 }] });
      const found = await lookUpPrice(
        404917,
        { conceptId: '10011556', foundBy: 'igdb', addOnId: LAZARUS_ID, addOnOf: 320137 },
        noToken,
      );
      expect(found).toMatchObject({
        conceptId: '555',
        foundBy: 'igdb',
        addOnId: null,
        addOnOf: null,
      });
      expect(requested).toEqual(['https://store.playstation.com/en-gr/concept/555']);
    });

    it("looks a game that became a DLC up under its main game's concept", async () => {
      const found = await lookUpPrice(
        404917,
        { conceptId: '555', foundBy: 'igdb', addOnId: null, addOnOf: null },
        noToken,
      );
      expect(found).toMatchObject({
        conceptId: '10011556',
        addOnId: LAZARUS_ID,
        addOnOf: 320137,
      });
      expect(found.editions?.editions[0].price?.final).toBe(999);
    });

    it('looks a DLC up afresh when its main game changed, and rests the 7 days from now', async () => {
      const old: PsPriceRecord = {
        ...stored,
        igdbId: 404917,
        conceptId: '777',
        addOnId: null,
        addOnOf: 111,
        lookedUpAt: now - 8 * DAY,
      };
      const { db } = dlcDb({ 'psPrices/404917': old });
      const record = (await psPriceFor(db, 404917, now))!;
      expect(record).toMatchObject({ conceptId: '10011556', addOnId: LAZARUS_ID, addOnOf: 320137 });
      expect(record.lookedUpAt).toBe(now);
    });
  });

  describe("IGDB's EP link", () => {
    const OTHER = 'EP9999-PPSA00000_00-FULLEDITION00000';
    const withLink = () =>
      dlc({ websites: [{ url: `https://store.playstation.com/en-gr/product/${OTHER}` }] });
    /** The linked product's page: the fixture renamed to OTHER, changed by `change`. */
    const linkedPage = (change: (json: string) => string) =>
      page(JSON.parse(change(JSON.stringify(lazarusPage).replaceAll(LAZARUS_ID, OTHER))));

    it('is not used when its page is not an add-on, and the search is priced instead', async () => {
      igdb = withLink();
      productPage = (id) =>
        id === OTHER
          ? new Response(
              linkedPage((json) => json.replace('"topCategory":"ADD_ON"', '"topCategory":"GAME"')),
            )
          : new Response(page(lazarusPage));
      const found = await lookUpPrice(404917, null, noToken);
      expect(found.addOnId).toBe(LAZARUS_ID);
      expect(addOnTerms()).toEqual(['Cronos: Lazarus']);
    });

    it("falls through to one search when its page isn't under the main game's concept", async () => {
      igdb = withLink();
      productPage = (id) =>
        id === OTHER
          ? new Response(linkedPage((json) => json.replaceAll('10011556', '99999')))
          : new Response(page(lazarusPage));
      const found = await lookUpPrice(404917, null, noToken);
      expect(found.addOnId).toBe(LAZARUS_ID);
      expect(addOnTerms()).toEqual(['Cronos: Lazarus']);
    });
  });

  describe('a stored add-on that has left the store', () => {
    const GONE = 'EP0000-PPSA00000_00-DELISTEDADDON000';
    const known = {
      conceptId: '10011556',
      foundBy: 'igdb' as const,
      addOnId: GONE,
      addOnOf: 320137,
    };
    const delisted = () => {
      productPage = (id) =>
        id === GONE ? new Response('gone', { status: 404 }) : new Response(page(lazarusPage));
    };
    const storedAddOn: PsPriceRecord = {
      ...stored,
      igdbId: 404917,
      conceptId: '10011556',
      addOnId: GONE,
      addOnOf: 320137,
    };

    it('searches again and prices the add-on it finds under a new product id', async () => {
      delisted();
      const found = await lookUpPrice(404917, known, noToken);
      expect(found.addOnId).toBe(LAZARUS_ID);
      expect(found.editions?.editions[0].price?.final).toBe(999);
      expect(addOnTerms()).toEqual(['Cronos: Lazarus']);
    });

    it('becomes not found when the search finds nothing, waiting 7 days from now', async () => {
      delisted();
      addOnSearch = () => Response.json(nothing);
      const { db } = dlcDb({ 'psPrices/404917': storedAddOn });
      const record = (await psPriceFor(db, 404917, now))!;
      expect(record).toMatchObject({ addOnId: null, addOnOf: 320137, lookedUpAt: now });
      expect(record.editions['P'].current).toBeNull();
      expect(priceViewOf(record)).toMatchObject({ storeUrl: MAIN });
      const searched = addOnTerms().length;
      await psPriceFor(db, 404917, now + 6 * DAY);
      expect(addOnTerms()).toHaveLength(searched);
    });

    it('is still a failed check when the page errors', async () => {
      productPage = () => new Response('busy', { status: 503 });
      const { db } = dlcDb({ 'psPrices/404917': storedAddOn });
      const record = (await psPriceFor(db, 404917, now))!;
      expect(record).toMatchObject({ addOnId: GONE, retryAt: now + HOUR });
      expect(addOnTerms()).toEqual([]);
    });
  });

  it('reads a record saved before add-ons existed as missing, and rebuilds it', async () => {
    const { addOnId: _id, addOnOf: _of, ...oldRecord } = stored;
    const { db } = dlcDb({
      'psPrices/404917': { ...oldRecord, igdbId: 404917, conceptId: '10011556' },
    });
    const record = (await psPriceFor(db, 404917, now))!;
    expect(record.addOnId).toBe(LAZARUS_ID);
    expect(record.editions['P']).toBeUndefined();
    expect(record.editions[LAZARUS_ID].current?.price?.final).toBe(999);
  });
});
