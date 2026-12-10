/**
 * What consoles cost in Europe: the official eurozone recommended price of each model at launch
 * and at every official change since, each with its source (Germany's price where eurozone
 * countries differed). IGDB has no prices; this table is researched by hand.
 *
 * A model is a buyable tier (PS5: disc, Digital Edition, Pro); a redesign that replaced a tier at
 * its price continues that tier, marked as a new model. A change that happened but whose price
 * couldn't be sourced is `null` for that model: its line stops there rather than guessing.
 */

/** One buyable tier of a console. Dates are YYYY-MM-DD. */
export interface PriceModel {
  key: string;
  name: string;
  /** When it stopped being made or shipped to Europe, if a source says so: its line ends there. */
  discontinued?: string;
  /** Where that date comes from (required with it). */
  discontinuedSource?: string;
}

export type PriceChangeKind = 'launch' | 'rise' | 'cut' | 'new-model';

/** An official price change: the new price of each model it touched (null: price not found). */
export interface PriceChange {
  date: string;
  kind: PriceChangeKind;
  prices: Record<string, number | null>;
  note: string;
  source: string;
}

/** A console's models and its price changes, oldest first. */
export interface ConsolePrices {
  igdbId: number;
  models: PriceModel[];
  changes: PriceChange[];
  /** Said under the prices instead of the usual note (Nintendo sets no official price in Europe). */
  footnote?: string;
}

/** Nintendo of Europe leaves prices to shops: these are the prices reported at launch and cuts. */
const NINTENDO_NO_RRP =
  'Nintendo sets no official price in Europe: these are the prices shops charged, as reported at the time.';

/** A stretch of a model's price as steps, from its first point to `end`. */
export interface PriceLine {
  model: PriceModel;
  points: { date: string; price: number }[];
  end: string;
}

