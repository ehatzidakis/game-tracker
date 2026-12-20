import { statusLabel, type TrackedGame } from '../../../../api/_lib/models.js';
import { countdown, today as todayNow } from '../../core/dates';
import type { CardSale } from '../../core/ps-price';

/**
 * What a Library card says besides the name: under it, or on the cover's foot without names.
 * Sold isn't here: it's a badge on the cover, right above the playtime.
 */
export interface CardMeta {
  /** The countdown or release date, "Playing", or its list while searching. (DLC: its copy icon.) */
  text: string | null;
  /** The text in the accent: the next release, or a game you're playing. */
  accent: boolean;
  /** A cancelled Wishlist game: its cover greyed, like on the company and series pages. */
  dim: boolean;
  /** With the On sale filter on: the price and how much off, in place of everything else. */
  sale?: CardSale;
}

export interface CardMetaOptions {
  /** Searching lists every tab's games together, so each says which list it's in. */
  searching: boolean;
  /** The next games to come out (all those on the earliest day). */
  nextIds: ReadonlySet<number>;
  today?: string;
}

/** Null when there's nothing to say, so no empty foot is drawn. */
export function cardMeta(game: TrackedGame, o: CardMetaOptions): CardMeta | null {
  const meta: CardMeta = { text: null, accent: false, dim: false };
  const next = o.nextIds.has(game.igdbId);
  if (o.searching) {
    meta.text = statusLabel(game.status);
  } else if (game.status === 'wishlist' && game.cancelled) {
    meta.text = 'Cancelled';
    meta.dim = true;
  } else if (game.status === 'wishlist') {
    meta.text = countdown(game, o.today ?? todayNow()) ?? (game.releaseLabel || null);
    meta.accent = next;
  } else if (game.status === 'backlog') {
    meta.text = game.playing ? 'Playing' : countdown(game, o.today ?? todayNow());
    meta.accent = !!game.playing || next;
  }
  return meta.text ? meta : null;
}

/**
 * Your rating, for the badge under the OpenCritic ring: only while the tab is sorted by it, so a
 * card carries it when it's what you're looking at. Not while searching, which isn't sorted.
 */
export function cardRating(
  game: TrackedGame,
  o: { searching: boolean; sort: string },
): number | null {
  return o.sort === 'rating' && !o.searching ? game.rating || null : null;
}
