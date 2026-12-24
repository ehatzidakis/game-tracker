// The pure half of a game's PS Store price record: what a check changes, and when one is due.
// Kept apart from ps-prices.ts (which talks to IGDB, PlayStation and Firestore) so it tests alone.
import type { EditionRecord, PricePoint, PsPriceRecord, PsPriceView } from './models.js';
import type { StoreEditions, StoreOffer, StorePrice } from './ps-store.js';

const HOUR = 3_600_000;
/** A price is checked again after this long. */
const PRICE_STALE_MS = 20 * HOUR;
/** A page that loaded but showed no price is checked again sooner, in case it was a passing glitch. */
const EMPTY_STALE_MS = 2 * HOUR;
/** A game with no store concept is looked for again after this long. */
const CONCEPT_RETRY_MS = 7 * 24 * HOUR;

const pointOf = (price: StorePrice | null): Pick<PricePoint, 'final' | 'plusFinal' | 'base'> => {
  const everyone = price?.price;
  return {
    final: everyone?.final ?? null,
    plusFinal: price?.plusPrice?.final ?? null,
    ...(everyone && everyone.final < everyone.base ? { base: everyone.base } : {}),
  };
};

/** One edition after a check: a changed price goes on the front of its history. */
function nextEdition(
  before: EditionRecord | undefined,
  productId: string,
  price: StorePrice,
  now: number,
): EditionRecord {
  const point: PricePoint = { at: now, ...pointOf(price), ...(price.free ? { free: true } : {}) };
  const last = before?.history[0];
  if (!before || !last) {
    return { productId, current: price, history: [point], alertFrom: before?.alertFrom ?? null };
  }
  if (last.final === point.final && last.plusFinal === point.plusFinal) {
    return { ...before, current: price };
  }
  return {
    productId,
    current: price,
    history: [point, ...before.history],
    alertFrom: before.alertFrom ?? last,
  };
}

/**
 * The record after a check. `found` null means the page couldn't be read (or the game isn't
 * sold): every current price is dropped (nothing is shown rather than a stale price), the
 * histories stay and the check time moves. Each edition is handled alone: a changed price goes on
 * the front of its history, and `alertFrom` keeps the price before the oldest change not yet
 * alerted. An edition missing from the page keeps its history and `alertFrom`, with no current price.
 */
export function recordPrice(
  record: PsPriceRecord | null,
  igdbId: number,
  found: StoreEditions | null,
  conceptId: string | null,
  foundBy: PsPriceRecord['foundBy'],
  now: number,
  addOnId: string | null = null,
  addOnOf: number | null = null,
): PsPriceRecord {
  const base: PsPriceRecord = record ?? {
    igdbId,
    conceptId: null,
    foundBy: null,
    lookedUpAt: now,
    defaultProductId: null,
    order: [],
    editions: {},
    alertPending: false,
    checkedAt: now,
    addOnId: null,
    addOnOf: null,
  };
  const listed = found?.editions ?? [];
  const listedIds = new Set(listed.map((e) => e.productId));
  const editions: Record<string, EditionRecord> = {};
  // Gone from the page: no price now, history and pending alert kept.
  for (const [id, edition] of Object.entries(base.editions)) {
    if (!listedIds.has(id)) editions[id] = { ...edition, current: null };
  }
  for (const price of listed) {
    editions[price.productId] = nextEdition(
      base.editions[price.productId],
      price.productId,
      price,
      now,
    );
  }
  const next: PsPriceRecord = {
    ...base,
    conceptId: conceptId ?? base.conceptId,
    foundBy: conceptId ? foundBy : base.foundBy,
    defaultProductId: found ? found.defaultProductId : base.defaultProductId,
    order: [...listed.map((e) => e.productId), ...base.order.filter((id) => !listedIds.has(id))],
    editions,
    alertPending: Object.values(editions).some((e) => e.alertFrom !== null),
    checkedAt: now,
    addOnId,
    addOnOf,
  };
  // This check worked, so any wait set by an earlier failed one is over.
  delete next.retryAt;
  return next;
}

/** Whether any of its editions had a price when the store was last read. */
export const hasPrice = (record: PsPriceRecord) =>
  Object.values(record.editions).some((e) => e.current);

/**
 * Checked 20 hours ago or more (2 hours when the page showed no price); with no concept, or a DLC
 * whose add-on wasn't found, looked up 7 days ago or more. After a failed check, never before its
 * `retryAt`. With `since` (the Wishlist's sale check), a known concept is due when it was last
 * checked before then, whatever its age; the concept search's wait and a failed check's stay.
 */
export function isPriceStale(record: PsPriceRecord, now: number, since?: number): boolean {
  if (record.retryAt !== undefined && now < record.retryAt) return false;
  if (record.addOnOf !== null && record.addOnId === null) {
    return now - record.lookedUpAt >= CONCEPT_RETRY_MS;
  }
  if (!record.conceptId) return now - record.lookedUpAt >= CONCEPT_RETRY_MS;
  if (since !== undefined) return record.checkedAt < since;
  return now - record.checkedAt >= (hasPrice(record) ? PRICE_STALE_MS : EMPTY_STALE_MS);
}

