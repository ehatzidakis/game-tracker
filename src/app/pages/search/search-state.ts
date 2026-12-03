import { Injectable, signal } from '@angular/core';
import { remember, remembered } from '../../core/remembered';

/** What Search looks for: every main kind at once, or one alone. */
export type SearchKind = 'all' | 'games' | 'events' | 'companies';

/** The segmented control under the search field, in this order. */
export const SEARCH_KINDS: readonly { kind: SearchKind; label: string; placeholder: string }[] = [
  { kind: 'all', label: 'All', placeholder: 'Games, events and companies' },
  { kind: 'games', label: 'Games', placeholder: 'Games' },
  { kind: 'events', label: 'Events', placeholder: 'Events' },
  { kind: 'companies', label: 'Companies', placeholder: 'Companies' },
];

/** How many of each kind All shows before "See all". */
export const PREVIEW: Record<Exclude<SearchKind, 'all'>, number> = {
  games: 5,
  events: 4,
  companies: 4,
};

/** How many of each kind one page adds ("Show 30 more"). */
const PAGE = 30;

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
  /** Companies come all at once and show 30 at a time; kept until the words change. */
  private readonly companyCount = signal(PAGE);
  readonly companyShown = this.companyCount.asReadonly();

  setTerm(term: string): void {
    if (term.trim() !== this.termValue().trim()) this.companyCount.set(PAGE);
    this.termValue.set(term);
  }

  /** Another screen sent words to search (the Calendar's "Search all games for '…'"). */
  openWith(term: string): void {
    this.setTerm(term);
    this.setKind('games');
  }

  showMoreCompanies(): void {
    this.companyCount.update((n) => n + PAGE);
  }
  private readonly kindValue = signal<SearchKind>(
    remembered(
      SEARCH_KIND_KEY,
      'all',
      SEARCH_KINDS.map((k) => k.kind),
    ),
  );
  readonly kind = this.kindValue.asReadonly();

  setKind(kind: SearchKind): void {
    this.kindValue.set(kind);
    remember(SEARCH_KIND_KEY, kind);
  }
}
