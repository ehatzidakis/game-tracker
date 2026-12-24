import type { SaleOffers } from '../../../api/_lib/ps-price-record.js';
import type { SaleGame } from './ps-price';

/** Games asked of the store per request in the Wishlist's sale check. */
export const SALE_BATCH = 20;

/** The order of the sale check: the cards on screen first, as shown, then the rest of the list. */
export function checkOrder(shownIds: readonly number[], games: readonly SaleGame[]): SaleGame[] {
  const byId = new Map(games.map((g) => [g.id, g]));
  const first = shownIds.map((id) => byId.get(id)).filter((g) => g !== undefined);
  const shown = new Set(first.map((g) => g.id));
  return [...first, ...games.filter((g) => !shown.has(g.id))];
}

/**
 * Asks the store about `games` 20 at a time, one batch after another, handing each batch's answer
 * to `onBatch` (null when its request failed; the next batch still runs). Stops, dropping any
 * answer still on its way, once `signal` is aborted.
 */
export async function runSaleCheck(
  games: readonly SaleGame[],
  check: (batch: SaleGame[]) => Promise<Record<string, SaleOffers | null>>,
  onBatch: (batch: SaleGame[], sales: Record<string, SaleOffers | null> | null) => void,
  signal: AbortSignal,
): Promise<void> {
  for (let i = 0; i < games.length && !signal.aborted; i += SALE_BATCH) {
    const batch = games.slice(i, i + SALE_BATCH);
    let sales: Record<string, SaleOffers | null> | null;
    try {
      sales = await check(batch);
    } catch (error) {
      console.error(error);
      sales = null;
    }
    if (signal.aborted) return;
    onBatch(batch, sales);
  }
}

/** The stored sales with the checked answers laid over them: null means no longer on sale. */
export function withChecked(
  stored: Record<string, SaleOffers>,
  checked: ReadonlyMap<number, SaleOffers | null>,
): Record<string, SaleOffers> {
  const out = { ...stored };
  for (const [id, sale] of checked) {
    if (sale) out[id] = sale;
    else delete out[id];
  }
  return out;
}

/** The toolbar's count, "6 games"; while the sale check runs, how far it has got, in its place. */
export function countLine(count: number, checking: { done: number; total: number } | null): string {
  if (checking) return `Checking ${checking.done} of ${checking.total}`;
  return `${count} ${count === 1 ? 'game' : 'games'}`;
}
