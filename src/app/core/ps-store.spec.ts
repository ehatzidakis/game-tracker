import {
  addOnNameMatches,
  addOnsFromSearch,
  editionLabel,
  moneyToCents,
  normaliseStoreName,
  parseConceptEditions,
  parseProductPage,
  shortEditionName,
  storeIdsOf,
} from '../../../api/_lib/ps-store.js';
import er from './fixtures/ps-store-10000333.json';
import gta from './fixtures/ps-store-201930.json';
import lazarus from './fixtures/ps-store-product-lazarus.json';
import lazarusSearch from './fixtures/psn-addon-search-lazarus.json';

const page = (fixture: unknown): string =>
  `<html><script id="env:a" type="application/json">${JSON.stringify(fixture)}</script></html>`;

/** The default edition of a parse (null when nothing was found). */
const defaultOf = (result: ReturnType<typeof parseConceptEditions>) =>
  result?.editions.find((e) => e.productId === result.defaultProductId) ?? null;

describe('parseConceptEditions', () => {
  it('reads Elden Ring: the base price, the PS Plus sale and the history', () => {
    const found = defaultOf(parseConceptEditions(page(er), 'Elden Ring', '10000333'));
    expect(found).toMatchObject({
      conceptId: '10000333',
      productId: 'EP0700-PPSA04609_00-ELDENRING0000000',
      edition: 'ELDEN RING PS4 & PS5',
      free: false,
      price: { base: 5999, final: 5999, discount: null, endsAt: null },
      plusPrice: { base: 5999, final: 3899, discount: '-35%' },
      launch: { price: 6999, at: Date.parse('2022-02-24T22:00:00.000Z') },
      lowest30: 5999,
    });
    expect(typeof found?.plusPrice?.endsAt).toBe('number');
  });

  it('picks the edition named like the game and ignores GTA+ "Included"', () => {
    const found = defaultOf(parseConceptEditions(page(gta), 'Grand Theft Auto V', '201930'));
    expect(found?.productId.endsWith('GTAVCROSSGENBUND')).toBe(true);
    expect(found?.edition).toBe('Grand Theft Auto V (PS4™ & PS5™)');
    expect(found?.price?.final).toBe(3999);
    expect(found?.plusPrice).toBeNull();
  });

  it("falls back to the store's default product when no name matches", () => {
    const found = defaultOf(parseConceptEditions(page(gta), 'Something Else', '201930'));
    expect(found?.productId.endsWith('GTAOSTANDALONE01')).toBe(true);
    expect(found?.price?.final).toBe(1999);
  });

  it('finds nothing in a page with no store data', () => {
    expect(parseConceptEditions('<html></html>', 'x', '1')).toBeNull();
  });

  it('finds nothing when the page is for another concept than the one asked for', () => {
    expect(parseConceptEditions(page(er), 'Elden Ring', '201930')).toBeNull();
  });

  it('reads the asked-for concept even when another one comes first', () => {
    const merged = {
      cache: { ...(gta.cache as object), ...(er.cache as object) },
    };
    const first = defaultOf(parseConceptEditions(page(merged), 'Elden Ring', '10000333'));
    expect(first?.conceptId).toBe('10000333');
    expect(first?.price?.final).toBe(5999);
    expect(
      defaultOf(parseConceptEditions(page(merged), 'Grand Theft Auto V', '201930'))?.price?.final,
    ).toBe(3999);
  });

  it('finds nothing unless the prices are in euros', () => {
    const usd = JSON.parse(JSON.stringify(er)) as typeof er;
    for (const entry of Object.values(usd.cache)) {
      const block = (entry as { price?: { currencyCode?: string } }).price;
      if (block?.currencyCode) block.currencyCode = 'USD';
    }
    expect(parseConceptEditions(page(usd), 'Elden Ring', '10000333')).toBeNull();
  });

  it('finds nothing when no CTA carries a price', () => {
    const bare = JSON.parse(JSON.stringify(er)) as typeof er;
    for (const [key, entry] of Object.entries(bare.cache)) {
      if (key.startsWith('GameCTA:')) delete (entry as { price?: unknown }).price;
    }
    expect(parseConceptEditions(page(bare), 'Elden Ring', '10000333')).toBeNull();
  });

  it('survives a page whose script blobs are not all JSON', () => {
    const html = `<script type="application/json">{oops</script>${page(er)}`;
    expect(parseConceptEditions(html, 'Elden Ring', '10000333')?.conceptId).toBe('10000333');
  });
});

