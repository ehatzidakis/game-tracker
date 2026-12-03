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
  /** When it stopped being sold, if the table knows. */
  discontinued?: string;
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
}

/** A stretch of a model's price as steps, from its first point to `end`. */
export interface PriceLine {
  model: PriceModel;
  points: { date: string; price: number }[];
  end: string;
}

export const CONSOLE_PRICES: readonly ConsolePrices[] = [];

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

/** The changes newest first, as the page lists them. */
export function priceRows(prices: ConsolePrices): {
  date: string;
  label: string;
  prices: { name: string; text: string }[];
  source: string;
}[] {
  return [...prices.changes].reverse().map((change) => ({
    date: change.date,
    label: CHANGE_LABEL[change.kind],
    prices: prices.models
      .filter((m) => m.key in change.prices)
      .map((m) => {
        const price = change.prices[m.key];
        return { name: m.name, text: price === null ? 'price not found' : formatEuro(price) };
      }),
    source: change.source,
  }));
}

/** €499.99, or €299 for a whole number. */
export function formatEuro(n: number): string {
  return Number.isInteger(n) ? `€${n}` : `€${n.toFixed(2)}`;
}
