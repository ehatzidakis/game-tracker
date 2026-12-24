import type { EditionView } from '../../../api/_lib/models.js';
import type { StorePrice } from '../../../api/_lib/ps-store.js';
import {
  cardSale,
  editionRows,
  euros,
  historyRows,
  priceTag,
  saleEditionName,
  saleLines,
} from './ps-price';

const noon = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 12);

function view(over: Partial<StorePrice> = {}, history: EditionView['history'] = []): EditionView {
  return {
    productId: 'EP1',
    current: {
      conceptId: '10000333',
      productId: 'EP1',
      edition: 'ELDEN RING PS4 & PS5',
      free: false,
      price: { base: 5999, final: 5999, discount: null, endsAt: null },
      plusPrice: null,
      launch: null,
      lowest30: null,
      ...over,
    },
    history,
  };
}

const sale = { base: 5999, final: 3899, discount: '-35%', endsAt: noon(2026, 12, 31) };
const plusOnly = view({ plusPrice: sale });
const stacked = view({
  price: { base: 5999, final: 4799, discount: '-20%', endsAt: noon(2026, 12, 28) },
  plusPrice: sale,
});

describe('euros', () => {
  it('writes cents with a real euro sign', () => {
    expect(euros(5999)).toBe('€59.99');
    expect(euros(5999).charCodeAt(0)).toBe(0x20ac);
  });
});

describe('priceTag', () => {
  it('shows a plain price with nothing else', () => {
    expect(priceTag(view(), true)).toEqual({
      now: '€59.99',
      was: null,
      discount: null,
      plus: null,
      plusPrice: null,
    });
  });

  it('shows a sale for everyone with the old price and the percentage', () => {
    const everyone = view({ price: sale });
    for (const plus of [true, false, undefined]) {
      expect(priceTag(everyone, plus)).toEqual({
        now: '€38.99',
        was: '€59.99',
        discount: '-35%',
        plus: null,
        plusPrice: null,
      });
    }
  });

  it('works out the percentage of a saved sale whose store label was empty', () => {
    const unlabelled = { base: 5999, final: 3599, discount: '', endsAt: noon(2027, 1, 1) };
    const v = view({ price: unlabelled });
    expect(priceTag(v)?.discount).toBe('-40%');
    expect(saleLines(v).map((l) => l.text)).toEqual(['-40% · ends 1 Jan']);
  });

  it('leads a member (or an unknown user) with the Plus price', () => {
    const expected = {
      now: '€38.99',
      was: '€59.99',
      discount: '-35%',
      plus: 'on',
      plusPrice: null,
    };
    expect(priceTag(plusOnly, true)).toEqual(expected);
    expect(priceTag(plusOnly, undefined)).toEqual(expected);
  });

  it('shows a non-member the full price, then the Plus price greyed', () => {
    expect(priceTag(plusOnly, false)).toEqual({
      now: '€59.99',
      was: null,
      discount: null,
      plus: 'greyed',
      plusPrice: '€38.99',
    });
  });

  it('handles stacked sales for each membership', () => {
    const member = {
      now: '€38.99',
      was: '€59.99',
      discount: '-35%',
      plus: 'on',
      plusPrice: null,
    };
    expect(priceTag(stacked, true)).toEqual(member);
    expect(priceTag(stacked, undefined)).toEqual(member);
    // The struck full price is left out of the header (it is in the panel) to keep it short.
    expect(priceTag(stacked, false)).toEqual({
      now: '€47.99',
      was: null,
      discount: '-20%',
      plus: 'greyed',
      plusPrice: '€38.99',
    });
  });

  it('says Free for a free game', () => {
    expect(priceTag(view({ free: true, price: null }), true)).toEqual({
      now: 'Free',
      was: null,
      discount: null,
      plus: null,
      plusPrice: null,
    });
  });

  it('gives nothing without a price', () => {
    expect(priceTag(view({ price: null }), true)).toBeNull();
    expect(priceTag({ current: null, history: [] }, true)).toBeNull();
    expect(priceTag(undefined, true)).toBeNull();
  });
});

describe('saleLines', () => {
  it('gives each sale its own line and end date', () => {
    expect(saleLines(stacked)).toEqual([
      { text: '-20% · ends 28 Dec', plus: false },
      { text: '-35% with PS Plus · ends 31 Dec', plus: true },
    ]);
    expect(saleLines(view())).toEqual([]);
  });
});