describe('parseConceptEditions editions', () => {
  /** The GTA fixture with the CTAs of the store's default product (GTAOSTANDALONE01) removed. */
  const withoutDefaultCtas = (): string => {
    const copy = JSON.parse(JSON.stringify(gta)) as typeof gta;
    const cache = copy.cache as Record<string, unknown>;
    for (const key of Object.keys(cache)) {
      if (key.startsWith('GameCTA:') && key.includes('GTAOSTANDALONE01')) delete cache[key];
    }
    const product = cache['Product:EP1004-PPSA01721_00-GTAOSTANDALONE01'] as { webctas?: unknown };
    delete product.webctas;
    return page(copy);
  };

  it('reads every Elden Ring edition in the store order, the base game as default', () => {
    const result = parseConceptEditions(page(er), 'Elden Ring', '10000333')!;
    expect(result.defaultProductId).toBe('EP0700-PPSA04609_00-ELDENRING0000000');
    expect(
      result.editions.map((e) => [e.productId, e.price?.final, e.plusPrice?.final ?? null]),
    ).toEqual([
      ['EP0700-PPSA04609_00-ELDENRING0000000', 5999, 3899],
      ['EP0700-PPSA04609_00-ELDENRINGSOTEE00', 7999, null],
      ['EP0700-PPSA04609_00-ELDENRINGSOTEPB0', 4999, null],
      ['EP0700-PPSA04609_00-ELDENRINGDX00001', 9999, null],
    ]);
    expect(result.editions[1].edition).toBe('ELDEN RING Shadow of the Erdtree Edition PS4 & PS5');
  });

  it('defaults to the edition named like the game, not the store default (GTA V)', () => {
    const result = parseConceptEditions(page(gta), 'Grand Theft Auto V', '201930')!;
    expect(result.defaultProductId).toBe('EP1004-PPSA01721_00-GTAVCROSSGENBUND');
    expect(result.editions.map((e) => e.price?.final)).toEqual([3999, 1999, 4999]);
    expect(result.editions[2].plusPrice?.final).toBe(2499);
  });

  it("defaults to the store's default product when no name matches", () => {
    expect(parseConceptEditions(page(gta), 'Something Else', '201930')!.defaultProductId).toBe(
      'EP1004-PPSA01721_00-GTAOSTANDALONE01',
    );
  });

  it('defaults to the first priced edition when the default product has no price', () => {
    expect(
      parseConceptEditions(withoutDefaultCtas(), 'Something Else', '201930')!.defaultProductId,
    ).toBe('EP1004-PPSA01721_00-GTAVCROSSGENBUND');
  });

  it('leaves out an edition with no price', () => {
    expect(
      parseConceptEditions(withoutDefaultCtas(), 'Something Else', '201930')!.editions,
    ).toHaveLength(2);
  });
});

describe('shortEditionName', () => {
  it.each([
    [
      'ELDEN RING Shadow of the Erdtree Edition PS4 & PS5',
      'Elden Ring',
      'Shadow of the Erdtree Edition',
    ],
    ['ELDEN RING PS4 & PS5', 'Elden Ring', 'ELDEN RING'],
    ['Grand Theft Auto V (PS4™ & PS5™)', 'Grand Theft Auto V', 'Grand Theft Auto V'],
    ['Grand Theft Auto Online (PlayStation®5)', 'Grand Theft Auto V', 'Grand Theft Auto Online'],
    ['Grand Theft Auto VI: Ultimate Edition', 'Grand Theft Auto VI', 'Ultimate Edition'],
    [
      'Grand Theft Auto V and Great White Shark Card Bundle',
      'Grand Theft Auto V',
      'Grand Theft Auto V and Great White Shark Card Bundle',
    ],
    [
      'Grand Theft Auto VI: Ultimate Edition',
      'Grand Theft Auto V',
      'Grand Theft Auto VI: Ultimate Edition',
    ],
    [
      'S.T.A.L.K.E.R. 2: Heart of Chornobyl — Ultimate Edition',
      'S.T.A.L.K.E.R. 2: Heart of Chornobyl',
      'Ultimate Edition',
    ],
  ])('%s -> %s', (edition, game, short) => expect(shortEditionName(edition, game)).toBe(short));
});

