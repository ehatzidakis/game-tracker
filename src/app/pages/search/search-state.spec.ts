import { TestBed } from '@angular/core/testing';
import { SEARCH_CACHE, SEARCH_KIND_KEY, SEARCH_KINDS, SearchState } from './search-state';

describe('what Search searches for', () => {
  const state = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(SearchState);
  };
  beforeEach(() => localStorage.removeItem(SEARCH_KIND_KEY));
  afterEach(() => localStorage.removeItem(SEARCH_KIND_KEY));

  it('opens on Games, and remembers nothing on the device', () => {
    const s = state();
    expect(s.kind()).toBe('games');
    s.setKind('companies');
    expect(localStorage.getItem(SEARCH_KIND_KEY)).toBeNull();
    expect(state().kind()).toBe('games');
  });

  it('goes back to Games each time Search opens, but not on Back from a result', () => {
    const s = state();
    s.setKind('companies');
    s.open(true);
    expect(s.kind()).toBe('companies');
    s.open(false);
    expect(s.kind()).toBe('games');
  });

  it('opens on Games on a device that remembered a kind, and forgets it', () => {
    localStorage.setItem(SEARCH_KIND_KEY, 'events');
    expect(state().kind()).toBe('games');
    expect(localStorage.getItem(SEARCH_KIND_KEY)).toBeNull();
  });

  it('keeps what you typed while the app is open', () => {
    const s = state();
    s.setTerm('zelda');
    expect(TestBed.inject(SearchState).term()).toBe('zelda');
  });
});

describe('what Search keeps while the app is open', () => {
  const state = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(SearchState);
  };

  it('keeps each list’s Show 30 more until the words change', () => {
    const s = state();
    s.setTerm('final');
    s.showMore('companies');
    s.showMore('franchises');
    s.showMore('franchises');
    s.setKind('series');
    s.setKind('franchises');
    expect([s.shown('companies'), s.shown('franchises'), s.shown('series')]).toEqual([60, 90, 30]);
    s.setTerm('star');
    expect(s.shown('franchises')).toBe(30);
  });

  it('keeps the kind picked while the app is open', () => {
    const s = state();
    s.setKind('series');
    expect(s.kind()).toBe('series');
  });

  it('opens with words from a link on Games', () => {
    const s = state();
    s.setTerm('bar');
    s.openWith('foo');
    expect(s.term()).toBe('foo');
    expect(s.kind()).toBe('games');
  });

  it('keeps search results for as long as the app is open', () => {
    expect(SEARCH_CACHE.gcTime).toBe(Infinity);
    expect(SEARCH_CACHE.staleTime).toBe(5 * 60_000);
  });
});

describe('the kinds', () => {
  it('are one row, Games first, each paged on its own', () => {
    expect(SEARCH_KINDS.map((k) => k.kind)).toEqual([
      'games',
      'events',
      'companies',
      'franchises',
      'series',
      'platforms',
      'characters',
      'engines',
      'genres',
      'themes',
      'keywords',
    ]);
    const state = TestBed.inject(SearchState);
    state.setTerm('ps');
    state.showMore('platforms');
    expect(state.shown('platforms')).toBe(60);
    expect(state.shown('engines')).toBe(30);
    state.showMore('keywords');
    expect(state.shown('keywords')).toBe(60);
    state.setTerm('xbox');
    expect(state.shown('platforms')).toBe(30);
  });
});

describe('a search under way', () => {
  const state = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(SearchState);
  };

  it('starts at rest, begins from the field and ends with Cancel', () => {
    const s = state();
    s.open(false);
    expect(s.active()).toBe(false);
    s.begin();
    s.setKind('events');
    s.setTerm('fest');
    expect(s.active()).toBe(true);
    s.cancel();
    expect([s.active(), s.term(), s.kind()]).toEqual([false, '', 'games']);
  });

  it('is as you left it on Back from a result, with or without words', () => {
    const s = state();
    s.begin();
    s.setKind('genres');
    s.open(true);
    expect([s.active(), s.kind()]).toEqual([true, 'genres']);
  });

  it('opens at rest from the tab, or under way with words still typed', () => {
    const s = state();
    s.begin();
    s.open(false);
    expect(s.active()).toBe(false);
    s.setTerm('zelda');
    s.open(false);
    expect([s.active(), s.kind()]).toEqual([true, 'games']);
  });

  it('is under way with words from a link', () => {
    const s = state();
    s.openWith('foo');
    expect(s.active()).toBe(true);
  });
});
