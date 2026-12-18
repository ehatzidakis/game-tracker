import {
  moneyToCents,
  normaliseStoreName,
  parseConceptPage,
  storeIdsOf,
} from '../../../api/_lib/ps-store.js';
import er from './fixtures/ps-store-10000333.json';
import gta from './fixtures/ps-store-201930.json';

const page = (fixture: unknown): string =>
  `<html><script id="env:a" type="application/json">${JSON.stringify(fixture)}</script></html>`;

describe('parseConceptPage', () => {
  it('reads Elden Ring: the base price, the PS Plus sale and the history', () => {
    const found = parseConceptPage(page(er), 'Elden Ring');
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
    const found = parseConceptPage(page(gta), 'Grand Theft Auto V');
    expect(found?.productId.endsWith('GTAVCROSSGENBUND')).toBe(true);
    expect(found?.edition).toBe('Grand Theft Auto V (PS4™ & PS5™)');
    expect(found?.price?.final).toBe(3999);
    expect(found?.plusPrice).toBeNull();
  });

  it("falls back to the store's default product when no name matches", () => {
    const found = parseConceptPage(page(gta), 'Something Else');
    expect(found?.productId.endsWith('GTAOSTANDALONE01')).toBe(true);
    expect(found?.price?.final).toBe(1999);
  });

  it('finds nothing in a page with no store data', () => {
    expect(parseConceptPage('<html></html>', 'x')).toBeNull();
  });

  it('finds nothing when no CTA carries a price', () => {
    const bare = JSON.parse(JSON.stringify(er)) as typeof er;
    for (const [key, entry] of Object.entries(bare.cache)) {
      if (key.startsWith('GameCTA:')) delete (entry as { price?: unknown }).price;
    }
    expect(parseConceptPage(page(bare), 'Elden Ring')).toBeNull();
  });

  it('survives a page whose script blobs are not all JSON', () => {
    const html = `<script type="application/json">{oops</script>${page(er)}`;
    expect(parseConceptPage(html, 'Elden Ring')?.conceptId).toBe('10000333');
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

describe('parseConceptPage CTA rules', () => {
  const ID = 'EP0700-PPSA04609_00-ELDENRING0000000';
  const cta = (applicability: string, over: Record<string, unknown>) => ({
    id: 'x',
    type: 'X',
    price: {
      basePriceValue: 5999,
      discountedValue: 5999,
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
    expect(parseConceptPage(html, 'Elden Ring')?.plusPrice).toBeNull();
  });

  it('does not take a non-APPLICABLE, non-UPSELL CTA as the everyone price', () => {
    const html = withCtas([
      { key: key('PREORDER', `${ID}-E005`), value: cta('NOT_APPLICABLE', {}) },
    ]);
    expect(parseConceptPage(html, 'Elden Ring')).toBeNull();
  });

  it('does not mix in a product whose id extends this one', () => {
    const html = withCtas([
      {
        key: key('ADD_TO_CART', `${ID}-X-E002`),
        value: cta('APPLICABLE', { basePriceValue: 100, discountedValue: 100 }),
      },
      { key: key('ADD_TO_CART', `${ID}-E005`), value: cta('APPLICABLE', {}) },
    ]);
    expect(parseConceptPage(html, 'Elden Ring')?.price?.final).toBe(5999);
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
      const found = parseConceptPage(withCtas(order), 'Elden Ring');
      expect(found?.price?.final).toBe(4999);
      expect(found?.plusPrice?.final).toBe(2999);
    }
  });
});