describe('editionLabel', () => {
  it.each([
    ['Lords of the Fallen II', 'Ultimate Edition', 'Lords of the Fallen II', 'Ultimate Edition'],
    ['Lords of the Fallen II', undefined, 'Lords of the Fallen II', 'Lords of the Fallen II'],
    [
      'Tomb Raider: Legacy of Atlantis',
      'Standard Edition',
      'Tomb Raider: Legacy of Atlantis',
      'Standard Edition',
    ],
    ['ELDEN RING PS4 & PS5', 'Standard Edition', 'Elden Ring', 'Standard Edition'],
    [
      'ELDEN RING Shadow of the Erdtree Edition PS4 & PS5',
      'SOTE Edition',
      'Elden Ring',
      'Shadow of the Erdtree Edition',
    ],
    [
      'S.T.A.L.K.E.R. 2: Heart of Chornobyl — Deluxe Edition',
      'Deluxe Edition',
      'S.T.A.L.K.E.R. 2: Heart of Chornobyl',
      'Deluxe Edition',
    ],
  ])('%s (%s) in %s -> %s', (edition, editionName, game, label) =>
    expect(editionLabel({ edition, editionName }, game)).toBe(label),
  );
});

describe('edition names on the store page', () => {
  const BASE = 'EP0700-PPSA04609_00-ELDENRING0000000';
  const SOTE = 'EP0700-PPSA04609_00-ELDENRINGSOTEE00';
  /** The Elden Ring fixture with products renamed (title, store edition name), the default last. */
  const renamed = (names: Record<string, [string, string]>): string => {
    const copy = JSON.parse(JSON.stringify(er)) as typeof er;
    const cache = copy.cache as Record<string, Record<string, unknown>>;
    for (const [id, [name, edition]] of Object.entries(names)) {
      cache[`Product:${id}`] = {
        ...cache[`Product:${id}`],
        name,
        edition: { __typename: 'ProductEdition', name: edition },
      };
    }
    const concept = cache['Concept:10000333'] as { products: { __ref: string }[] };
    concept.products = [
      ...concept.products.filter((r) => r.__ref !== `Product:${BASE}`),
      { __ref: `Product:${BASE}` },
    ];
    return page(copy);
  };

  it("reads the store's edition name, and none when it's blank", () => {
    const found = parseConceptEditions(
      renamed({ [BASE]: ['ELDEN RING', ''], [SOTE]: ['ELDEN RING', 'SOTE Edition'] }),
      'Elden Ring',
      '10000333',
    )!;
    const by = (id: string) => found.editions.find((e) => e.productId === id)!;
    expect(by(SOTE).editionName).toBe('SOTE Edition');
    expect(by(BASE).editionName).toBeUndefined();
  });

  it("prefers the store's main edition when several are named like the game", () => {
    const found = parseConceptEditions(
      renamed({
        [BASE]: ['ELDEN RING', 'Standard Edition'],
        [SOTE]: ['ELDEN RING', 'SOTE Edition'],
      }),
      'Elden Ring',
      '10000333',
    );
    expect(found?.defaultProductId).toBe(BASE);
  });
});

describe('normaliseStoreName', () => {
  it('drops platform tags, trademark signs and case', () => {
    expect(normaliseStoreName('Grand Theft Auto V (PS4® & PS5®)')).toBe('grand theft auto v');
    expect(normaliseStoreName('ELDEN RING PS4 & PS5')).toBe('elden ring');
    expect(normaliseStoreName('Grand Theft Auto V™')).toBe('grand theft auto v');
  });
});

describe('moneyToCents', () => {
  it('reads euro amounts, also inside a sentence', () => {
    expect(moneyToCents('€69.99')).toBe(6999);
    expect(moneyToCents('€1,234.56')).toBe(123456);
    expect(moneyToCents('Lowest price in last 30 days: €59.99')).toBe(5999);
  });
  it('gives null for text without an amount', () => {
    expect(moneyToCents('Included')).toBeNull();
  });
});

