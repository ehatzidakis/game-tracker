import { inject, Injectable } from '@angular/core';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { PsnSyncState, Status } from '../../../api/_lib/models.js';
import type { OpenCriticScore } from '../../../api/_lib/opencritic-match.js';
import { platformIgdbId } from '../../../api/_lib/platforms.js';
import { OpenCriticService } from './opencritic';
import { PsPriceService } from './ps-price';
import { PsnService } from './psn.service';

/** A game just added to a list, as the lookups need it. */
export interface AddedGame {
  igdbId: number;
  /** IGDB platform ids. */
  platforms: readonly number[];
  status: Status;
}

export interface AddLookupsContext {
  /** A PlayStation account is linked. */
  psnLinked: boolean;
  /** The game came in through the PlayStation import, which already synced it. */
  synced?: boolean;
}

/**
 * What runs when a game is added, so its details don't wait for the scheduled runs: its
 * OpenCritic score always; its PS Store price when it's on PS4 or PS5; and the PlayStation sync
 * (trophies, time played) for a PlayStation game you own, when an account is linked and the game
 * didn't come from PlayStation already. HowLongToBeat has no API (its times are typed in).
 */
export function lookupsFor(
  game: AddedGame,
  o: AddLookupsContext,
): { openCritic: boolean; price: boolean; sync: boolean } {
  const ps = [platformIgdbId('ps5'), platformIgdbId('ps4')];
  const onPlayStation = game.platforms.some((p) => ps.includes(p));
  return {
    openCritic: true,
    price: onPlayStation,
    sync: o.psnLinked && onPlayStation && game.status !== 'wishlist' && !o.synced,
  };
}

/** A moment, so games added one after another share one sync. */
export const SYNC_WAIT_MS = 5_000;
/** The server answers a sync within a minute of one that worked with that one's result. */
export const SYNC_AGAIN_MS = 61_000;

/** How long to wait before the sync: a moment, and past the minute after the last one that worked. */
export function syncDelay(now: number, last: PsnSyncState | null | undefined): number {
  const again = last?.ok ? last.at + SYNC_AGAIN_MS - now : 0;
  return Math.max(SYNC_WAIT_MS, again);
}

/**
 * Runs a newly added game's lookups (see `lookupsFor`) in the background. They share the game
 * page's queries, so one already asked isn't asked again; failures are only logged, the
 * scheduled runs catch up.
 */
@Injectable({ providedIn: 'root' })
export class AddLookupsService {
  private readonly queryClient = inject(QueryClient);
  private readonly openCritic = inject(OpenCriticService);
  private readonly prices = inject(PsPriceService);
  private readonly psn = inject(PsnService);
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  run(game: AddedGame, o: AddLookupsContext & { lastSync?: PsnSyncState | null }): void {
    const want = lookupsFor(game, o);
    const id = game.igdbId;
    if (want.openCritic) {
      void this.queryClient.prefetchQuery({
        queryKey: ['opencritic', id],
        queryFn: () => this.openCritic.score(id),
        // As on the game page: "can't ask right now" is asked again.
        staleTime: (query: { state: { data?: OpenCriticScore } }) =>
          query.state.data?.status === 'later' ? 0 : 6 * 60 * 60_000,
      });
    }
    if (want.price) {
      void this.queryClient.prefetchQuery({
        queryKey: ['ps-price', id],
        queryFn: () => this.prices.price(id),
        staleTime: 60 * 60_000,
      });
    }
    if (want.sync) this.syncSoon(syncDelay(Date.now(), o.lastSync));
  }

  /** One sync for games added in a row: a later add moves it on. */
  private syncSoon(delay: number): void {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.psn
        .syncNow()
        .catch((error: unknown) => console.error('Sync after adding failed', error));
    }, delay);
  }
}
