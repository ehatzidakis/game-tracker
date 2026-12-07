import { statusLabel, type Status } from '../../../../api/_lib/models.js';

/** The four game tabs, plus the gaming events in your calendar. */
export type LibraryTab = Status | 'events';

/** Today's order, for anyone who never changed it (Settings → Library → Tab order). */
export const DEFAULT_TAB_ORDER: readonly LibraryTab[] = [
  'completed',
  'wishlist',
  'backlog',
  'shelved',
  'events',
];

/**
 * Your saved order, repaired: unknown and repeated tabs are dropped, and a missing one goes back
 * right after the tab it follows by default (first, if none of those are there). So a new tab or
 * a bad value never hides one.
 */
export function tabOrder(saved: unknown): LibraryTab[] {
  if (!Array.isArray(saved)) return [...DEFAULT_TAB_ORDER];
  const order: LibraryTab[] = [];
  for (const tab of saved) {
    if (DEFAULT_TAB_ORDER.includes(tab) && !order.includes(tab)) order.push(tab);
  }
  DEFAULT_TAB_ORDER.forEach((tab, i) => {
    if (order.includes(tab)) return;
    let at = 0;
    for (let j = i - 1; j >= 0 && !at; j--) at = order.indexOf(DEFAULT_TAB_ORDER[j]) + 1;
    order.splice(at, 0, tab);
  });
  return order;
}

/** The order with the tab at `from` moved to `to`. */
export function moveTab(order: readonly LibraryTab[], from: number, to: number): LibraryTab[] {
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Where a row dragged `dy` pixels from its place lands, never past either end. */
export function dropIndex(from: number, dy: number, rowHeight: number, count: number): number {
  return Math.min(count - 1, Math.max(0, from + Math.round(dy / rowHeight)));
}

export function tabLabel(tab: LibraryTab): string {
  return tab === 'events' ? 'Events' : statusLabel(tab);
}

/**
 * The tab you're on, kept while the app is open (so coming back from a game keeps it). Null
 * when the app opens, and after you change the order: the Library opens on your first tab.
 */
let remembered: LibraryTab | null = null;

export function rememberLibraryTab(tab: LibraryTab): void {
  remembered = tab;
}

export function rememberedLibraryTab(): LibraryTab | null {
  return remembered;
}

export function forgetLibraryTab(): void {
  remembered = null;
}

export function openingTab(chosen: LibraryTab | null, order: readonly LibraryTab[]): LibraryTab {
  return chosen ?? order[0];
}