describe('editionRows', () => {
  const edition = (
    productId: string,
    name: string,
    final: number | null,
    plusFinal: number | null = null,
  ): EditionView => {
    const base = view(
      final === null
        ? {}
        : {
            price: { base: final, final, discount: null, endsAt: null },
            plusPrice: plusFinal
              ? { base: final, final: plusFinal, discount: '-35%', endsAt: null }
              : null,
          },
    );
    return {
      productId,
      current: final === null ? null : { ...base.current!, productId, edition: name },
      history: [],
    };
  };
  const eldenRing = {
    conceptId: '10000333',
    storeUrl: 'https://store.playstation.com/en-gr/concept/10000333',
    defaultProductId: 'A',
    editions: [
      edition('A', 'ELDEN RING PS4 & PS5', 5999, 3899),
      edition('B', 'ELDEN RING Shadow of the Erdtree Edition PS4 & PS5', 7999),
      edition('C', 'ELDEN RING Deluxe', null),
    ],
  };

  it('lists each priced edition with a short name and marks the pick', () => {
    const rows = editionRows(eldenRing, 'B', 'ELDEN RING');
    expect(rows).toEqual([
      {
        productId: 'A',
        name: 'ELDEN RING',
        price: '€59.99',
        discount: null,
        plusPrice: '€38.99',
        picked: false,
      },
      {
        productId: 'B',
        name: 'Shadow of the Erdtree Edition',
        price: '€79.99',
        discount: null,
        plusPrice: null,
        picked: true,
      },
    ]);
  });

  it("names editions titled like the game by the store's edition names", () => {
    const named = (id: string, editionName: string | undefined, final: number) => {
      const e = edition(id, 'Lords of the Fallen II', final);
      e.current = { ...e.current!, editionName };
      return e;
    };
    const rows = editionRows(
      {
        conceptId: '10012069',
        storeUrl: 'https://store.playstation.com/en-gr/concept/10012069',
        defaultProductId: 'S',
        editions: [
          named('U', 'Ultimate Edition', 7999),
          named('D', 'Deluxe Edition', 6999),
          named('S', undefined, 5999),
        ],
      },
      null,
      'Lords of the Fallen II',
    );
    expect(rows.map((r) => r.name)).toEqual([
      'Ultimate Edition',
      'Deluxe Edition',
      'Lords of the Fallen II',
    ]);
  });

  it('shows Free for a free edition and the sale percentage', () => {
    const free = edition('F', 'Game Free', 1);
    free.current = { ...free.current!, free: true, price: null };
    const sold = edition('S', 'Game Sale', 1000);
    sold.current!.price = { base: 2000, final: 1000, discount: '-50%', endsAt: null };
    const rows = editionRows(
      {
        conceptId: '1',
        storeUrl: 'https://store.playstation.com/en-gr/concept/1',
        defaultProductId: 'F',
        editions: [free, sold],
      },
      null,
      '',
    );
    expect(rows.map((r) => [r.price, r.discount])).toEqual([
      ['Free', null],
      ['€10.00', '-50%'],
    ]);
  });

  it('is empty with fewer than two priced editions', () => {
    const one = { ...eldenRing, editions: [eldenRing.editions[0], eldenRing.editions[2]] };
    expect(editionRows(one, 'A', 'ELDEN RING')).toEqual([]);
    expect(editionRows(undefined, null, 'ELDEN RING')).toEqual([]);
  });

  it('falls back to the store names, less platform tags, when two rows read the same', () => {
    const twin = {
      conceptId: '1',
      storeUrl: 'https://store.playstation.com/en-gr/concept/1',
      defaultProductId: 'A',
      editions: [
        edition('A', 'Game Deluxe PS4', 4000),
        edition('B', 'Game Deluxe (PS4™ & PS5™)', 5000),
      ],
    };
    expect(editionRows(twin, null, 'Game').map((r) => r.name)).toEqual([
      'Game Deluxe PS4',
      'Game Deluxe (PS4™ & PS5™)',
    ]);
  });
});

