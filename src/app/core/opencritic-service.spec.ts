import { TestBed } from '@angular/core/testing';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenCriticScore } from '../../../api/_lib/opencritic-match.js';
import { AuthService } from './auth.service';
import { OpenCriticService } from './opencritic';

const found = (topCriticScore: number | null): OpenCriticScore => ({
  status: 'found',
  url: null,
  tier: null,
  topCriticScore,
  percentRecommended: null,
  numReviews: 11,
  numTopCriticReviews: 11,
  manual: false,
  playerScore: null,
  playerCount: null,
});

describe('OpenCriticService', () => {
  let client: QueryClient;
  let service: OpenCriticService;
  let answer: OpenCriticScore;
  const libraryKey = ['opencritic-scores', '1,2'];

  beforeEach(() => {
    localStorage.removeItem('opencritic.scores.v1');
    localStorage.removeItem('opencritic.pages.v1');
    client = new QueryClient();
    TestBed.configureTestingModule({
      providers: [
        provideTanStackQuery(client),
        { provide: AuthService, useValue: { idToken: async () => 'token' } },
      ],
    });
    service = TestBed.inject(OpenCriticService);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(answer), { status: 200 }));
    // The Library asked before game 2 had been looked up: only game 1 has a score.
    client.setQueryData(libraryKey, { '1': 80 });
    localStorage.setItem('opencritic.scores.v1', JSON.stringify({ '1': 80 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('gives the Library’s covers a score found on a game page, at once and on this phone', async () => {
    answer = found(79);
    await service.score(2);
    expect(client.getQueryData(libraryKey)).toEqual({ '1': 80, '2': 79 });
    expect(service.cachedScores()).toEqual({ '1': 80, '2': 79 });
  });

  it('takes the ring off a cover when the game turns out to have no score', async () => {
    answer = { status: 'none' };
    await service.score(1);
    expect(client.getQueryData(libraryKey)).toEqual({});
    answer = found(null);
    client.setQueryData(libraryKey, { '1': 80 });
    await service.score(1);
    expect(client.getQueryData(libraryKey)).toEqual({});
  });

  it('leaves the covers alone when OpenCritic couldn’t be asked', async () => {
    answer = { status: 'later', limit: true, retryAt: null };
    await service.score(1);
    expect(client.getQueryData(libraryKey)).toEqual({ '1': 80 });
  });
});
