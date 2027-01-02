import { Injectable, signal } from '@angular/core';

/** What Search looks for: one kind at a time, Games first. */
export type SearchKind =
  | 'games'
  | 'events'
  | 'companies'
  | 'franchises'
  | 'series'
  | 'platforms'
  | 'characters'
  | 'engines'
  | 'genres'
  | 'themes'
  | 'keywords';

type KindOption = { kind: SearchKind; label: string; placeholder: string };

/** The row of kinds under the search field, in this order. */
export const SEARCH_KINDS: readonly KindOption[] = [
  { kind: 'games', label: 'Games', placeholder: 'Games' },
  { kind: 'events', label: 'Events', placeholder: 'Events' },
  { kind: 'companies', label: 'Companies', placeholder: 'Companies' },
  { kind: 'franchises', label: 'Franchises', placeholder: 'Franchises' },
  { kind: 'series', label: 'Series', placeholder: 'Series' },
  { kind: 'platforms', label: 'Platforms', placeholder: 'Platforms' },
  { kind: 'characters', label: 'Characters', placeholder: 'Characters' },
  { kind: 'engines', label: 'Engines', placeholder: 'Engines' },
  { kind: 'genres', label: 'Genres', placeholder: 'Genres' },
  { kind: 'themes', label: 'Themes', placeholder: 'Themes' },
  { kind: 'keywords', label: 'Keywords', placeholder: 'Keywords' },
];

/** Lists that come all at once (from IGDB, or filtered here) and show 30 at a time. */
export type ListKind = Exclude<SearchKind, 'games' | 'events'>;

/** How many of each kind one page adds ("Show 30 more"). */
const PAGE = 30;
const FIRST: Record<ListKind, number> = {
  companies: PAGE,
  franchises: PAGE,
  series: PAGE,
  platforms: PAGE,
  characters: PAGE,
  engines: PAGE,
  genres: PAGE,
  themes: PAGE,
  keywords: PAGE,
};

/**
 * Cache times for Search's queries: fresh for 5 minutes, kept for as long as the app is open, so
 * Back from a result finds every page loaded (TanStack would drop them 5 minutes after leaving).
 */
export const SEARCH_CACHE = { staleTime: 5 * 60_000, gcTime: Infinity } as const;

/**
 * Where the kind used to be kept on this device (until 2026-12-20: Search now opens on Games
 * every time); cleared when the app opens.
 */
export const SEARCH_KIND_KEY = 'search-kind';

/**
 * What Search searches for. It opens on Games every time, except Back from one of its results,
 * which finds the same list (and its loaded pages); what you typed lasts as long as the app is open.
 */
@Injectable({ providedIn: 'root' })
export class SearchState {
  private readonly termValue = signal('');
  readonly term = this.termValue.asReadonly();
  /** How many of each all-at-once list are showing; kept until the words change. */
  private readonly counts = signal<Record<ListKind, number>>(FIRST);

  private readonly kindValue = signal<SearchKind>('games');
  readonly kind = this.kindValue.asReadonly();

  private readonly activeValue = signal(false);
  /**
   * A search is under way: the kinds and Cancel show in the title's place, from tapping the field
   * until Cancel. Otherwise Search is at rest, on Games with nothing typed.
   */
  readonly active = this.activeValue.asReadonly();

  constructor() {
    localStorage.removeItem(SEARCH_KIND_KEY);
  }

  setTerm(term: string): void {
    if (term.trim() !== this.termValue().trim()) this.counts.set(FIRST);
    this.termValue.set(term);
  }

  /**
   * Search is opened: on Games, at rest unless there are words still typed. Back from one of its
   * results finds it as it was left.
   */
  open(back: boolean): void {
    if (back) return;
    this.setKind('games');
    this.activeValue.set(this.term() !== '');
  }

  /** The field was tapped. */
  begin(): void {
    this.activeValue.set(true);
  }

  /** Cancel: back to rest. */
  cancel(): void {
    this.setTerm('');
    this.setKind('games');
    this.activeValue.set(false);
  }

  /** Another screen sent words to search (the Calendar's "Search all games for '…'"). */
  openWith(term: string): void {
    this.setTerm(term);
    this.setKind('games');
    this.activeValue.set(true);
  }

  setKind(kind: SearchKind): void {
    this.kindValue.set(kind);
  }

  shown(kind: ListKind): number {
    return this.counts()[kind];
  }

  showMore(kind: ListKind): void {
    this.counts.update((c) => ({ ...c, [kind]: c[kind] + PAGE }));
  }
}