/** Whether a stored document has the per-edition shape (older ones are read as missing). */
export function isPriceRecord(data: unknown): data is PsPriceRecord {
  const record = data as Partial<PsPriceRecord> | null | undefined;
  return (
    !!record &&
    typeof record.editions === 'object' &&
    record.editions !== null &&
    Array.isArray(record.order) &&
    // Written by every new record (null for games): one without it predates add-ons.
    record.addOnId !== undefined
  );
}

const STORE_URL = 'https://store.playstation.com/en-gr';

/** What the game page gets for a record (null: nothing is known). */
export function priceViewOf(record: PsPriceRecord | null): PsPriceView {
  if (!record) return { conceptId: null, defaultProductId: null, editions: [], storeUrl: null };
  return {
    conceptId: record.conceptId,
    defaultProductId: record.defaultProductId,
    editions: record.order
      .filter((id) => record.editions[id])
      .map((id) => ({
        productId: id,
        current: record.editions[id].current,
        history: record.editions[id].history,
      })),
    storeUrl: record.addOnId
      ? `${STORE_URL}/product/${record.addOnId}`
      : record.conceptId
        ? `${STORE_URL}/concept/${record.conceptId}`
        : null,
  };
}

/**
 * The pick if it has a current price, else the default if it has one, else the first in order
 * with one; null if none.
 */
export function chooseEdition<T extends { productId: string; current: unknown }>(
  editions: T[],
  defaultProductId: string | null,
  pick: string | null | undefined,
): T | null {
  const priced = (id: string | null | undefined) =>
    id ? editions.find((e) => e.productId === id && e.current) : undefined;
  return priced(pick) ?? priced(defaultProductId) ?? editions.find((e) => e.current) ?? null;
}

/**
 * A Library game's sale: its shown edition's two offers (either may be null when not on sale), and
 * which edition that is when the store sells more than one.
 */
export type SaleOffers = Pick<StorePrice, 'price' | 'plusPrice'> & {
  edition?: Pick<StorePrice, 'edition' | 'editionName'>;
};

/** An offer below its full price whose sale hasn't ended. */
export function isOnSale(offer: StoreOffer | null | undefined, now: number): offer is StoreOffer {
  return !!offer && offer.final < offer.base && (offer.endsAt === null || offer.endsAt > now);
}

/**
 * How much off you'd get on an edition now, in percent: the PS Plus price for members (and
 * accounts not known to lack PS Plus) when it's on sale, else what everyone pays; the store's own
 * label, worked out when it has no number. Null when it isn't on sale for you.
 */
export function saleOff(
  current: StorePrice | null | undefined,
  now: number,
  plus?: boolean,
): number | null {
  if (!current || current.free) return null;
  const offer =
    (plus !== false && isOnSale(current.plusPrice, now) && current.plusPrice) ||
    (isOnSale(current.price, now) && current.price) ||
    null;
  if (!offer || offer.base <= 0) return null;
  const labelled = /(\d+)\s*%/.exec(offer.discount ?? '');
  return labelled ? Number(labelled[1]) : Math.round((1 - offer.final / offer.base) * 100);
}

/**
 * While any edition is on sale for you, the one with the biggest sale (yours, or the default, when
 * it's as big as any; else the first in the store's order); null when none is. Your pick isn't
 * changed: once the sale ends, the shown edition is your pick again.
 */
export function saleEdition<T extends { productId: string; current: StorePrice | null }>(
  editions: T[],
  defaultProductId: string | null,
  pick: string | null | undefined,
  now: number,
  plus?: boolean,
): T | null {
  const yours = chooseEdition(editions, defaultProductId, pick);
  let best: T | null = null;
  let bestOff = 0;
  for (const edition of editions) {
    const off = saleOff(edition.current, now, plus);
    if (off === null) continue;
    if (!best || off > bestOff || (off === bestOff && edition === yours)) {
      best = edition;
      bestOff = off;
    }
  }
  return best;
}

/**
 * A game's sale for the Library: the edition with the biggest sale for you (see `saleEdition`),
 * its offers that are on sale now (an offer that isn't comes back null); null when no edition is on
 * sale (free, not sold, full price, or a sale whose end has passed since the last check).
 */
export function saleOf(
  record: PsPriceRecord,
  pick: string | null | undefined,
  now: number,
  plus?: boolean,
): SaleOffers | null {
  const inOrder = record.order.map((id) => record.editions[id]).filter(Boolean);
  const current = saleEdition(inOrder, record.defaultProductId, pick, now, plus)?.current;
  if (!current) return null;
  const price = isOnSale(current.price, now) ? current.price : null;
  const plusPrice = plus !== false && isOnSale(current.plusPrice, now) ? current.plusPrice : null;
  if (!price && !plusPrice) return null;
  if (inOrder.filter((e) => e.current && !e.current.free).length < 2) return { price, plusPrice };
  const { edition, editionName } = current;
  return { price, plusPrice, edition: editionName ? { edition, editionName } : { edition } };
}
