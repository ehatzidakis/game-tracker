import { Injectable, signal } from '@angular/core';
import { remember, remembered } from '../../core/remembered';

/** What Search looks for: every main kind at once, or one alone. */
export type SearchKind =
  | 'all'
  | 'games'
  | 'events'
  | 'companies'
  | 'franchises'
  | 'series'
  | 'platforms'
  | 'characters'
  | 'engines';

type KindOption = { kind: SearchKind; label: string; placeholder: string };

/** The segmented control under the search field, in this order. */
export const SEARCH_KINDS: readonly KindOption[] = [
  { kind: 'all', label: 'All', placeholder: 'Search for anything' },
  { kind: 'games', label: 'Games', placeholder: 'Games' },
  { kind: 'events', label: 'Events', placeholder: 'Events' },
  { kind: 'companies', label: 'Companies', placeholder: 'Companies' },
  { kind: 'franchises', label: 'Franchises', placeholder: 'Franchises' },
];

/** The kinds behind the More button beside the search field (searched only when picked). */
export const MORE_KINDS: readonly KindOption[] = [
  { kind: 'series', label: 'Series', placeholder: 'Series' },
  { kind: 'platforms', label: 'Platforms', placeholder: 'Platforms' },
  { kind: 'characters', label: 'Characters', placeholder: 'Characters' },
  { kind: 'engines', label: 'Engines', placeholder: 'Engines' },
];

/** How many of each main kind All shows before "See all". */
export const PREVIEW: Record<'games' | 'events' | 'companies' | 'franchises', number> = {
  games: 5,
  events: 4,
  companies: 4,
  franchises: 4,
};

/** Lists that come all at once from IGDB and show 30 at a time. */
export type ListKind =
  'companies' | 'franchises' | 'series' | 'platforms' | 'characters' | 'engines';

/** How many of each kind one page adds ("Show 30 more"). */
const PAGE = 30;
const FIRST: Record<ListKind, number> = {
  companies: PAGE,
  franchises: PAGE,
  series: PAGE,
  platforms: PAGE,
  characters: PAGE,
  engines: PAGE,
};

/**
 * Cache times for Search's queries: fresh for 5 minutes, kept for as long as the app is open, so
 * Back from a result finds every page loaded (TanStack would drop them 5 minutes after leaving).
 */
export const SEARCH_CACHE = { staleTime: 5 * 60_000, gcTime: Infinity } as const;

/** Where the kind is kept on this device. */
export const SEARCH_KIND_KEY = 'search-kind';

/**
 * What Search searches for. The kind is remembered on this device; what you typed lasts as long
 * as the app is open, so coming back from a result finds the same list (and its loaded pages).
 */
@Injectable({ providedIn: 'root' })
export class SearchState {
  private readonly termValue = signal('');
  readonly term = this.termValue.asReadonly();
  /** How many of each all-at-once list are showing; kept until the words change. */
  private readonly counts = signal<Record<ListKind, number>>(FIRST);

  private readonly kindValue = signal<SearchKind>(
    remembered(
      SEARCH_KIND_KEY,
      'all',
      [...SEARCH_KINDS, ...MORE_KINDS].map((k) => k.kind),
    ),
  );
  readonly kind = this.kindValue.asReadonly();

  setTerm(term: string): void {
    if (term.trim() !== this.termValue().trim()) this.counts.set(FIRST);
    this.termValue.set(term);
  }

  /** Another screen sent words to search (the Calendar's "Search all games for '…'"). */
  openWith(term: string): void {
    this.setTerm(term);
    this.setKind('games');
  }

  setKind(kind: SearchKind): void {
    this.kindValue.set(kind);
    remember(SEARCH_KIND_KEY, kind);
  }

  shown(kind: ListKind): number {
    return this.counts()[kind];
  }

  showMore(kind: ListKind): void {
    this.counts.update((c) => ({ ...c, [kind]: c[kind] + PAGE }));
  }
}