describe('historyRows', () => {
  it('lists the changes newest first, then the launch price last', () => {
    const rows = historyRows(
      view({ launch: { price: 6999, at: noon(2022, 2, 25) } }, [
        { at: noon(2026, 12, 18), final: 5999, plusFinal: 3899 },
        { at: noon(2026, 12, 2), final: 5999, plusFinal: null },
      ]),
    );
    expect(rows.map((r) => [r.label, r.price, r.plusPrice])).toEqual([
      ['18 Dec 2026', '€59.99', '€38.99'],
      ['2 Dec 2026', '€59.99', null],
      ['Launch · Feb 2022', '€69.99', null],
    ]);
  });

  it('shows the sale percentage on a sale point', () => {
    const rows = historyRows(
      view({ launch: { price: 5999, at: noon(2025, 11, 20) } }, [
        { at: noon(2026, 12, 18), final: 3599, plusFinal: null, base: 5999 },
        { at: noon(2026, 12, 2), final: 5999, plusFinal: null },
      ]),
    );
    expect(rows.map((r) => [r.label, r.discount, r.price])).toEqual([
      ['18 Dec 2026', '-40%', '€35.99'],
      ['2 Dec 2026', null, '€59.99'],
      ['Launch · Nov 2025', null, '€59.99'],
    ]);
  });

  it("takes the newest point's percentage from today's sale when the point has no full price", () => {
    const rows = historyRows(
      view({ price: { base: 5999, final: 3599, discount: '-40%', endsAt: null } }, [
        { at: noon(2026, 12, 18), final: 3599, plusFinal: null },
        { at: noon(2026, 12, 2), final: 3599, plusFinal: null },
      ]),
    );
    expect(rows.map((r) => r.discount)).toEqual(['-40%', null]);
  });

  it('reads a free point as Free and a priceless one as Not for sale', () => {
    const rows = historyRows(
      view({}, [
        { at: noon(2026, 12, 18), final: null, plusFinal: null, free: true },
        { at: noon(2026, 12, 2), final: null, plusFinal: null },
      ]),
    );
    expect(rows.map((r) => r.price).slice(0, 2)).toEqual(['Free', 'Not for sale']);
  });

  it('is empty without a record', () => {
    expect(historyRows(undefined)).toEqual([]);
  });
});

describe('cardSale', () => {
  const offer = (final: number, base = 6000, discount: string | null = null) => ({
    base,
    final,
    discount,
    endsAt: null,
  });

  it('gives what everyone pays on sale, with its percent off', () => {
    expect(cardSale({ price: offer(3000), plusPrice: null })).toEqual({
      now: euros(3000),
      discount: '-50%',
      cents: 3000,
      base: 6000,
      percent: 50,
      plus: false,
      until: null,
      endsAt: null,
      edition: null,
    });
  });

  it('says until when the sale runs, when the store gives an end', () => {
    const ends = { ...offer(3000), endsAt: Date.UTC(2027, 0, 9, 12) };
    expect(cardSale({ price: ends, plusPrice: null })?.until).toBe('Until 9 Jan');
  });

  it('keeps the store’s own label, and sorts by it', () => {
    expect(cardSale({ price: offer(3000, 6000, '-55%'), plusPrice: null })).toMatchObject({
      discount: '-55%',
      percent: 55,
    });
  });

  it('gives members (and unknown accounts) the PS Plus price, non-members what everyone pays', () => {
    const sale = { price: offer(4500), plusPrice: offer(3000) };
    expect(cardSale(sale)?.plus).toBe(true);
    expect(cardSale(sale, true)?.cents).toBe(3000);
    expect(cardSale(sale, false)).toMatchObject({ cents: 4500, percent: 25, plus: false });
  });

  it('is null when only the PS Plus price is on sale and you’re not a member', () => {
    expect(cardSale({ price: null, plusPrice: offer(3000) }, false)).toBeNull();
    expect(cardSale(null)).toBeNull();
  });
});

describe('saleEditionName', () => {
  const named = (edition: string, editionName?: string) => ({ edition: { edition, editionName } });

  it('gives the short edition name', () => {
    expect(saleEditionName(named('ELDEN RING Deluxe Edition PS4 & PS5'), 'Elden Ring')).toBe(
      'Deluxe Edition',
    );
    expect(saleEditionName(named('ELDEN RING', 'Deluxe Edition'), 'Elden Ring')).toBe(
      'Deluxe Edition',
    );
  });

  it('is null when it is just the game, or not known', () => {
    expect(saleEditionName(named('ELDEN RING PS4 & PS5'), 'Elden Ring')).toBeNull();
    expect(saleEditionName({ edition: null }, 'Elden Ring')).toBeNull();
  });
});
