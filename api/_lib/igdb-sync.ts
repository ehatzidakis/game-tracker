// The IGDB fields copied onto each library game. Used when adding a game (in the app) and by the
// daily job (on the server), so both store exactly the same thing.
import type { ReleaseChange, ReleaseDateInfo, TrackedGame } from './models.js';
import { platformIgdbId, type PlatformKey } from './platforms.js';
import { pickRelease, toReleaseDateInfo, type IgdbReleaseDate } from './release.js';

export const SYNC_FIELDS = [
  'name',
  'slug',
  'cover.image_id',
  'genres.name',
  'involved_companies.company.name',
  'involved_companies.developer',
  'platforms',
  'release_dates.platform',
  'release_dates.date',
  'release_dates.date_format',
  'release_dates.release_region',
  'release_dates.human',
  'game_status',
  'websites.url',
  'websites.type.type',
].join(', ');

export interface IgdbSyncGame {
  id: number;
  name: string;
  slug?: string;
  cover?: { image_id: string };
  genres?: { name: string }[];
  involved_companies?: { company?: { name: string }; developer?: boolean }[];
  platforms?: (number | { id: number })[];
  release_dates?: IgdbReleaseDate[];
  /** 6 = cancelled. */
  game_status?: number;
  websites?: { url: string; type?: { type: string } }[];
}

export type SyncedFields = Pick<
  TrackedGame,
  | 'name'
  | 'slug'
  | 'coverId'
  | 'genres'
  | 'developer'
  | 'platforms'
  | 'releaseDate'
  | 'releasePrecision'
  | 'releaseLabel'
  | 'igdbSyncedAt'
  | 'cancelled'
  | 'psStoreUrl'
>;

/** The game's PlayStation Store page (an https link IGDB lists), or null when it has none. */
export function psStoreUrlOf(game: Pick<IgdbSyncGame, 'websites'>): string | null {
  return (
    game.websites?.find((w) => w.type?.type === 'Playstation' && w.url.startsWith('https://'))
      ?.url ?? null
  );
}

export function releaseDatesOf(game: IgdbSyncGame): ReleaseDateInfo[] {
  return (game.release_dates ?? []).map(toReleaseDateInfo);
}

export function syncedFields(
  game: IgdbSyncGame,
  myPlatform: PlatformKey,
  now = Date.now(),
): SyncedFields {
  const release = pickRelease(releaseDatesOf(game), platformIgdbId(myPlatform));
  return {
    name: game.name,
    slug: game.slug ?? null,
    coverId: game.cover?.image_id ?? null,
    genres: (game.genres ?? []).map((g) => g.name).slice(0, 4),
    developer: game.involved_companies?.find((c) => c.developer)?.company?.name ?? null,
    platforms: (game.platforms ?? []).map((p) => (typeof p === 'number' ? p : p.id)),
    releaseDate: release.date,
    releasePrecision: release.precision,
    releaseLabel: release.label,
    igdbSyncedAt: now,
    cancelled: game.game_status === CANCELLED,
    psStoreUrl: psStoreUrlOf(game),
  };
}

/** IGDB's game status for a game its makers cancelled. */
const CANCELLED = 6;

type Dated = Pick<TrackedGame, 'releaseDate' | 'releaseLabel'>;

/** True when IGDB's date for the game differs from the stored one. */
export function releaseMoved(game: Dated, synced: Dated): boolean {
  return synced.releaseDate !== game.releaseDate || synced.releaseLabel !== game.releaseLabel;
}

/** How many earlier dates a game keeps (the latest ones). */
const MAX_RELEASE_HISTORY = 12;

/**
 * What to write when IGDB's copy of a game changed: the synced fields, plus, when the release
 * date moved, the history with the date it had until now added. A game that had no date yet (TBA)
 * adds nothing: there was no announced date to remember.
 */
export function syncUpdate(
  game: Pick<TrackedGame, 'releaseDate' | 'releasePrecision' | 'releaseLabel' | 'releaseHistory'>,
  synced: SyncedFields,
  now = Date.now(),
): SyncedFields & { releaseHistory?: ReleaseChange[] } {
  if (!releaseMoved(game, synced) || !game.releaseDate) return synced;
  const before: ReleaseChange = {
    date: game.releaseDate,
    precision: game.releasePrecision,
    label: game.releaseLabel,
    changedAt: now,
  };
  return {
    ...synced,
    releaseHistory: [...(game.releaseHistory ?? []), before].slice(-MAX_RELEASE_HISTORY),
  };
}

/**
 * True when IGDB's copy differs from the stored one: name, cover, date, cancelled or not, or its
 * PlayStation Store page (a game stored before it was copied counts as having none).
 */
export function syncChanged(
  game: Pick<
    TrackedGame,
    'name' | 'coverId' | 'releaseDate' | 'releaseLabel' | 'cancelled' | 'psStoreUrl'
  >,
  synced: SyncedFields,
): boolean {
  return (
    synced.name !== game.name ||
    synced.coverId !== game.coverId ||
    releaseMoved(game, synced) ||
    !!game.cancelled !== !!synced.cancelled ||
    (game.psStoreUrl ?? null) !== synced.psStoreUrl
  );
}

/** A Wishlist game IGDB now says was cancelled: its owner is told once. */
export function newlyCancelled(
  game: Pick<TrackedGame, 'status' | 'cancelled'>,
  synced: Pick<SyncedFields, 'cancelled'>,
): boolean {
  return game.status === 'wishlist' && !game.cancelled && !!synced.cancelled;
}

/**
 * Whether the daily refresh sends "New date for …": the date moved and the game isn't cancelled
 * (a cancelled game never comes out; on the day it's cancelled, only that is said).
 */
export function announceNewDate(
  game: Pick<TrackedGame, 'releaseDate' | 'releaseLabel' | 'cancelled'>,
  synced: Pick<SyncedFields, 'releaseDate' | 'releaseLabel' | 'cancelled'>,
): boolean {
  return releaseMoved(game, synced) && !synced.cancelled;
}

/** The notification for a cancelled Wishlist game, opening its page. */
export function cancelledNotice(game: Pick<TrackedGame, 'igdbId' | 'name'>): {
  title: string;
  body: string;
  url: string;
  tag: string;
} {
  return {
    title: `${game.name} was cancelled`,
    body: 'It’s moved to the bottom of your Wishlist, under Cancelled.',
    url: `/game/${game.igdbId}`,
    tag: `cancelled-${game.igdbId}`,
  };
}
