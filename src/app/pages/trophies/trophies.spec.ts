import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { TrackedGame } from '../../../../api/_lib/models.js';
import type { TrophyItem, TrophyListView } from '../../../../api/_lib/psn-trophies.js';
import { LibraryService } from '../../core/library.service';
import { PsnService } from '../../core/psn.service';
import { TrophiesPage } from './trophies';

const trophy = (id: number, extra: Partial<TrophyItem> = {}): TrophyItem => ({
  id,
  name: `Trophy ${id}`,
  detail: '',
  icon: null,
  grade: 'bronze',
  hidden: false,
  earned: false,
  earnedAt: null,
  rate: null,
  progress: null,
  ...extra,
});
/** Resident Evil Village's PS4 and PS5 lists: the same groups and trophy ids on both. */
const list = (listId: string, platform: string, earned: boolean): TrophyListView => ({
  listId,
  platform,
  groups: [
    {
      id: 'default',
      name: 'Resident Evil Village',
      trophies: [trophy(1, { earned: !earned ? true : false })],
    },
    {
      id: '001',
      name: 'Shadows of Rose',
      trophies: [trophy(2, { earned }), trophy(3, { hidden: true })],
    },
  ],
});
const LISTS = [list('P4', 'PS4', false), list('P5', 'PS5', true)];

const counts = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
const main = {
  igdbId: 1,
  name: 'Resident Evil Village',
  status: 'completed',
  playstation: {
    playSeconds: 0,
    firstPlayedAt: null,
    lastPlayedAt: null,
    trophies: {
      earned: counts,
      defined: counts,
      progress: 50,
      lastEarnedAt: 1,
      platform: 'PS4',
      listId: 'P4',
    },
    syncedAt: 0,
  },
} as unknown as TrackedGame;
const dlc = {
  igdbId: 2,
  name: 'Shadows of Rose',
  parentId: 1,
  status: 'completed',
  playstation: {
    playSeconds: 0,
    firstPlayedAt: null,
    lastPlayedAt: null,
    trophies: {
      earned: counts,
      defined: counts,
      progress: 100,
      lastEarnedAt: 1,
      platform: 'PS5',
      listId: 'P5',
      groupId: '001',
    },
    syncedAt: 0,
  },
} as unknown as TrackedGame;

async function render(id: number, lists: TrophyListView[] = LISTS) {
  const games = signal([main, dlc]);
  const asked: number[] = [];
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LibraryService,
        useValue: { games, byId: computed(() => new Map(games().map((g) => [g.igdbId, g]))) },
      },
      {
        provide: PsnService,
        useValue: {
          trophies: async (igdbId: number) => {
            asked.push(igdbId);
            return lists;
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(TrophiesPage);
  fixture.componentRef.setInput('id', String(id));
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { el, fixture, asked };
}

const sections = (el: HTMLElement) =>
  [...el.querySelectorAll('section[aria-label]')]
    .map((s) => s.getAttribute('aria-label')!)
    .filter((label) => label !== 'Trophies earned');

describe('TrophiesPage', () => {
  it('keeps group headers when a filter leaves one part of a one-list game', async () => {
    const { el, fixture } = await render(1, [list('P4', 'PS4', false)]);
    (fixture.componentInstance as unknown as { filter: { set(f: string): void } }).filter.set(
      'earned',
    );
    fixture.detectChanges();
    expect(sections(el)).toEqual(['Resident Evil Village']);
    const header = el.querySelector('section[aria-label="Resident Evil Village"] h2');
    expect(header?.textContent!.replace(/\s+/g, '')).toBe('ResidentEvilVillage1/1');
  });

  it('shows each list under its platform', async () => {
    const { el } = await render(1);
    const headings = [...el.querySelectorAll('h2')].map((h) =>
      h.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(headings.filter((h) => h.startsWith('PS4') || h.startsWith('PS5'))).toEqual([
      'PS4 · 1/3',
      'PS5 · 1/3',
    ]);
    expect(sections(el)).toEqual([
      'Resident Evil Village',
      'Shadows of Rose',
      'Resident Evil Village',
      'Shadows of Rose',
    ]);
  });

  it('opens a DLC with its list and group first', async () => {
    const { el, asked } = await render(2);
    expect(asked).toEqual([2]);
    expect(sections(el)[0]).toBe('Shadows of Rose');
    const first = el.querySelector('section[aria-label="Shadows of Rose"]')!;
    // P5's: its trophy 2 is earned there (P4's has none).
    expect(first.querySelector('h2')!.textContent!.replace(/\s+/g, '')).toBe('ShadowsofRose1/2');
  });

  it('reveals a hidden trophy in one list only', async () => {
    const { el, fixture } = await render(1);
    const reveal = () =>
      [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Show what it is');
    expect(reveal()).toHaveLength(2);
    reveal()[0].click();
    fixture.detectChanges();
    expect(reveal()).toHaveLength(1);
  });
});
