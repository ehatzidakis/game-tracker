import { TestBed } from '@angular/core/testing';
import { SEARCH_KIND_KEY, SearchState } from './search-state';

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
    s.term.set('zelda');
    expect(TestBed.inject(SearchState).term()).toBe('zelda');
  });
});
