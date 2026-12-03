import { allStatus, moreStatus } from './search-status';

describe('where All stands', () => {
  const kinds = (over: Partial<{ pending: boolean; error: boolean; found: number }>[]) =>
    over.map((o) => ({ pending: false, error: false, found: 0, ...o }));

  it('says the search failed when nothing was found and any kind failed', () => {
    expect(allStatus(kinds([{ error: true }, {}, {}]))).toBe('failed');
  });

  it('is still searching while nothing was found and a kind is pending', () => {
    expect(allStatus(kinds([{ pending: true }, {}, {}]))).toBe('searching');
  });

  it('says nothing was found only when every kind answered with nothing', () => {
    expect(allStatus(kinds([{}, {}, {}]))).toBe('nothing');
  });

  it('says nothing over results, even if another kind failed', () => {
    expect(allStatus(kinds([{ error: true }, { found: 3 }, {}]))).toBeNull();
  });
});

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
