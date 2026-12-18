import type { PsPriceView } from '../../../api/_lib/models.js';
import type { StorePrice } from '../../../api/_lib/ps-store.js';
import { euros, historyRows, priceTag, saleLines } from './ps-price';

const noon = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 12);

function view(over: Partial<StorePrice> = {}, history: PsPriceView['history'] = []): PsPriceView {
  return {
    conceptId: '10000333',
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
    expect(priceTag({ conceptId: null, current: null, history: [] }, true)).toBeNull();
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

  it('is empty without a record', () => {
    expect(historyRows(undefined)).toEqual([]);
  });
});
