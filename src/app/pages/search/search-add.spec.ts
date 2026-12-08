import { TestBed } from '@angular/core/testing';
import type { GameSearchResult } from '../../core/igdb';
import { ChoiceSheet } from '../../shared/choice-sheet';
import { chooseList } from './search-add';

const result = (extra: Partial<GameSearchResult>): GameSearchResult => ({
  id: 99,
  name: 'Lazarus',
  coverId: null,
  year: 2026,
  releaseDate: '2026-06-01',
  upcoming: false,
  platforms: ['PS5'],
  dlcOf: null,
  ...extra,
});

describe('adding from Search', () => {
  it('adds DLC through the same Add to… sheet, with its main game and no Platinum', async () => {
    const sheet = TestBed.inject(ChoiceSheet);
    const dlc = result({ dlcOf: { id: 1, name: 'Cronos: The New Dawn' } });
    const chosen = chooseList(sheet, dlc);
    // Out already: Backlog is suggested, as for a game.
    expect(sheet.request()!.suggested).toBe('backlog');
    sheet.finish('completed');
    await Promise.resolve();
    expect(sheet.request()!.choices.map((c) => c.key)).toEqual(['main', 'main_sides']);
    sheet.finish('main');
    expect(await chosen).toEqual({
      status: 'completed',
      completion: 'main',
      parent: { id: 1, name: 'Cronos: The New Dawn' },
    });
  });

  it('suggests the Wishlist for a game not out yet, with no main game', async () => {
    const sheet = TestBed.inject(ChoiceSheet);
    const chosen = chooseList(sheet, result({ upcoming: true }));
    expect(sheet.request()!.suggested).toBe('wishlist');
    sheet.finish('wishlist');
    expect(await chosen).toEqual({ status: 'wishlist', completion: null, parent: null });
  });
});
