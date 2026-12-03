import { TestBed } from '@angular/core/testing';
import { SEARCH_CACHE, SEARCH_KIND_KEY, SearchState } from './search-state';

describe('what Search searches for', () => {
  const state = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(SearchState);
  };
  beforeEach(() => localStorage.removeItem(SEARCH_KIND_KEY));
  afterEach(() => localStorage.removeItem(SEARCH_KIND_KEY));

  it('starts on All and remembers the kind you pick', () => {
    expect(state().kind()).toBe('all');
    state().setKind('companies');
    expect(localStorage.getItem(SEARCH_KIND_KEY)).toBe('companies');
    expect(state().kind()).toBe('companies');
  });

  it('opens on the remembered kind, and on All when what is stored is not a kind', () => {
    localStorage.setItem(SEARCH_KIND_KEY, 'events');
    expect(state().kind()).toBe('events');
    localStorage.setItem(SEARCH_KIND_KEY, 'franchises-old');
    expect(state().kind()).toBe('all');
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

  it('keeps how many companies are showing until the words change', () => {
    const s = state();
    s.setTerm('sony');
    s.showMoreCompanies();
    s.setKind('all');
    s.setKind('companies');
    expect(s.companyShown()).toBe(60);
    s.setTerm('sony ');
    expect(s.companyShown()).toBe(60);
    s.setTerm('sega');
    expect(s.companyShown()).toBe(30);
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
