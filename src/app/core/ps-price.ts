import { inject, Injectable } from '@angular/core';
import type { EditionView, PricePoint, PsPriceView } from '../../../api/_lib/models.js';
import type { SaleOffers } from '../../../api/_lib/ps-price-record.js';
import {
  editionLabel,
  normaliseStoreName,
  percentOff,
  type StoreOffer,
} from '../../../api/_lib/ps-store.js';
import { AuthService } from './auth.service';

/** The one edition the header, sale lines and history are about. */
type ShownEdition = Pick<EditionView, 'current' | 'history'>;

/** What the header shows beside the store button. */
export interface PriceTag {
  /** The price you'd pay, or "Free". */
  now: string;
  /** The full price, struck through, during a sale. */
  was: string | null;
  discount: string | null;
  /** PS Plus: 'on' is the price you'd pay, 'greyed' one you can't get (no membership). */
  plus: 'on' | 'greyed' | null;
  /** The Plus price shown after the everyone price, for a non-member. */
  plusPrice: string | null;
}

/** One line of the price history. */
/** A sale line in the price panel; `plus` marks the PS Plus one (greyed for non-members). */
export interface SaleLine {
  text: string;
  plus: boolean;
}

export interface HistoryRow {
  key: string;
  /** "18 Dec 2026", or "Launch · Feb 2022". */
  label: string;
  /** The sale percentage of `price`, e.g. "-40%". */
  discount: string | null;
  price: string;
  /** The PS Plus price, when it was lower. */
  plusPrice: string | null;
}