export const CONSOLE_PRICES: readonly ConsolePrices[] = [
  {
    igdbId: 9, // PlayStation 3
    models: [
      // Its last shipments (Japan, May 2017); the US had ended in October 2016.
      {
        key: 'ps3',
        name: 'PS3',
        discontinued: '2017-05-29',
        discontinuedSource: 'https://www.gematsu.com/2017/05/playstation-3-production-ended-japan',
      },
      {
        key: 'flash',
        name: 'Super Slim 12 GB',
        discontinued: '2017-05-29',
        discontinuedSource: 'https://www.gematsu.com/2017/05/playstation-3-production-ended-japan',
      },
    ],
    changes: [
      {
        date: '2007-03-23',
        kind: 'launch',
        prices: { ps3: 599 },
        note: '60 GB, the only model at the European launch.',
        source: 'https://www.gamespot.com/articles/ps3-coming-to-europe-oz-march-23/1100-6164689/',
      },
      {
        date: '2007-10-10',
        kind: 'new-model',
        prices: { ps3: 399 },
        note: 'A 40 GB model (no PS2 games) replaces the 60 GB.',
        source:
          'https://worthplaying.com/article/2007/10/5/news/45613-sony-europe-unveils-discounted-40gb-ps3-model',
      },
      {
        date: '2009-08-19',
        kind: 'cut',
        prices: { ps3: 299 },
        note: 'The 80 GB model.',
        source: 'https://www.sie.com/en/corporate/release/2009/090819a.html',
      },
      {
        date: '2009-09-01',
        kind: 'new-model',
        prices: { ps3: 299 },
        note: 'The Slim (120 GB) at the same price.',
        source: 'https://www.sie.com/en/corporate/release/2009/090819a.html',
      },
      {
        date: '2012-09-28',
        kind: 'new-model',
        prices: { ps3: 299 },
        note: 'The Super Slim, 500 GB.',
        source:
          'https://games.softpedia.com/blog/PlayStation-3-Super-Slim-Gets-European-and-Japanese-Launch-Dates-293398.shtml',
      },
      {
        date: '2012-10-12',
        kind: 'new-model',
        prices: { flash: 229 },
        note: 'A cheaper Super Slim with 12 GB of flash storage, sold alongside.',
        source:
          'https://games.softpedia.com/blog/PlayStation-3-Super-Slim-Gets-European-and-Japanese-Launch-Dates-293398.shtml',
      },
    ],
  },
  {
    igdbId: 48, // PlayStation 4
    models: [
      { key: 'ps4', name: 'PS4' },
      { key: 'pro', name: 'PS4 Pro' },
    ],
    changes: [
      {
        date: '2013-11-29',
        kind: 'launch',
        prices: { ps4: 399 },
        note: '500 GB.',
        source: 'https://www.sie.com/en/corporate/release/2013/130821a.html',
      },
      {
        date: '2015-10-21',
        kind: 'cut',
        prices: { ps4: 349.95 },
        note: 'Germany and Austria; €349.99 in the rest of the eurozone.',
        source:
          'https://blog.eu.playstation.com/2015/10/21/playstation-4-now-available-from-only-349-99299-99',
      },
      {
        date: '2016-09-15',
        kind: 'new-model',
        prices: { ps4: 299 },
        note: 'The Slim replaces the original.',
        source: 'https://www.sie.com/en/corporate/release/2016/160908b.html',
      },
      {
        date: '2016-11-10',
        kind: 'new-model',
        prices: { pro: 399 },
        note: 'PS4 Pro.',
        source: 'https://www.sie.com/en/corporate/release/2016/160908c.html',
      },
    ],
  },
  {
    igdbId: 167, // PlayStation 5
    models: [
      { key: 'disc', name: 'PS5' },
      { key: 'digital', name: 'Digital Edition' },
      { key: 'pro', name: 'PS5 Pro' },
    ],
    changes: [
      {
        date: '2020-11-19',
        kind: 'launch',
        prices: { disc: 499.99, digital: 399.99 },
        note: '',
        source:
          'https://sony.mediaroom.com/2020-09-16-PlayStation-5-Launches-This-November-At-399-For-PS5-Digital-Edition-And-499-For-PS5-With-Ultra-HD-Blu-ray-Disc-Drive',
      },
      {
        date: '2022-08-25',
        kind: 'rise',
        prices: { disc: 549.99, digital: 449.99 },
        note: '',
        source:
          'https://blog.playstation.com/2022/08/25/ps5-price-to-increase-in-select-markets-due-to-global-economic-environment-including-high-inflation-rates/',
      },
      {
        date: '2023-11-29',
        kind: 'new-model',
        prices: { disc: 549.99, digital: 449.99 },
        note: 'The slimmer PS5 replaces both at the same prices.',
        source:
          'https://mezha.ua/en/2023/11/24/playstation-5-slim-will-go-on-sale-in-europe-on-november-29-2023/amp/',
      },
      {
        date: '2024-11-07',
        kind: 'new-model',
        prices: { pro: 799.99 },
        note: 'PS5 Pro.',
        source:
          'https://blog.playstation.com/2024/09/10/welcome-playstation-5-pro-the-most-visually-impressive-way-to-play-games-on-playstation/',
      },
      {
        date: '2025-04-14',
        kind: 'rise',
        prices: { digital: 499.99 },
        note: 'Only the Digital Edition.',
        source:
          'https://www.ghacks.net/2025/04/14/sony-increases-playstation-5-price-in-europe-australia-and-new-zealand/',
      },
      {
        date: '2026-04-02',
        kind: 'rise',
        prices: { disc: 649.99, digital: 599.99, pro: 899.99 },
        note: '',
        source:
          'https://blog.playstation.com/2026/03/27/new-price-changes-for-ps5-ps5-pro-and-playstation-portal-remote-player/',
      },
    ],
  },
  {
    igdbId: 12, // Xbox 360
    models: [
      {
        key: 'core',
        name: 'Core / Arcade',
        discontinued: '2016-04-20',
        discontinuedSource:
          'https://www.engadget.com/2016/04/20/microsoft-stops-making-the-xbox-360/',
      },
      {
        key: 'premium',
        name: 'Premium / Pro',
        discontinued: '2009-08-28',
        discontinuedSource:
          'https://www.ibtimes.com/microsoft-cuts-price-high-end-xbox-model-317809',
      },
      {
        key: 'elite',
        name: 'Elite',
        discontinued: '2016-04-20',
        discontinuedSource:
          'https://www.engadget.com/2016/04/20/microsoft-stops-making-the-xbox-360/',
      },
    ],
    changes: [
      {
        date: '2005-12-02',
        kind: 'launch',
        prices: { core: 299.99, premium: 399.99 },
        note: 'Premium: 20 GB hard drive and a wireless controller.',
        source:
          'https://news.microsoft.com/source/2005/08/17/microsoft-announces-xbox-360-price-for-europe-and-north-america-starts-at-299-99-u-s-e299-99209-99/',
      },
      {
        date: '2007-08-24',
        kind: 'cut',
        prices: { core: 279.99, premium: 349.99 },
        note: '',
        source:
          'https://worthplaying.com/article/2007/8/20/news/44411-european-xbox-360-price-drop-confirmed',
      },
      {
        date: '2007-08-24',
        kind: 'new-model',
        prices: { elite: 449.99 },
        note: 'Elite: 120 GB, black.',
        source:
          'https://worthplaying.com/article/2007/8/20/news/44411-european-xbox-360-price-drop-confirmed',
      },
      {
        date: '2008-03-14',
        kind: 'cut',
        prices: { core: 199.99, premium: 269.99, elite: 369.99 },
        note: 'The Arcade had replaced the Core.',
        source: 'https://news.xbox.com/en-us/2008/03/10/xbox-360-european-price-drop/',
      },
      {
        date: '2008-09-19',
        kind: 'cut',
        prices: { core: 179.99, premium: 239.99, elite: 299.99 },
        note: 'The Premium now has 60 GB.',
        source:
          'https://www.engadget.com/2008-09-16-europe-receiving-xbox-360-price-cut-on-sept-19.html',
      },
      {
        date: '2009-08-28',
        kind: 'cut',
        prices: { elite: 249.99 },
        note: 'The Pro is phased out.',
        source: 'https://www.ibtimes.com/microsoft-cuts-price-high-end-xbox-model-317809',
      },
      {
        date: '2010-07-16',
        kind: 'new-model',
        prices: { elite: 249.99 },
        note: 'The Xbox 360 S, 250 GB, replaces the Elite.',
        source: 'https://www.engadget.com/2010/06/15/new-xbox-360-priced-at-249-99-in-europe/',
      },
      {
        date: '2010-08-20',
        kind: 'new-model',
        prices: { core: 199.99 },
        note: 'The Xbox 360 S, 4 GB, replaces the Arcade.',
        source: 'https://www.godisageek.com/2010/07/new-xbox-360-slim-4gb-model-announced',
      },
    ],
  },
  {
    igdbId: 49, // Xbox One
    models: [
      // Microsoft: all Xbox One consoles stopped "by the end of 2020" (said in January 2022).
      {
        key: 'one',
        name: 'Xbox One',
        discontinued: '2020-12-31',
        discontinuedSource:
          'https://www.gameinformer.com/2022/01/13/microsoft-is-officially-done-making-xbox-one-consoles',
      },
      {
        key: 'x',
        name: 'One X',
        discontinued: '2020-07-16',
        discontinuedSource:
          'https://www.gameinformer.com/2020/07/16/microsoft-halting-production-of-xbox-one-x-and-all-digital-xbox-one-s',
      },
      {
        key: 'digital',
        name: 'One S All-Digital',
        discontinued: '2020-07-16',
        discontinuedSource:
          'https://www.gameinformer.com/2020/07/16/microsoft-halting-production-of-xbox-one-x-and-all-digital-xbox-one-s',
      },
    ],
    changes: [
      {
        date: '2013-11-22',
        kind: 'launch',
        prices: { one: 499 },
        note: 'With Kinect.',
        source:
          'https://blogs.microsoft.com/blog/2013/06/10/xbox-one-launch-details-pricing-and-more/',
      },
      {
        date: '2014-06-09',
        kind: 'new-model',
        prices: { one: 399 },
        note: 'Without Kinect.',
        source:
          'https://irishtimes.com/business/technology/microsoft-unveils-plans-for-cheaper-kinect-free-xbox-one-1.1793534',
      },
      {
        date: '2016-09-22',
        kind: 'new-model',
        prices: { one: 299 },
        note: 'The One S, 500 GB, replaces the original.',
        source: 'https://gematsu.com/2016/06/xbox-one-s-slim-model-officially-announced',
      },
      {
        date: '2017-11-07',
        kind: 'new-model',
        prices: { x: 499.99 },
        note: 'Xbox One X.',
        source: 'https://www.computerbase.de/2017-06/microsoft-xbox-one-x/',
      },
      {
        date: '2019-05-07',
        kind: 'new-model',
        prices: { digital: 229.99 },
        note: 'One S without a disc drive.',
        source: 'https://news.xbox.com/de-de/2019/05/07/xbox-one-s-all-digital-launch/',
      },
    ],
  },
  {
    igdbId: 169, // Xbox Series X|S
    models: [
      { key: 'x', name: 'Series X' },
      { key: 'xdigital', name: 'Series X Digital' },
      { key: 's', name: 'Series S' },
    ],
    changes: [
      {
        date: '2020-11-10',
        kind: 'launch',
        prices: { x: 499.99, s: 299.99 },
        note: '',
        source: 'https://news.xbox.com/de-de/2020/09/09/xbox-series-x-reveal/',
      },
      {
        date: '2023-08-01',
        kind: 'rise',
        prices: { x: 549.99 },
        note: 'The Series S stays at €299.99.',
        source:
          'https://www.windowscentral.com/gaming/xbox/microsoft-is-raising-xbox-series-x-and-game-pass-prices-in-most-countries',
      },
      {
        date: '2024-10-15',
        kind: 'new-model',
        prices: { xdigital: 499.99 },
        note: 'Series X without a disc drive.',
        source: 'https://wccftech.com/xbox-series-x-all-digital-announced/',
      },
      {
        date: '2025-05-01',
        kind: 'rise',
        prices: { x: 599.99, xdigital: 549.99, s: 349.99 },
        note: '',
        source:
          'https://www.windowscentral.com/gaming/xbox/microsoft-reveals-global-xbox-price-increases-for-consoles-accessories-and-even-games',
      },
      {
        date: '2026-08-01',
        kind: 'rise',
        prices: { x: 799.99, xdigital: 749.99, s: 499.99 },
        note: 'Microsoft cited memory and storage costs.',
        source: 'https://www.thegamer.com/xbox-series-x-price-increase-europe-confirmed/',
      },
    ],
  },
  {
    igdbId: 5, // Wii
    // Nintendo UK: "Wii imports to Europe have been discontinued" (October 2013).
    models: [
      {
        key: 'wii',
        name: 'Wii',
        discontinued: '2013-10-24',
        discontinuedSource:
          'https://www.gameinformer.com/b/news/archive/2013/10/24/wii-also-discontinued-in-europe.aspx',
      },
    ],
    changes: [
      {
        date: '2006-12-08',
        kind: 'launch',
        prices: { wii: 249 },
        note: 'With Wii Sports.',
        source:
          'https://worthplaying.com/article/2006/9/15/news/36250-nintendo-wii-launches-in-europe-on-dec-8-for-249-euro',
      },
      {
        date: '2009-10-02',
        kind: 'cut',
        prices: { wii: 199 },
        note: 'Not in the UK and Ireland.',
        source: 'https://www.engadget.com/2009/09/25/gi-biz-wii-price-cut-in-europe-excludes-uk/',
      },
    ],
    footnote: NINTENDO_NO_RRP,
  },
  {
    igdbId: 41, // Wii U
    models: [
      {
        key: 'basic',
        name: 'Basic (8 GB)',
        discontinued: '2017-01-31',
        discontinuedSource:
          'https://mynintendonews.com/2017/01/31/wii-u-production-has-now-ended-globally/',
      },
      {
        key: 'premium',
        name: 'Premium (32 GB)',
        discontinued: '2017-01-31',
        discontinuedSource:
          'https://mynintendonews.com/2017/01/31/wii-u-production-has-now-ended-globally/',
      },
    ],
    changes: [
      {
        date: '2012-11-30',
        kind: 'launch',
        prices: { basic: 299, premium: 349 },
        note: '',
        source: 'https://www.gamestar.de/artikel/wii_u,3004888.html',
      },
    ],
    footnote: NINTENDO_NO_RRP,
  },
  {
    igdbId: 130, // Nintendo Switch
    models: [
      { key: 'switch', name: 'Switch' },
      { key: 'lite', name: 'Switch Lite' },
      { key: 'oled', name: 'Switch OLED' },
    ],
    changes: [
      {
        date: '2017-03-03',
        kind: 'launch',
        prices: { switch: 329.99 },
        note: '',
        source: 'https://www.thumbsticks.com/nintendo-switch-price-reduced-09142021/',
      },
      {
        date: '2019-09-20',
        kind: 'new-model',
        prices: { lite: 229.99 },
        note: 'Handheld only.',
        source: 'https://www.thumbsticks.com/nintendo-switch-price-reduced-09142021/',
      },
      {
        date: '2021-09-14',
        kind: 'cut',
        // Reports differ on the new price, and Nintendo sets none: the line stops here.
        prices: { switch: null },
        note: 'Nintendo cut its trade price ahead of the OLED model; reports give €299.99 or €269.99.',
        source:
          'https://www.nintendolife.com/news/2021/09/nintendo_switch_base_model_price_officially_reduced_to_p259e269_across_europe',
      },
      {
        date: '2021-10-08',
        kind: 'new-model',
        prices: { oled: 364.99 },
        note: '',
        source: 'https://www.thumbsticks.com/nintendo-switch-price-reduced-09142021/',
      },
    ],
    footnote: NINTENDO_NO_RRP,
  },
  {
    igdbId: 508, // Nintendo Switch 2
    models: [{ key: 'switch2', name: 'Switch 2' }],
    changes: [
      {
        date: '2025-06-05',
        kind: 'launch',
        prices: { switch2: 469.99 },
        note: 'On its own; €509.99 with Mario Kart World.',
        source: 'https://cybernews.com/gadgets/nintendo-switch-2-release-date-price/',
      },
      {
        date: '2026-09-01',
        kind: 'rise',
        prices: { switch2: 499.99 },
        note: '',
        source:
          'https://vandal.elespanol.com/noticia/1350789627/nintendo-sube-el-precio-de-switch-2-costara-49999-euros-en-europa-a-partir-de-septiembre/',
      },
    ],
    footnote: 'Prices on Nintendo’s own European store (My Nintendo Store).',
  },
];