describe('storeIdsOf', () => {
  it('reads a concept id', () => {
    expect(storeIdsOf('https://store.playstation.com/en-us/concept/201930')).toEqual({
      conceptId: '201930',
    });
  });
  it('reads a product id', () => {
    expect(
      storeIdsOf(
        'https://store.playstation.com/en-us/product/UP4133-PPSA07248_00-W40KBOLTGUNBNDL0',
      ),
    ).toEqual({ productId: 'UP4133-PPSA07248_00-W40KBOLTGUNBNDL0' });
  });
  it('gives null for anything else', () => {
    expect(storeIdsOf('https://example.com/concept/1')).toBeNull();
  });
});

describe('parseConceptEditions CTA rules', () => {
  const ID = 'EP0700-PPSA04609_00-ELDENRING0000000';
  const cta = (applicability: string, over: Record<string, unknown>) => ({
    id: 'x',
    type: 'X',
    price: {
      basePriceValue: 5999,
      discountedValue: 5999,
      currencyCode: 'EUR',
      displayDiscountText: null,
      serviceBranding: ['NONE'],
      endTime: null,
      applicability,
      isFree: false,
      isTiedToSubscription: false,
      ...over,
    },
  });
  /** The Elden Ring fixture with its CTAs replaced, in the given order. */
  const withCtas = (ctas: { key: string; value: unknown }[]): string => {
    const copy = JSON.parse(JSON.stringify(er)) as typeof er;
    const cache = copy.cache as Record<string, unknown>;
    for (const key of Object.keys(cache)) if (key.startsWith('GameCTA:')) delete cache[key];
    for (const { key, value } of ctas) cache[key] = value;
    return page(copy);
  };
  const key = (type: string, sku: string, n = 0) => `GameCTA:${type}:ADD_TO_CART:${sku}:R${n}`;

  it('ignores a membership-included PS_PLUS CTA as a Plus price', () => {
    const html = withCtas([
      { key: key('ADD_TO_CART', `${ID}-E005`), value: cta('APPLICABLE', {}) },
      {
        key: key('UPSELL_PS_PLUS_FREE', `${ID}-E005`),
        value: cta('UPSELL', {
          serviceBranding: ['PS_PLUS'],
          discountedValue: 0,
          isFree: true,
          isTiedToSubscription: true,
          displayDiscountText: 'Included',
        }),
      },
    ]);
    expect(defaultOf(parseConceptEditions(html, 'Elden Ring', '10000333'))?.plusPrice).toBeNull();
  });

  it('works out the sale percentage when the store leaves its label empty', () => {
    for (const text of ['', null]) {
      const html = withCtas([
        {
          key: key('ADD_TO_CART', `${ID}-E005`),
          value: cta('APPLICABLE', { discountedValue: 3599, displayDiscountText: text }),
        },
      ]);
      expect(defaultOf(parseConceptEditions(html, 'Elden Ring', '10000333'))?.price?.discount).toBe(
        '-40%',
      );
    }
  });

  it("keeps the store's own sale label when it gives one", () => {
    const html = withCtas([
      {
        key: key('ADD_TO_CART', `${ID}-E005`),
        value: cta('APPLICABLE', { discountedValue: 3599, displayDiscountText: '-41%' }),
      },
    ]);
    expect(defaultOf(parseConceptEditions(html, 'Elden Ring', '10000333'))?.price?.discount).toBe(
      '-41%',
    );
  });

  it('does not take a non-APPLICABLE, non-UPSELL CTA as the everyone price', () => {
    const html = withCtas([
      { key: key('PREORDER', `${ID}-E005`), value: cta('NOT_APPLICABLE', {}) },
    ]);
    expect(parseConceptEditions(html, 'Elden Ring', '10000333')).toBeNull();
  });

  it('does not mix in a product whose id extends this one', () => {
    const html = withCtas([
      {
        key: key('ADD_TO_CART', `${ID}-X-E002`),
        value: cta('APPLICABLE', { basePriceValue: 100, discountedValue: 100 }),
      },
      { key: key('ADD_TO_CART', `${ID}-E005`), value: cta('APPLICABLE', {}) },
    ]);
    expect(defaultOf(parseConceptEditions(html, 'Elden Ring', '10000333'))?.price?.final).toBe(
      5999,
    );
  });

  it('takes the lowest valid offers whatever the order', () => {
    const plus = (n: number, final: number) => ({
      key: key('UPSELL_PS_PLUS_DISCOUNT', `${ID}-E00${n}`, n),
      value: cta('UPSELL', { serviceBranding: ['PS_PLUS'], discountedValue: final }),
    });
    const all = (n: number, final: number) => ({
      key: key('ADD_TO_CART', `${ID}-E00${n}`, n),
      value: cta('APPLICABLE', { discountedValue: final }),
    });
    const ctas = [all(1, 5999), all(5, 4999), plus(1, 3999), plus(5, 2999)];
    for (const order of [ctas, [...ctas].reverse()]) {
      const found = defaultOf(parseConceptEditions(withCtas(order), 'Elden Ring', '10000333'));
      expect(found?.price?.final).toBe(4999);
      expect(found?.plusPrice?.final).toBe(2999);
    }
  });
});

