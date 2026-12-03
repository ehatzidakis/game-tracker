import { moreStatus } from './search-status';

describe('the Show 30 more footer', () => {
  const q = (over: Partial<Parameters<typeof moreStatus>[0]> = {}) => ({
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchStatus: 'idle' as const,
    ...over,
  });

  it('offers more, loads, or says it failed', () => {
    expect(moreStatus(q())).toBe('ready');
    expect(moreStatus(q({ isFetchingNextPage: true, fetchStatus: 'fetching' }))).toBe('loading');
    expect(moreStatus(q({ isFetchNextPageError: true }))).toBe('failed');
  });

  it('says it failed when the phone is offline and the request is waiting', () => {
    expect(moreStatus(q({ fetchStatus: 'paused' }))).toBe('failed');
  });
});
