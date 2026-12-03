/** One kind's search as All sees it. */
export interface KindStatus {
  pending: boolean;
  error: boolean;
  found: number;
}

/**
 * What All says when it has no rows to show: still searching, the search failed (any kind
 * failing means "nothing found" might not be true), or nothing found. Null once anything is found.
 */
export function allStatus(kinds: readonly KindStatus[]): 'searching' | 'failed' | 'nothing' | null {
  if (kinds.some((k) => k.found > 0)) return null;
  if (kinds.some((k) => k.pending)) return 'searching';
  return kinds.some((k) => k.error) ? 'failed' : 'nothing';
}

/**
 * The Show 30 more footer. Offline, TanStack pauses the request rather than failing it, which
 * would leave the button doing nothing: that counts as failed too.
 */
export function moreStatus(query: {
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
}): 'ready' | 'loading' | 'failed' {
  if (query.isFetchNextPageError || query.fetchStatus === 'paused') return 'failed';
  return query.isFetchingNextPage ? 'loading' : 'ready';
}
