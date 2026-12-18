// The pure half of a game's PS Store price record: what a check changes, and when one is due.
// Kept apart from ps-prices.ts (which talks to IGDB, PlayStation and Firestore) so it tests alone.
import type { PricePoint, PsPriceRecord } from './models.js';
import type { StorePrice } from './ps-store.js';

const HOUR = 3_600_000;
/** A price is checked again after this long. */
const PRICE_STALE_MS = 20 * HOUR;
/** A page that loaded but showed no price is checked again sooner, in case it was a passing glitch. */
const EMPTY_STALE_MS = 2 * HOUR;
/** A game with no store concept is looked for again after this long. */
const CONCEPT_RETRY_MS = 7 * 24 * HOUR;

const pointOf = (price: StorePrice | null): Pick<PricePoint, 'final' | 'plusFinal'> => ({
  final: price?.price?.final ?? null,
  plusFinal: price?.plusPrice?.final ?? null,
});

/**
 * The record after a check. `price` null means the page couldn't be read (or the game isn't
 * sold): the current price is dropped (nothing is shown rather than a stale price), the history
 * stays and the check time moves. A changed price goes on the front of
 * the history, and `alertFrom` keeps the price before the oldest change not yet alerted.
 */
export function recordPrice(
  record: PsPriceRecord | null,
  igdbId: number,
  price: StorePrice | null,
  conceptId: string | null,
  foundBy: PsPriceRecord['foundBy'],
  now: number,
): PsPriceRecord {
  const base: PsPriceRecord = record ?? {
    igdbId,
    conceptId: null,
    foundBy: null,
    lookedUpAt: now,
    current: null,
    history: [],
    checkedAt: now,
    alertFrom: null,
  };
  const next: PsPriceRecord = {
    ...base,
    conceptId: conceptId ?? base.conceptId,
    foundBy: conceptId ? foundBy : base.foundBy,
    checkedAt: now,
  };
  // This check worked, so any wait set by an earlier failed one is over.
  delete next.retryAt;
  if (!price) {
    // Nothing readable: show nothing rather than a stale price; the history stays.
    next.current = null;
    return next;
  }
  next.current = price;
  const point = { at: now, ...pointOf(price) };
  const last = base.history[0];
  if (!last) {
    next.history = [point];
  } else if (last.final !== point.final || last.plusFinal !== point.plusFinal) {
    next.history = [point, ...base.history];
    next.alertFrom = base.alertFrom ?? last;
  }
  return next;
}

/**
 * Checked 20 hours ago or more (2 hours when the page showed no price); with no concept, looked up
 * 7 days ago or more. After a failed check, never before its `retryAt`.
 */
export function isPriceStale(record: PsPriceRecord, now: number): boolean {
  if (record.retryAt !== undefined && now < record.retryAt) return false;
  if (!record.conceptId) return now - record.lookedUpAt >= CONCEPT_RETRY_MS;
  return now - record.checkedAt >= (record.current ? PRICE_STALE_MS : EMPTY_STALE_MS);
}
