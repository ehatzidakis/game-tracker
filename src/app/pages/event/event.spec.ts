import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import { BrowseService } from '../../core/browse';
import { EventsService } from '../../core/events.service';
import { IgdbService, type EventDetails } from '../../core/igdb';
import { LibraryService } from '../../core/library.service';
import { EventSheet } from '../../shared/event-sheet';
import { EventPage } from './event';

@Component({ template: '' })
class Blank {}

const game = (id: number, name: string) => ({ id, name });

/** The Game Awards 2023, with two games shown and one category. */
const awardsShow: EventDetails = {
  id: 753,
  name: 'The Game Awards 2023',
  start_time: Date.UTC(2023, 11, 8, 0) / 1000,
  games: [game(10, 'Shown One'), game(11, 'Shown Two')],
  award_ceremony: {
    award_categories: [
      {
        id: 2,
        name: 'Game of the Year',
        award_entries: [
          { game: game(2, 'Zelda') },
          { winner: true, game: game(4, 'Baldur’s Gate 3') },
          { game: game(1, 'Alan Wake 2') },
        ],
      },
    ],
  },
};

async function render(
  details: EventDetails,
  tab?: string,
  awards: () => Promise<Pick<EventDetails, 'award_ceremony'>> = async () => ({
    award_ceremony: details.award_ceremony,
  }),
) {
  TestBed.configureTestingModule({
    providers: [
      // Tapping a game navigates: anywhere will do.
      provideRouter([{ path: '**', component: Blank }]),
      provideTanStackQuery(new QueryClient()),
      {
        provide: IgdbService,
        useValue: {
          event: async () => ({ ...details, award_ceremony: undefined }),
          awardsOfEvent: awards,
        },
      },
      {
        provide: EventsService,
        useValue: {
          byId: signal(new Map()),
          refreshFromIgdb: () => undefined,
          addFromIgdb: () => undefined,
          remove: () => undefined,
        },
      },
      { provide: LibraryService, useValue: { byId: signal(new Map()) } },
      { provide: EventSheet, useValue: { edit: async () => undefined } },
    ],
  });
  const fixture = TestBed.createComponent(EventPage);
  fixture.componentRef.setInput('id', 'igdb-753');
  if (tab) fixture.componentRef.setInput('tab', tab);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r, 20));
  await fixture.whenStable();
  return { el: fixture.nativeElement as HTMLElement, fixture };
}

describe('EventPage', () => {
  it('opens on Awards, with each category’s nominees, the winner first and marked', async () => {
    const { el } = await render(awardsShow);
    const tabs = [...el.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.textContent!.trim())).toEqual(['Games shown', 'Awards']);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    const section = el.querySelector('section[aria-label="Game of the Year"]')!;
    const rows = [...section.querySelectorAll('a')];
    // Only the winner until the category is opened.
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Baldur’s Gate 3, Winner']);
    expect(rows[0].getAttribute('href')).toBe('/game/4');
    expect(rows[0].textContent).toContain('Winner');
    expect(el.querySelector('section[aria-label="Games shown"]')).toBeNull();
  });

  it('opens and closes a category from its title to show every nominee', async () => {
    const { el, fixture } = await render(awardsShow);
    const section = () => el.querySelector('section[aria-label="Game of the Year"]')!;
    const toggle = section().querySelector('h2 button') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect([...section().querySelectorAll('a')].map((r) => r.getAttribute('aria-label'))).toEqual([
      'Baldur’s Gate 3, Winner',
      'Alan Wake 2',
      'Zelda',
    ]);
    toggle.click();
    await fixture.whenStable();
    expect(section().querySelectorAll('a').length).toBe(1);
  });

  it('lists every nominee, with nothing to open, in a category without a winner yet', async () => {
    const { el } = await render({
      ...awardsShow,
      award_ceremony: {
        award_categories: [
          {
            id: 3,
            name: 'Best Indie',
            award_entries: [{ game: game(7, 'Celeste') }, { game: game(8, 'Hades') }],
          },
        ],
      },
    });
    const section = el.querySelector('section[aria-label="Best Indie"]')!;
    expect(section.querySelectorAll('a').length).toBe(2);
    expect(section.querySelector('h2 button')).toBeNull();
  });

  it('shows a category’s icon by its title, and none when it has none', async () => {
    const { el } = await render({
      ...awardsShow,
      award_ceremony: {
        award_categories: [
          {
            id: 2,
            name: 'Game of the Year',
            award_category_icon: { image_id: 'c1' },
            award_entries: [{ winner: true, game: game(4, 'B') }, { game: game(6, 'D') }],
          },
          { id: 3, name: 'Best Score', award_entries: [{ winner: true, game: game(5, 'C') }] },
        ],
      },
    });
    const header = (name: string) => el.querySelector(`section[aria-label="${name}"] h2`)!;
    expect(header('Game of the Year').querySelector('img')!.getAttribute('src')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_logo_med/c1.png',
    );
    expect(header('Game of the Year').textContent).toContain('Game of the Year');
    expect(header('Best Score').querySelector('img')).toBeNull();
  });

  it('switches to Games shown, keeping the tab in the address', async () => {
    const { el, fixture } = await render(awardsShow);
    (el.querySelectorAll('[role="tab"]')[0] as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toContain('tab=games');
  });

  it('opens on Games shown when the address says so', async () => {
    const { el } = await render(awardsShow, 'games');
    expect(el.querySelector('section[aria-label="Games shown"]')).not.toBeNull();
    expect(el.querySelector('section[aria-label="Game of the Year"]')).toBeNull();
  });

  it('has no tabs for an event without awards, whatever the address says', async () => {
    const { el } = await render({ ...awardsShow, award_ceremony: undefined }, 'awards');
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(el.querySelector('section[aria-label="Games shown"]')).not.toBeNull();
  });

  it('shows the games shown as today when its awards can’t be loaded', async () => {
    const { el } = await render(awardsShow, undefined, async () => {
      throw new Error('IGDB: Invalid Field');
    });
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(el.querySelector('section[aria-label="Games shown"]')).not.toBeNull();
    expect(el.textContent).not.toContain('Couldn’t load this event');
  });

  it('shows an IGDB event without a date, with no times and nothing to add', async () => {
    const { el } = await render({
      ...awardsShow,
      name: 'Golden Joystick Awards 2025',
      start_time: undefined,
    });
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('Golden Joystick Awards 2025');
    expect(el.textContent).not.toContain('isn’t in your calendar');
    expect(el.textContent).not.toContain('Starts');
    expect(el.textContent).not.toContain('Times are in your time zone');
    expect(el.textContent).not.toMatch(/Add to (Calendar|Library)/);
    expect(el.querySelector('section[aria-label="Game of the Year"]')).not.toBeNull();
  });

  it('shows the awards alone, without tabs, when no games were shown', async () => {
    const { el } = await render({ ...awardsShow, games: [] });
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(el.querySelector('section[aria-label="Game of the Year"]')).not.toBeNull();
  });

  it('swipes through the category’s nominees from a game opened there', async () => {
    const { el } = await render(awardsShow);
    (el.querySelector('section[aria-label="Game of the Year"] a') as HTMLAnchorElement).click();
    expect(TestBed.inject(BrowseService).neighbours(4)).toEqual({ prev: null, next: 1 });
  });
});
