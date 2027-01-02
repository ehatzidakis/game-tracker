import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { DEFAULT_SETTINGS } from '../../../../api/_lib/models.js';
import { EventsService } from '../../core/events.service';
import { IgdbService } from '../../core/igdb';
import { LibraryService } from '../../core/library.service';
import { ToastService } from '../../core/toast.service';
import { SearchPage } from './search';
import { SearchState } from './search-state';

/** Search, freshly opened, with IGDB finding nothing; `asked` is each games search sent to it. */
async function render() {
  // jsdom has none (the pinned top watches its own height).
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  const asked: string[] = [];
  const none = async () => [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideTanStackQuery(new QueryClient()),
      {
        provide: IgdbService,
        useValue: {
          searchGames: async (term: string) => {
            asked.push(term);
            return { games: [], next: null };
          },
          alsoFoundAnswer: async () => null,
          discover: none,
          searchEvents: none,
          searchKeywords: none,
          upcomingEvents: none,
        },
      },
      {
        provide: LibraryService,
        useValue: { byId: computed(() => new Map()), settings: signal(DEFAULT_SETTINGS) },
      },
      { provide: EventsService, useValue: { byId: computed(() => new Map()) } },
      { provide: ToastService, useValue: { error: () => undefined } },
    ],
  });
  const fixture = TestBed.createComponent(SearchPage);
  const el = fixture.nativeElement as HTMLElement;
  document.body.append(el);
  const settle = async (ms = 0) => {
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, ms));
    fixture.detectChanges();
  };
  await settle();
  const field = el.querySelector('input[type=search]') as HTMLInputElement;
  return {
    el,
    asked,
    settle,
    field,
    kinds: [...el.querySelectorAll('[role=tab]')] as HTMLButtonElement[],
    cancel: [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Cancel')!,
    state: TestBed.inject(SearchState),
    type: async (words: string) => {
      field.value = words;
      field.dispatchEvent(new Event('input'));
      await settle();
    },
  };
}
const inert = (el: Element) => el.closest('[inert]') !== null;

describe('SearchPage', () => {
  it('hides the kinds and Cancel until you tap the field, then the title', async () => {
    const { el, field, kinds, cancel, settle } = await render();
    const title = el.querySelector('h1')!;
    expect([inert(title), inert(kinds[0]), inert(cancel)]).toEqual([false, true, true]);
    field.focus();
    await settle();
    expect([inert(title), inert(kinds[0]), inert(cancel)]).toEqual([true, false, false]);
    expect(kinds).toHaveLength(11);
    expect(kinds[0].textContent!.trim()).toBe('Games');
    expect(kinds[0].getAttribute('aria-selected')).toBe('true');
  });

  it('keeps the words, the keyboard and the kinds when you pick another kind', async () => {
    const { field, kinds, settle, type, state } = await render();
    field.focus();
    await type('zelda');
    const press = new Event('pointerdown', { bubbles: true, cancelable: true });
    kinds[10].dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    kinds[10].click();
    await settle();
    expect(state.kind()).toBe('keywords');
    expect(field.value).toBe('zelda');
    expect(field.placeholder).toBe('Keywords');
    expect(document.activeElement).toBe(field);
    expect(inert(kinds[0])).toBe(false);
  });

  it('goes back to rest on Cancel, without searching games for the old words', async () => {
    const { field, kinds, cancel, settle, type, state, asked } = await render();
    field.focus();
    kinds[1].click();
    await type('zelda');
    await settle(350);
    cancel.click();
    await settle(350);
    expect([state.term(), state.kind(), state.active()]).toEqual(['', 'games', false]);
    expect(field.value).toBe('');
    expect(document.activeElement).not.toBe(field);
    expect(inert(kinds[0])).toBe(true);
    expect(asked).toEqual([]);
  });
});