/** Cents as "€59.99" (written as an escape so a mis-saved file fails its test). */
export function euros(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const END = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** The sale percentage, "-40%": the store's label, worked out when the store left it empty. */
function labelOf(offer: StoreOffer): string | null {
  return offer.final < offer.base ? offer.discount || percentOff(offer.base, offer.final) : null;
}

/** What a game costs beside its store button; null when there's no price to show. */
export function priceTag(view: ShownEdition | null | undefined, plus?: boolean): PriceTag | null {
  const current = view?.current;
  if (!current) return null;
  if (current.free) return { now: 'Free', was: null, discount: null, plus: null, plusPrice: null };
  const everyone = current.price;
  if (!everyone) return null;
  const offer = current.plusPrice;
  const wasOf = (o: StoreOffer) => (o.final < o.base ? euros(o.base) : null);
  // Unknown membership counts as a member.
  if (offer && plus !== false) {
    return {
      now: euros(offer.final),
      was: wasOf(offer),
      discount: labelOf(offer),
      plus: 'on',
      plusPrice: null,
    };
  }
  // A non-member with a Plus price sees the everyone price and the Plus one; the struck full price
  // is left out (the panel has it) so the header stays short.
  return {
    now: euros(everyone.final),
    was: offer ? null : wasOf(everyone),
    discount: labelOf(everyone),
    plus: offer ? 'greyed' : null,
    plusPrice: offer ? euros(offer.final) : null,
  };
}

/** One line for each sale on now: "-35% with PS Plus · ends 31 Dec". */
export function saleLines(view: ShownEdition | null | undefined): SaleLine[] {
  const current = view?.current;
  if (!current) return [];
  const line = (offer: StoreOffer | null, plus: boolean): SaleLine | null => {
    const label = offer ? labelOf(offer) : null;
    if (!offer || !label) return null;
    const ends = offer.endsAt ? ` · ends ${END.format(offer.endsAt)}` : '';
    return { text: `${label}${plus ? ' with PS Plus' : ''}${ends}`, plus };
  };
  return [line(current.price, false), line(current.plusPrice, true)].filter((l) => l !== null);
}

/** The recorded changes, newest first, then the store's launch price. */
export function historyRows(view: ShownEdition | null | undefined): HistoryRow[] {
  if (!view) return [];
  const now = view.current?.price;
  // Points saved before the full price was kept: the newest one is today's price, so use today's.
  const baseOf = (p: PricePoint, i: number) =>
    p.base ?? (i === 0 && now && p.final === now.final ? now.base : null);
  const rows: HistoryRow[] = view.history.map((p, i) => {
    const base = baseOf(p, i);
    return {
      key: String(p.at),
      label: DAY.format(p.at),
      discount: base !== null && p.final !== null ? percentOff(base, p.final) : null,
      price: p.free ? 'Free' : p.final === null ? 'Not for sale' : euros(p.final),
      plusPrice: p.plusFinal === null ? null : euros(p.plusFinal),
    };
  });
  const launch = view.current?.launch;
  if (launch) {
    rows.push({
      key: 'launch',
      label: `Launch · ${MONTH.format(launch.at)}`,
      discount: null,
      price: euros(launch.price),
      plusPrice: null,
    });
  }
  return rows;
}

/** One row of the edition list in the price panel. */
export interface EditionRow {
  productId: string;
  /** editionLabel, or the store name as written when two rows would read the same. */
  name: string;
  /** "€59.99", or "Free". */
  price: string;
  discount: string | null;
  /** The PS Plus price when lower, e.g. "€38.99". */
  plusPrice: string | null;
  picked: boolean;
}

/** One row per edition with a current price, in the store's order; [] when fewer than two. */
export function editionRows(
  view: PsPriceView | null | undefined,
  pickedId: string | null,
  gameName: string,
): EditionRow[] {
  const priced = (view?.editions ?? []).filter(
    (e) => e.current && (e.current.free || e.current.price),
  );
  if (priced.length < 2) return [];
  const short = priced.map((e) => editionLabel(e.current!, gameName));
  return priced.map((e, i) => {
    const current = e.current!;
    const twin = short.some((s, j) => j !== i && s === short[i]);
    return {
      productId: e.productId,
      name: twin ? current.edition : short[i],
      price: current.free ? 'Free' : euros(current.price!.final),
      discount: current.free ? null : labelOf(current.price!),
      plusPrice: current.plusPrice ? euros(current.plusPrice.final) : null,
      picked: e.productId === pickedId,
    };
  });
}

/** A Library card's sale, for the On sale filter: the price you'd pay, and how much off it is. */
export interface CardSale {
  /** "€29.99" */
  now: string;
  /** "-50%" */
  discount: string;
  /** The price in cents, for sorting by price. */
  cents: number;
  /** The full price in cents. */
  base: number;
  /** Percent off, 0–100, for sorting by the biggest sale. */
  percent: number;
  /** The PS Plus price: what a member pays. */
  plus: boolean;
  /** When the sale ends, "Until 9 Jan"; null when the store gives no end. */
  until: string | null;
  /** The same end in milliseconds, for putting the soonest first. */
  endsAt: number | null;
  /** The edition the price is for, when the store sells more than one (see saleEditionName). */
  edition: SaleOffers['edition'] | null;
}

/**
 * A game's sale as you'd get it: members (and accounts not known to lack PS Plus) the PS Plus
 * price when there is one on sale, else what everyone pays; non-members only what everyone pays.
 * Null when it isn't on sale for you.
 */
export function cardSale(sale: SaleOffers | null | undefined, plus?: boolean): CardSale | null {
  if (!sale) return null;
  const offer = (plus !== false && sale.plusPrice) || sale.price;
  if (!offer || offer.final >= offer.base || offer.base <= 0) return null;
  const discount = labelOf(offer) ?? percentOff(offer.base, offer.final)!;
  // Sorted by the store's own label (what the card shows), worked out only when it has no number.
  const labelled = /(\d+)\s*%/.exec(discount);
  return {
    now: euros(offer.final),
    discount,
    cents: offer.final,
    base: offer.base,
    percent: labelled ? Number(labelled[1]) : Math.round((1 - offer.final / offer.base) * 100),
    plus: offer === sale.plusPrice,
    until: offer.endsAt ? `Until ${END.format(offer.endsAt)}` : null,
    endsAt: offer.endsAt,
    edition: sale.edition ?? null,
  };
}

/** The sale's edition as the game page's list names it; null when that's just the game's name. */
export function saleEditionName(sale: Pick<CardSale, 'edition'>, gameName: string): string | null {
  if (!sale.edition) return null;
  const label = editionLabel(sale.edition, gameName);
  return normaliseStoreName(label) === normaliseStoreName(gameName) ? null : label;
}

/** A game for the On sale filter: its IGDB id and your edition pick. */
export interface SaleGame {
  id: number;
  edition?: string | null;
}

/** The game's Greek PS Store price and history, from our server (which reads the store). */
@Injectable({ providedIn: 'root' })
export class PsPriceService {
  private readonly auth = inject(AuthService);

  async price(igdbId: number): Promise<PsPriceView> {
    const res = await fetch(`/api/psn?game=${Math.trunc(igdbId)}`, {
      headers: { Authorization: `Bearer ${await this.auth.idToken()}` },
    });
    if (!res.ok) throw new Error(`PS Store price request failed (${res.status})`);
    return (await res.json()) as PsPriceView;
  }

  /**
   * The games on sale now among these (each with your edition pick), by IGDB id, from what our
   * server has stored. Games not on sale (or not on the PS Store) aren't in it.
   */
  sales(games: readonly SaleGame[], plus?: boolean): Promise<Record<string, SaleOffers>> {
    return this.postSales<SaleOffers>({ sales: games, plus });
  }

  /**
   * The same for one batch of up to 20 games, after our server has asked the store again about
   * each whose price wasn't checked yet today: the Wishlist's sale check. Null is a game the store
   * shows not to be on sale; one missing has no price we could read.
   */
  checkSales(
    games: readonly SaleGame[],
    plus?: boolean,
  ): Promise<Record<string, SaleOffers | null>> {
    return this.postSales({ sales: games, check: true, plus });
  }

  private async postSales<T = SaleOffers | null>(body: object): Promise<Record<string, T>> {
    const res = await fetch('/api/psn', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await this.auth.idToken()}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`PS Store sales request failed (${res.status})`);
    return ((await res.json()) as { sales: Record<string, T> }).sales;
  }
}
