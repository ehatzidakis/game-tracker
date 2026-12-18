import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { TrackedGame } from '../../../../api/_lib/models.js';
import type { TrophyItem, TrophyListView } from '../../../../api/_lib/psn-trophies.js';
import { LibraryService } from '../../core/library.service';
import { PsnService } from '../../core/psn.service';
import { sortTrophies, TrophiesPage } from './trophies';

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
  coverId: 'co1',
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
  coverId: 'co2',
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

describe('sortTrophies', () => {
  const t = (id: number, rate: number | null, earned = false) => trophy(id, { rate, earned });
  const ids = (xs: TrophyItem[]) => xs.map((x) => x.id);
  const xs = [t(1, 40), t(2, null), t(3, 0.5, true), t(4, 12), t(5, 12)];

  it('sorts rarest first, earned or not, unknown rarity last, ties in PlayStation’s order', () => {
    expect(ids(sortTrophies(xs, 'rarest'))).toEqual([3, 4, 5, 1, 2]);
  });

  it('sorts most common first, unknown rarity still last, ties still in PlayStation’s order', () => {
    expect(ids(sortTrophies(xs, 'common'))).toEqual([1, 4, 5, 3, 2]);
  });

  it('keeps PlayStation’s order', () => {
    expect(ids(sortTrophies([t(3, 1), t(1, 50), t(2, null)], 'playstation'))).toEqual([1, 2, 3]);
  });
});

/** One list, one part: trophies 1 (30%), 2 (2%, earned) and 3 (no rarity). */
const RARITY = [
  {
    listId: 'P5',
    platform: 'PS5',
    groups: [
      {
        id: 'default',
        name: 'Resident Evil Village',
        trophies: [
          trophy(1, { rate: 30 }),
          trophy(2, { rate: 2, earned: true }),
          trophy(3, { rate: null }),
        ],
      },
    ],
  },
] satisfies TrophyListView[];
const rowNames = (el: HTMLElement) =>
  [...el.querySelectorAll('li p.font-semibold')].map((p) => p.textContent!.trim());
const sortSelect = (el: HTMLElement) =>
  el.querySelector('select[aria-label="Sort trophies"]') as HTMLSelectElement;

describe('TrophiesPage', () => {
  beforeEach(() => localStorage.clear());

  it('sorts rarest first by default and remembers a new sort', async () => {
    const { el, fixture } = await render(1, RARITY);
    expect(sortSelect(el).value).toBe('rarest');
    expect(rowNames(el)).toEqual(['Trophy 2', 'Trophy 1', 'Trophy 3']);
    sortSelect(el).value = 'common';
    sortSelect(el).dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(rowNames(el)).toEqual(['Trophy 1', 'Trophy 2', 'Trophy 3']);
    expect(localStorage.getItem('trophies.sort')).toBe('common');
  });

  it('falls back to rarest first for a sort it doesn’t know', async () => {
    localStorage.setItem('trophies.sort', 'newest');
    const { el } = await render(1, RARITY);
    expect(sortSelect(el).value).toBe('rarest');
  });

  it('shows the cover beside the totals instead of a title', async () => {
    const { el } = await render(1);
    // Only screen readers get a title: the cover says which game it is.
    const title = el.querySelector('h1');
    expect(title?.classList).toContain('sr-only');
    expect(title?.textContent?.trim()).toBe('Trophies, Resident Evil Village');
    const card = el.querySelector('section[aria-label="Trophies earned"]')!;
    expect(card.querySelector('app-cover img')?.getAttribute('src')).toContain('co1');
    expect(card.textContent).toContain('50%');
  });

  it('shows the main game’s cover on a DLC’s page, beside its totals', async () => {
    const { el } = await render(2);
    const card = el.querySelector('section[aria-label="Trophies earned"]')!;
    expect(card.querySelector('app-cover img')?.getAttribute('src')).toContain('co1');
    expect(card.textContent).toContain('50%');
  });

  it('offers the three sorts', async () => {
    const { el } = await render(1, RARITY);
    expect([...sortSelect(el).options].map((o) => o.textContent!.trim())).toEqual([
      'Rarest first',
      'Most common first',
      "PlayStation's order",
    ]);
  });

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
