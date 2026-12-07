import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TAB_ORDER,
  dropIndex,
  forgetLibraryTab,
  moveTab,
  openingTab,
  rememberedLibraryTab,
  rememberLibraryTab,
  tabLabel,
  tabOrder,
} from './library-tabs';

describe('Library tab order', () => {
  it('keeps a saved order', () => {
    expect(tabOrder(['backlog', 'events', 'completed', 'wishlist', 'shelved'])).toEqual([
      'backlog',
      'events',
      'completed',
      'wishlist',
      'shelved',
    ]);
  });

  it('uses the default order without a saved one', () => {
    expect(tabOrder(undefined)).toEqual(DEFAULT_TAB_ORDER);
    expect(tabOrder('backlog')).toEqual(DEFAULT_TAB_ORDER);
  });

  it('drops unknown and repeated tabs, and puts missing ones back in their default place', () => {
    // Shelved missing: it follows Backlog, as in the default order.
    expect(tabOrder(['backlog', 'friends', 'completed', 'backlog', 'wishlist', 'events'])).toEqual([
      'backlog',
      'shelved',
      'completed',
      'wishlist',
      'events',
    ]);
    // Completed missing and nothing comes before it by default: it goes first.
    expect(tabOrder(['events', 'wishlist', 'backlog', 'shelved'])).toEqual([
      'completed',
      'events',
      'wishlist',
      'backlog',
      'shelved',
    ]);
  });

  it('moves a tab', () => {
    expect(moveTab(DEFAULT_TAB_ORDER, 4, 0)).toEqual([
      'events',
      'completed',
      'wishlist',
      'backlog',
      'shelved',
    ]);
    expect(moveTab(DEFAULT_TAB_ORDER, 0, 2)).toEqual([
      'wishlist',
      'backlog',
      'completed',
      'shelved',
      'events',
    ]);
  });

  it('finds where a dragged row lands, never past either end', () => {
    expect(dropIndex(1, 0, 44, 5)).toBe(1);
    expect(dropIndex(1, 21, 44, 5)).toBe(1);
    expect(dropIndex(1, 23, 44, 5)).toBe(2);
    expect(dropIndex(1, -50, 44, 5)).toBe(0);
    expect(dropIndex(1, -500, 44, 5)).toBe(0);
    expect(dropIndex(3, 500, 44, 5)).toBe(4);
  });

  it('opens on the remembered tab, else the first in the order', () => {
    expect(openingTab(null, ['backlog', 'completed'])).toBe('backlog');
    expect(openingTab('wishlist', ['backlog', 'completed'])).toBe('wishlist');
  });

  it('remembers the tab while the app is open, until forgotten', () => {
    rememberLibraryTab('shelved');
    expect(rememberedLibraryTab()).toBe('shelved');
    forgetLibraryTab();
    expect(rememberedLibraryTab()).toBeNull();
  });

  it('names the tabs', () => {
    expect(DEFAULT_TAB_ORDER.map(tabLabel)).toEqual([
      'Completed',
      'Wishlist',
      'Backlog',
      'Shelved',
      'Events',
    ]);
  });
});
