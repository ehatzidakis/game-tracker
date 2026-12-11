/**
 * The navigation stays on the same page: only the query or the fragment changes (an event page's
 * tab, say). The page keeps its scroll position then, instead of starting at the top.
 */
export function samePage(from: string, to: string): boolean {
  const path = (url: string) => url.split(/[?#]/)[0];
  return path(from) === path(to);
}