export function pricesFor(igdbId: number): ConsolePrices | null {
  return CONSOLE_PRICES.find((c) => c.igdbId === igdbId) ?? null;
}

/** A step line per model; a price not found ends the line, a later price starts another. */
export function priceLines(prices: ConsolePrices, today: string): PriceLine[] {
  return prices.models.flatMap((model) => {
    const lines: PriceLine[] = [];
    let open: PriceLine | null = null;
    for (const change of prices.changes) {
      if (!(model.key in change.prices)) continue;
      const price = change.prices[model.key];
      if (price === null) {
        if (open) open.end = change.date;
        open = null;
      } else {
        if (!open) {
          open = { model, points: [], end: '' };
          lines.push(open);
        }
        open.points.push({ date: change.date, price });
      }
    }
    if (open) open.end = model.discontinued ?? today;
    return lines;
  });
}

/** Each model's launch price and its price now (null when the latest change wasn't found). */
export function priceSummaries(
  prices: ConsolePrices,
): { model: PriceModel; launch: number; current: number | null }[] {
  return prices.models.map((model) => {
    const values = prices.changes
      .filter((c) => model.key in c.prices)
      .map((c) => c.prices[model.key]);
    return {
      model,
      launch: values.find((v): v is number => v !== null) ?? 0,
      current: values.at(-1) ?? null,
    };
  });
}

