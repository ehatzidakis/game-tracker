import { TestBed } from '@angular/core/testing';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AddLookupsService,
  lookupsFor,
  SYNC_AGAIN_MS,
  SYNC_WAIT_MS,
  syncDelay,
  type AddedGame,
} from './add-lookups';
import { OpenCriticService } from './opencritic';
import { PsPriceService } from './ps-price';
import { PsnService } from './psn.service';

const PS5 = 167;
const SWITCH = 130;
const game = (extra: Partial<AddedGame> = {}): AddedGame => ({
  igdbId: 1,
  platforms: [PS5],
  status: 'backlog',
  ...extra,
});

describe('lookupsFor', () => {
  it('looks up a PlayStation game’s score and price, and syncs it with an account linked', () => {
    expect(lookupsFor(game(), { psnLinked: true })).toEqual({
      openCritic: true,
      price: true,
      sync: true,
    });
  });

  it('gives a game on no PlayStation only its score', () => {
    expect(lookupsFor(game({ platforms: [SWITCH] }), { psnLinked: true })).toEqual({
      openCritic: true,
      price: false,
      sync: false,
    });
  });

  it('syncs nothing without an account, for the Wishlist, or for a game PlayStation just synced', () => {
    expect(lookupsFor(game(), { psnLinked: false }).sync).toBe(false);
    expect(lookupsFor(game({ status: 'wishlist' }), { psnLinked: true })).toMatchObject({
      price: true,
      sync: false,
    });
    expect(lookupsFor(game(), { psnLinked: true, synced: true }).sync).toBe(false);
  });
});

describe('syncDelay', () => {
  it('waits a moment, or until a minute after the last sync that worked', () => {
    expect(syncDelay(1_000_000, null)).toBe(SYNC_WAIT_MS);
    expect(syncDelay(1_000_000, { at: 1_000_000 - 10_000, ok: true })).toBe(SYNC_AGAIN_MS - 10_000);
    expect(syncDelay(1_000_000, { at: 1_000_000 - 10_000, ok: false })).toBe(SYNC_WAIT_MS);
    expect(syncDelay(1_000_000, { at: 0, ok: true })).toBe(SYNC_WAIT_MS);
  });
});

describe('AddLookupsService', () => {
  let client: QueryClient;
  let service: AddLookupsService;
  const score = vi.fn();
  const price = vi.fn();
  const syncNow = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    score.mockReset().mockResolvedValue({ status: 'found', topCriticScore: 80 });
    price.mockReset().mockResolvedValue({ editions: [] });
    syncNow.mockReset().mockResolvedValue({ at: 0, ok: true });
    client = new QueryClient();
    TestBed.configureTestingModule({
      providers: [
        provideTanStackQuery(client),
        { provide: OpenCriticService, useValue: { score } },
        { provide: PsPriceService, useValue: { price } },
        { provide: PsnService, useValue: { syncNow } },
      ],
    });
    service = TestBed.inject(AddLookupsService);
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('asks for the score and price into the game page’s queries', async () => {
    service.run(game(), { psnLinked: false });
    // Only the answers: all the timers would also clear the unwatched queries.
    await vi.advanceTimersByTimeAsync(0);
    expect(score).toHaveBeenCalledWith(1);
    expect(price).toHaveBeenCalledWith(1);
    expect(client.getQueryData(['opencritic', 1])).toMatchObject({ topCriticScore: 80 });
    expect(client.getQueryData(['ps-price', 1])).toEqual({ editions: [] });
    expect(syncNow).not.toHaveBeenCalled();
  });

  it('doesn’t ask again for what the game page already has', async () => {
    client.setQueryData(['opencritic', 1], { status: 'found', topCriticScore: 70 });
    client.setQueryData(['ps-price', 1], { editions: [] });
    service.run(game(), { psnLinked: false });
    await vi.runAllTimersAsync();
    expect(score).not.toHaveBeenCalled();
    expect(price).not.toHaveBeenCalled();
  });

  it('runs one sync for games added in a row', async () => {
    service.run(game({ igdbId: 1 }), { psnLinked: true });
    await vi.advanceTimersByTimeAsync(SYNC_WAIT_MS - 1);
    service.run(game({ igdbId: 2 }), { psnLinked: true });
    await vi.advanceTimersByTimeAsync(SYNC_WAIT_MS - 1);
    expect(syncNow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(syncNow).toHaveBeenCalledTimes(1);
  });

  it('only logs a sync that fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    syncNow.mockRejectedValue(new Error('PlayStation didn’t answer'));
    service.run(game(), { psnLinked: true });
    await vi.runAllTimersAsync();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