describe('parseProductPage', () => {
  const lazarusId = 'EP4176-PPSA24096_00-TITAN0LAZARUSDLC';

  it('reads Lazarus: €9.99, its own product as the only edition, under Cronos', () => {
    const r = parseProductPage(page(lazarus), lazarusId)!;
    expect(r.conceptId).toBe('10011556');
    expect(r.defaultProductId).toBe(lazarusId);
    expect(r.editions.map((e) => [e.edition, e.price?.final, e.plusPrice])).toEqual([
      ['Cronos: Lazarus', 999, null],
    ]);
  });

  it("reports the product's top category", () => {
    expect(parseProductPage(page(lazarus), lazarusId)?.topCategory).toBe('ADD_ON');
    const other = JSON.parse(JSON.stringify(lazarus).replace('"ADD_ON"', '"GAME"')) as unknown;
    expect(parseProductPage(page(other), lazarusId)?.topCategory).toBe('GAME');
  });

  it('finds nothing for a product the page does not hold', () =>
    expect(parseProductPage(page(lazarus), 'EP0000-XXXX00000_00-NOTHERE000000000')).toBeNull());

  it('finds nothing unless the price is in euros', () => {
    const usd = JSON.parse(JSON.stringify(lazarus).replaceAll('"EUR"', '"USD"')) as unknown;
    expect(parseProductPage(page(usd), lazarusId)).toBeNull();
  });

  it('finds nothing in a page with no store data', () =>
    expect(parseProductPage('<html></html>', lazarusId)).toBeNull());
});

describe('addOnsFromSearch', () => {
  it('lists the hits in order with their concept', () =>
    expect(addOnsFromSearch(lazarusSearch)).toEqual([
      {
        productId: 'EP4176-PPSA24096_00-TITAN0LAZARUSDLC',
        conceptId: '10011556',
        name: 'Cronos: Lazarus',
      },
      {
        productId: 'EP4062-CUSA03067_00-AOMAGENTLAZARUS2',
        conceptId: '211321',
        name: 'Agents of Mayhem - Lazarus Agent Pack',
      },
    ]));

  it('gives [] for a reply of another shape', () => {
    expect(addOnsFromSearch({ foo: 1 })).toEqual([]);
    expect(addOnsFromSearch(null)).toEqual([]);
  });
});

describe('addOnNameMatches', () => {
  it.each([
    ['Cronos: Lazarus', 'Cronos: Lazarus', 'Cronos: The New Dawn', true],
    ['ELDEN RING Tarnished Pack', 'Elden Ring: Tarnished Pack', 'Elden Ring', true],
    ['ELDEN RING Shadow of the Erdtree PS4 & PS5', 'Shadow of the Erdtree', 'Elden Ring', true],
    ['Agents of Mayhem - Lazarus Agent Pack', 'Cronos: Lazarus', 'Cronos: The New Dawn', false],
    ['ELDEN RING Tarnished Pack', 'Elden Ring: Shadow of the Erdtree', 'Elden Ring', false],
    [
      'GTA Online: Criminal Enterprise Starter Pack',
      'Grand Theft Auto Online: Criminal Enterprise Starter Pack',
      'Grand Theft Auto V',
      false,
    ],
  ])('%s / %s → %s', (store, dlc, main, ok) => expect(addOnNameMatches(store, dlc, main)).toBe(ok));
});
