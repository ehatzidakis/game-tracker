import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type UserSettings } from '../../../../api/_lib/models.js';
import { LibraryService } from '../../core/library.service';
import {
  forgetLibraryTab,
  rememberedLibraryTab,
  rememberLibraryTab,
  type LibraryTab,
} from '../library/library-tabs';
import { LibraryTabsPage } from './library-tabs';

const ROW = 44;

/** `lateSave`: the saved order comes back a moment later, as Firestore's snapshot does. */
function render(libraryTabs?: LibraryTab[], { lateSave = false } = {}) {
  const settings = signal<UserSettings>({ ...DEFAULT_SETTINGS, libraryTabs });
  const saved: Partial<UserSettings>[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: LibraryService,
        useValue: {
          settings,
          saveSettings: (patch: Partial<UserSettings>) => {
            saved.push(patch);
            const apply = () => settings.update((s) => ({ ...s, ...patch }));
            if (lateSave) setTimeout(apply);
            else apply();
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(LibraryTabsPage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const rows = () => [...el.querySelectorAll<HTMLElement>('li')];
  for (const row of rows()) {
    row.getBoundingClientRect = () => ({ top: 0, height: ROW, left: 0, width: 360 }) as DOMRect;
  }
  const names = () => rows().map((r) => r.querySelector('[data-name]')!.textContent!.trim());
  const handle = (i: number) => rows()[i].querySelector<HTMLElement>('[data-handle]')!;
  const pointer = (i: number, type: string, clientY: number) => {
    handle(i).dispatchEvent(new PointerEvent(type, { clientY, pointerId: 1, bubbles: true }));
    fixture.detectChanges();
  };
  return { fixture, el, rows, names, pointer, saved };
}

describe('LibraryTabsPage', () => {
  afterEach(() => {
    forgetLibraryTab();
    TestBed.resetTestingModule();
  });

  it('lists the tabs in your order, the first marked Opens first', () => {
    const { el, rows, names } = render(['backlog', 'completed', 'wishlist', 'shelved', 'events']);
    expect(names()).toEqual(['Backlog', 'Completed', 'Wishlist', 'Shelved', 'Events']);
    expect(el.textContent!.match(/Opens first/g)).toHaveLength(1);
    expect(rows()[0].textContent).toContain('Opens first');
    expect(el.textContent).toContain('The Library opens on the first tab.');
  });

  it('moves a tab with its Move up button and saves at once', () => {
    rememberLibraryTab('wishlist');
    const { fixture, el, saved, names } = render();
    const up = [...el.querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === 'Move Events up',
    )!;
    up.click();
    fixture.detectChanges();
    expect(saved).toEqual([
      { libraryTabs: ['completed', 'wishlist', 'backlog', 'events', 'shelved'] },
    ]);
    expect(names()).toEqual(['Completed', 'Wishlist', 'Backlog', 'Events', 'Shelved']);
    expect(rememberedLibraryTab()).toBeNull();
  });

  it('saves a drag where it is dropped', () => {
    const { pointer, saved } = render();
    pointer(0, 'pointerdown', 100);
    pointer(0, 'pointermove', 100 + 2.6 * ROW);
    pointer(0, 'pointerup', 100 + 2.6 * ROW);
    expect(saved).toEqual([
      { libraryTabs: ['wishlist', 'backlog', 'shelved', 'completed', 'events'] },
    ]);
  });

  it('saves nothing for a tap on a handle or a drag back to where it started', () => {
    const { pointer, saved } = render();
    pointer(1, 'pointerdown', 100);
    pointer(1, 'pointerup', 100);
    pointer(1, 'pointerdown', 100);
    pointer(1, 'pointermove', 160);
    pointer(1, 'pointermove', 100);
    pointer(1, 'pointerup', 100);
    expect(saved).toEqual([]);
  });

  it('shows a dropped row in its new place at once, before the save comes back', () => {
    const { pointer, names } = render(undefined, { lateSave: true });
    pointer(0, 'pointerdown', 100);
    pointer(0, 'pointermove', 100 + 2.6 * ROW);
    pointer(0, 'pointerup', 100 + 2.6 * ROW);
    expect(names()).toEqual(['Wishlist', 'Backlog', 'Shelved', 'Completed', 'Events']);
  });

  it('keeps focus on the moved tab’s button, once the save comes back', async () => {
    const { fixture, el } = render(undefined, { lateSave: true });
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text)!;
    button('Move Events up').focus();
    button('Move Events up').click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();
    expect(document.activeElement?.textContent?.trim()).toBe('Move Events up');
    // Moved to the top, it has no Move up any more: focus goes to its Move down.
    button('Move Wishlist up').focus();
    button('Move Wishlist up').click();
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();
    expect(document.activeElement?.textContent?.trim()).toBe('Move Wishlist down');
  });

  it('saves nothing when the drag is cancelled', () => {
    const { pointer, saved } = render();
    pointer(2, 'pointerdown', 100);
    pointer(2, 'pointermove', 200);
    pointer(2, 'pointercancel', 200);
    expect(saved).toEqual([]);
  });
});