const CHANGE_LABEL: Record<PriceChangeKind, string> = {
  launch: 'Launch',
  rise: 'Price rise',
  cut: 'Price cut',
  'new-model': 'New model',
};

/** One model's price in a change, as the page lists it. */
export interface PriceRowPrice {
  name: string;
  /** The price before, when it moved and the one before was found; else null. */
  was: string | null;
  /** The new price, or "price not found". */
  text: string;
  /** "+€50", "−€50.49" or "same price"; null for a first price or one not found. */
  change: string | null;
}

/** The changes newest first, as the page lists them. */
export function priceRows(prices: ConsolePrices): {
  date: string;
  label: string;
  prices: PriceRowPrice[];
  /** What the change was about ("The Slim replaces the original"), or ''. */
  note: string;
  source: string;
}[] {
  return prices.changes
    .map((change, i) => {
      const rowPrices = prices.models
        .filter((m) => m.key in change.prices)
        .map((m) => priceRowPrice(m, change.prices[m.key], prices.changes.slice(0, i)));
      return {
        date: change.date,
        label: changeLabel(change.kind, rowPrices),
        prices: rowPrices,
        note: change.note,
        source: change.source,
      };
    })
    .reverse();
}

/** "New model & Price cut" when a new model also moved a price; else the kind's label. */
function changeLabel(kind: PriceChangeKind, prices: readonly PriceRowPrice[]): string {
  if (kind !== 'new-model') return CHANGE_LABEL[kind];
  const up = prices.some((p) => p.change?.startsWith('+'));
  const down = prices.some((p) => p.change?.startsWith('−'));
  if (up && down) return 'New model & Price changes';
  if (up) return 'New model & Price rise';
  if (down) return 'New model & Price cut';
  return CHANGE_LABEL[kind];
}

function priceRowPrice(
  model: PriceModel,
  price: number | null,
  earlier: readonly PriceChange[],
): PriceRowPrice {
  const blank = { name: model.name, was: null, change: null };
  if (price === null) return { ...blank, text: 'price not found' };
  // The model's price just before; after one that wasn't found, it's unknown.
  const before = earlier.filter((c) => model.key in c.prices).at(-1)?.prices[model.key] ?? null;
  if (before === null) return { ...blank, text: formatEuro(price) };
  const cents = Math.round((price - before) * 100);
  if (cents === 0) return { ...blank, text: formatEuro(price), change: 'same price' };
  return {
    name: model.name,
    was: formatEuro(before),
    text: formatEuro(price),
    change: `${cents > 0 ? '+' : '−'}${formatEuro(Math.abs(cents) / 100)}`,
  };
}

/** €499.99, or €299 for a whole number. */
export function formatEuro(n: number): string {
  return Number.isInteger(n) ? `€${n}` : `€${n.toFixed(2)}`;
}
