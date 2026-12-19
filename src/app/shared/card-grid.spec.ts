import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BrowseService } from '../core/browse';
import { NamesService } from '../core/names';
import type { TrackedGame } from '../../../api/_lib/models.js';
import { CardGrid, eventDateLine, gameMarks, type GridCard, type GridFilter } from './card-grid';

const cards: GridCard[] = Array.from({ length: 23 }, (_, i) => ({
  id: i,
  link: ['/game', i],
  name: `Game ${i}`,
  line: i < 3 ? '2027' : '2020',
  tags: i < 3 ? ['upcoming'] : ['out'],
  ...(i === 4 ? { status: 'Completed', platinum: true } : {}),
  ...(i === 5 ? { dim: true } : {}),
}));
const filters: GridFilter[] = [
  { key: 'upcoming', title: 'Upcoming' },
  { key: 'out', title: 'Out' },
  { key: 'mine', title: 'In my library' },
  { key: 'year-2020', title: '2020', group: 'Year' },
];

@Component({ template: '' })
class Blank {}

async function render(title: string | null = null) {
  // Tapping a card navigates: anywhere will do.
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: '**', component: Blank }])],
  });
  const fixture = TestBed.createComponent(CardGrid);
  fixture.componentRef.setInput('cards', cards);
  fixture.componentRef.setInput('filters', filters);
  fixture.componentRef.setInput('title', title);
  fixture.componentRef.setInput('initial', 10);
  await fixture.whenStable();
  return { el: fixture.nativeElement as HTMLElement, fixture };
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('CardGrid', () => {
  it('tapping a game swipes through every game under the filter, not only the rows showing', async () => {
    const { el, fixture } = await render();
    const browse = TestBed.inject(BrowseService);
    const select = el.querySelector('select')!;
    select.value = 'out';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const links = el.querySelectorAll<HTMLAnchorElement>('li a');
    expect(links.length).toBe(10);
    expect(links[0].getAttribute('data-browse-id')).toBe('3');
    links[0].click();
    expect(browse.neighbours(3)).toEqual({ prev: null, next: 4 });
    expect(browse.place()).toEqual({ at: 1, of: 20 });
  });

  it('leaves event cards out of swiping', async () => {
    const { el, fixture } = await render();
    fixture.componentRef.setInput('cards', [
      {
        id: 'e1',
        link: ['/event', 'igdb-1'],
        name: 'Show',
        line: '2026',
        tags: [],
        event: { logoId: null, kind: 'showcase' },
      },
      cards[0],
      cards[1],
    ] as GridCard[]);
    await fixture.whenStable();
    const links = el.querySelectorAll<HTMLAnchorElement>('li a');
    expect(links[0].hasAttribute('data-browse-id')).toBe(false);
    links[1].click();
    expect(TestBed.inject(BrowseService).neighbours(0)).toEqual({ prev: null, next: 1 });
  });

  it('asks for more when every loaded card shows and the list has more', async () => {
    const { el, fixture } = await render();
    fixture.componentRef.setInput('cards', cards.slice(0, 10));
    fixture.componentRef.setInput('hasMore', true);
    let asked = 0;
    fixture.componentInstance.needMore.subscribe(() => asked++);
    await fixture.whenStable();
    const more = () =>
      [...el.querySelectorAll('button')].find((b) => /^(Show|Loading)/.test(text(b)));
    expect(text(more()!)).toBe('Show more');
    more()!.click();
    expect(asked).toBe(1);
    fixture.componentRef.setInput('loadingMore', true);
    await fixture.whenStable();
    expect(text(more()!)).toBe('Loading…');
    expect(more()!.disabled).toBe(true);
  });

  it('shows the first rows as cards, then "Show N more" adds as many again', async () => {
    const { el, fixture } = await render();
    expect(text(el.querySelector('h2'))).toBe('23 games');
    expect(el.querySelectorAll('li').length).toBe(10);
    const more = () => [...el.querySelectorAll('button')].find((b) => text(b).startsWith('Show'));
    expect(text(more()!)).toBe('Show 10 more');
    more()!.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('li').length).toBe(20);
    expect(text(more()!)).toBe('Show 3 more');
    more()!.click();
    await fixture.whenStable();
    expect(more()).toBeUndefined();
  });

  it('marks your status and Platinum, and greys out dimmed cards', async () => {
    const { el } = await render();
    const labels = [...el.querySelectorAll('li a')].map((a) => a.getAttribute('aria-label'));
    expect(labels[4]).toBe('Game 4, 2020, Completed, Platinum');
    expect(el.querySelectorAll('li')[4].querySelector('svg')).not.toBeNull();
    expect(el.querySelectorAll('.dimmed').length).toBe(1);
  });

  it('names hidden: what a card says is on its foot, and events with no logo keep their name', async () => {
    const { el, fixture } = await render();
    expect(el.querySelector('.cover-foot')).toBeNull();
    TestBed.inject(NamesService).set(false);
    fixture.componentRef.setInput('cards', [
      cards[4],
      { ...cards[6], event: { logoId: 'abc', kind: 'other' } },
      { ...cards[7], name: 'Games night', event: { logoId: null, kind: 'other' } },
    ]);
    await fixture.whenStable();
    const feet = [...el.querySelectorAll('li')].map((li) =>
      [...li.querySelectorAll('.cover-foot p')].map(text),
    );
    expect(feet).toEqual([['2020', 'Completed'], ['2020'], ['Games night', '2020']]);
    // Nothing is left under the cards.
    expect(el.querySelectorAll('li a > p').length).toBe(0);
    TestBed.inject(NamesService).set(true);
  });

  it('filters by the menu, leaving out empty filters and grouping the rest', async () => {
    const { el, fixture } = await render('Shown at');
    const select = el.querySelector('select') as HTMLSelectElement;
    expect([...select.options].map((o) => text(o))).toEqual([
      'All · 23',
      'Upcoming · 3',
      'Out · 20',
    ]);
    // Year 2020 has no cards tagged with it, so no Year group.
    expect(select.querySelector('optgroup')).toBeNull();
    select.value = 'upcoming';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(text(el.querySelector('h2'))).toBe('Shown at · 3');
    expect(el.querySelectorAll('li').length).toBe(3);
  });
});

