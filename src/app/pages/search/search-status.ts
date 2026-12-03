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
