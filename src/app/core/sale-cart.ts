import { computed, inject, Injectable, linkedSignal, signal, untracked } from '@angular/core';
import type { TrackedGame } from '../../../api/_lib/models.js';
import { AuthService } from './auth.service';
import { type CardSale, saleEditionName } from './ps-price';

/** A game in the cart, at the price its card shows. */
export interface CartRow {
  game: TrackedGame;
  sale: CardSale;
  /** "Deluxe Edition", when the store sells more than one. */
  edition: string | null;
}

/** What the picked games cost together, in cents. */
export interface Cart {
  rows: CartRow[];
  /** At full price. */
  base: number;
  total: number;
  saved: number;
}

/** The Wishlist's games on sale now, as the Library shows them. */
export interface CartSource {
  games: readonly TrackedGame[];
  sales: Record<string, CardSale>;
}

/** The picks that have a price now, the soonest sale to end first (no end last). */
export function cartOf(picked: ReadonlySet<number>, source: CartSource | null): Cart {
  const rows: CartRow[] = [];
  for (const game of source?.games ?? []) {
    const sale = picked.has(game.igdbId) ? source?.sales[game.igdbId] : undefined;
    if (sale) rows.push({ game, sale, edition: saleEditionName(sale, game.name) });
  }
  const end = (row: CartRow) => row.sale.endsAt ?? Number.MAX_SAFE_INTEGER;
  rows.sort((a, b) => end(a) - end(b) || a.game.name.localeCompare(b.game.name));
  const base = rows.reduce((sum, row) => sum + row.sale.base, 0);
  const total = rows.reduce((sum, row) => sum + row.sale.cents, 0);
  return { rows, base, total, saved: base - total };
}

const keyFor = (uid: string) => `sale-cart.${uid}`;

function readPicks(uid: string | null): ReadonlySet<number> {
  if (!uid) return new Set();
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(keyFor(uid)) ?? '[]');
    const valid = Array.isArray(ids) && ids.every((id) => typeof id === 'number');
    return new Set(valid ? (ids as number[]) : []);
  } catch {
    return new Set();
  }
}

/**
 * The Wishlist's cart: games on sale you picked, to see what they'd cost together. The Library
 * hands over its sales while On sale is on; the bar and the cart itself are in the app frame
 * (shared/cart-bar.ts, shared/cart-sheet.ts). Picks are kept on this device, per account.
 */
@Injectable({ providedIn: 'root' })
export class SaleCartService {
  private readonly auth = inject(AuthService);
  private readonly uid = computed(() => this.auth.user()?.uid ?? null);
  private readonly picks = linkedSignal(() => readPicks(this.uid()));
  private readonly source = signal<CartSource | null>(null);
  private readonly selectingNow = signal(false);
  private readonly openNow = signal(false);

  /** Every pick, those without a price at the moment too. */
  readonly picked = this.picks.asReadonly();
  readonly cart = computed(() => cartOf(this.picks(), this.source()));
  /** Tapping a cover picks it instead of opening the game. */
  readonly selecting = this.selectingNow.asReadonly();
  /** The cart itself is open. */
  readonly open = this.openNow.asReadonly();
  readonly barShown = computed(
    () => this.source() !== null && (this.selecting() || this.cart().rows.length > 0),
  );

  /** What's on sale now; null while On sale is off, which ends selecting. */
  setSource(source: CartSource | null): void {
    this.source.set(source);
    if (!source) this.selectingNow.set(false);
    this.closeIfEmpty();
  }

  toggleSelecting(): void {
    this.selectingNow.update((on) => !on);
  }

  toggle(id: number): void {
    const next = new Set(untracked(this.picks));
    if (!next.delete(id)) next.add(id);
    this.keep(next);
  }

  clear(): void {
    this.keep(new Set());
  }

  /** The store says these aren't on sale any more. */
  forget(ids: Iterable<number>): void {
    const gone = new Set(ids);
    this.filter((id) => !gone.has(id));
  }

  /** Drops the picks that aren't among these (the Wishlist's games). */
  keepOnly(ids: ReadonlySet<number>): void {
    this.filter((id) => ids.has(id));
  }

  setOpen(open: boolean): void {
    this.openNow.set(open);
    this.closeIfEmpty();
  }

  private filter(stays: (id: number) => boolean): void {
    const now = untracked(this.picks);
    const next = new Set([...now].filter(stays));
    if (next.size < now.size) this.keep(next);
  }

  private keep(picks: ReadonlySet<number>): void {
    this.picks.set(picks);
    const uid = untracked(this.uid);
    try {
      if (uid) localStorage.setItem(keyFor(uid), JSON.stringify([...picks]));
    } catch {
      // Storage blocked: kept until the app closes.
    }
    this.closeIfEmpty();
  }

  /** An empty cart closes at once, so the next pick doesn't bring it back up. */
  private closeIfEmpty(): void {
    if (!untracked(this.cart).rows.length) this.openNow.set(false);
  }
}