@Component({
  imports: [CardGrid],
  template: `<app-card-grid [cards]="cards" [filters]="filters">
    <button type="button" class="extra-tool">Newest</button>
  </app-card-grid>`,
})
class ToolHost {
  readonly cards = cards;
  readonly filters = filters;
}

describe('CardGrid extra tools', () => {
  it('puts what the page adds at the end of the toolbar, after the filter pill', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ToolHost);
    await fixture.whenStable();
    const row = (fixture.nativeElement as HTMLElement).querySelector('h2')!.parentElement!;
    const tool = row.querySelector('.extra-tool')!;
    expect(tool).not.toBeNull();
    expect(row.querySelector('select')!.compareDocumentPosition(tool)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});

describe('CardGrid title link', () => {
  it('truncates a long linked title as text, keeping the chevron', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CardGrid);
    fixture.componentRef.setInput('cards', cards);
    fixture.componentRef.setInput('title', 'Teenage Mutant Ninja Turtles series');
    fixture.componentRef.setInput('titleLink', ['/series', 5]);
    await fixture.whenStable();
    const link = (fixture.nativeElement as HTMLElement).querySelector('h2 a')!;
    // A block-level flex link that may shrink, its words in their own truncating span:
    // an inline-flex link is one atomic box, so the ellipsis would swallow it whole.
    expect(link.classList).toContain('flex');
    expect(link.classList).toContain('min-w-0');
    expect(text(link.querySelector('span.truncate'))).toBe(
      'Teenage Mutant Ninja Turtles series · 23',
    );
    expect(link.querySelector('svg')!.classList).toContain('shrink-0');
  });
});

describe('CardGrid filters', () => {
  it('has no filter pill when no filter would leave anything out', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CardGrid);
    fixture.componentRef.setInput('cards', cards.slice(3, 6));
    fixture.componentRef.setInput('filters', filters);
    await fixture.whenStable();
    // All three are "out": filtering by it would show the same three.
    expect((fixture.nativeElement as HTMLElement).querySelector('select')).toBeNull();
  });
});

describe('eventDateLine', () => {
  it('leaves out this year, and the day in other years', () => {
    const now = new Date(2026, 10, 16);
    expect(eventDateLine(new Date(2026, 11, 13).getTime(), now)).toBe('13 Dec');
    expect(eventDateLine(new Date(2024, 11, 13).getTime(), now)).toBe('Dec 2024');
  });
});

describe('gameMarks', () => {
  it('names a DLC’s list like a game’s, not "Owned"', () => {
    const dlc = (status: TrackedGame['status']) =>
      ({ igdbId: 2, name: 'DLC', status, parentId: 1 }) as TrackedGame;
    expect(gameMarks(dlc('backlog')).status).toBe('Backlog');
    expect(gameMarks(dlc('shelved')).status).toBe('Shelved');
  });

  it('carries the artwork you picked, else leaves IGDB’s cover', () => {
    const mine = { igdbId: 2, name: 'Game', status: 'backlog', coverId: 'c1' } as TrackedGame;
    expect(gameMarks({ ...mine, artworkId: 'a9' })).toMatchObject({ coverId: 'a9', artwork: true });
    expect(gameMarks(mine)).not.toHaveProperty('coverId');
  });

  it('passes the framing of your picked artwork', () => {
    const frame = { id: 'a1', x: 0.2, y: 0.5, zoom: 1.4 };
    const g = {
      igdbId: 2,
      name: 'Game',
      status: 'backlog',
      coverId: 'c1',
      artworkId: 'a1',
      artworkFrame: frame,
    } as TrackedGame;
    expect(gameMarks(g).frame).toEqual(frame);
  });
});
