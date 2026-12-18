import { inject, Injectable } from '@angular/core';
import type { EditionView, PsPriceView } from '../../../api/_lib/models.js';
import { shortEditionName, type StoreOffer } from '../../../api/_lib/ps-store.js';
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
      discount: offer.discount,
      plus: 'on',
      plusPrice: null,
    };
  }
  // A non-member with a Plus price sees the everyone price and the Plus one; the struck full price
  // is left out (the panel has it) so the header stays short.
  return {
    now: euros(everyone.final),
    was: offer ? null : wasOf(everyone),
    discount: everyone.discount,
    plus: offer ? 'greyed' : null,
    plusPrice: offer ? euros(offer.final) : null,
  };
}

/** One line for each sale on now: "-35% with PS Plus · ends 31 Dec". */
export function saleLines(view: ShownEdition | null | undefined): SaleLine[] {
  const current = view?.current;
  if (!current) return [];
  const line = (offer: StoreOffer | null, plus: boolean): SaleLine | null =>
    offer?.discount
      ? {
          text: `${offer.discount}${plus ? ' with PS Plus' : ''}${offer.endsAt ? ` · ends ${END.format(offer.endsAt)}` : ''}`,
          plus,
        }
      : null;
  return [line(current.price, false), line(current.plusPrice, true)].filter((l) => l !== null);
}

/** The recorded changes, newest first, then the store's launch price. */
export function historyRows(view: ShownEdition | null | undefined): HistoryRow[] {
  if (!view) return [];
  const rows: HistoryRow[] = view.history.map((p) => ({
    key: String(p.at),
    label: DAY.format(p.at),
    price: p.final === null ? 'Not for sale' : euros(p.final),
    plusPrice: p.plusFinal === null ? null : euros(p.plusFinal),
  }));
  const launch = view.current?.launch;
  if (launch) {
    rows.push({
      key: 'launch',
      label: `Launch · ${MONTH.format(launch.at)}`,
      price: euros(launch.price),
      plusPrice: null,
    });
  }
  return rows;
}

/** One row of the edition list in the price panel. */
export interface EditionRow {
  productId: string;
  /** shortEditionName, or the store name minus platform tags when two rows would read the same. */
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
  const short = priced.map((e) => shortEditionName(e.current!.edition, gameName));
  return priced.map((e, i) => {
    const current = e.current!;
    const twin = short.some((s, j) => j !== i && s === short[i]);
    return {
      productId: e.productId,
      name: twin ? shortEditionName(current.edition, '') : short[i],
      price: current.free ? 'Free' : euros(current.price!.final),
      discount: current.free ? null : current.price!.discount,
      plusPrice: current.plusPrice ? euros(current.plusPrice.final) : null,
      picked: e.productId === pickedId,
    };
  });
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
}
