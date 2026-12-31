import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTanStackQuery, QueryClient } from '@tanstack/angular-query-experimental';
import type { TrackedGame } from '../../../../api/_lib/models.js';
import type { SaleOffers } from '../../../../api/_lib/ps-price-record.js';
import { AuthService } from '../../core/auth.service';
import { EventsService } from '../../core/events.service';
import { LibraryService } from '../../core/library.service';
import { OpenCriticService } from '../../core/opencritic';
import { PsPriceService } from '../../core/ps-price';
import { SaleCartService } from '../../core/sale-cart';
import { LibraryPage } from './library';
import { rememberLibraryTab } from './library-tabs';

const DYING = 1;
const STALKER = 2;
const FULL_PRICE = 3;

const game = (igdbId: number, name: string) =>
  ({ igdbId, name, status: 'wishlist', releaseLabel: '', platforms: [] }) as unknown as TrackedGame;
const offers = (final: number): SaleOffers => ({
  price: { base: 5000, final, discount: null, endsAt: null },
  plusPrice: null,
});

/** The Wishlist with On sale on. `checkSales` is what the store check answers. */
async function open(
  checkSales: () => Promise<Record<string, SaleOffers | null>>,
  picks: number[] = [],
) {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  localStorage.clear();
  localStorage.setItem('sale-cart.a', JSON.stringify(picks));
  rememberLibraryTab('wishlist');
  const games = signal<TrackedGame[]>([
    game(DYING, 'Dying Light'),
    game(STALKER, 'Stalker 2'),
    game(FULL_PRICE, 'Hades'),
  ]);
  const sales = { [DYING]: offers(1000), [STALKER]: offers(3000) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideTanStackQuery(new QueryClient()),
      { provide: AuthService, useValue: { user: signal({ uid: 'a' }) } },
      { provide: EventsService, useValue: { events: signal([]) } },
      {
        provide: LibraryService,
        useValue: {
          games,
          settings: signal({}),
          loading: signal(false),
          loadError: signal(null),
        },
      },
      {
        provide: OpenCriticService,
        useValue: { scores: async () => ({}), cachedScores: () => ({}) },
      },
      { provide: PsPriceService, useValue: { sales: async () => sales, checkSales } },
    ],
  });
  const cart = TestBed.inject(SaleCartService);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(LibraryPage);
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    }
  };
  const press = async (label: string) => {
    el.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!.click();
    await settle();
  };
  const card = (id: number) => el.querySelector<HTMLElement>(`[data-browse-id="${id}"]`)!;
  await settle();
  // On sale is remembered while the app (so this file) runs.
  if (el.querySelector('[aria-label="Only on sale"]')!.getAttribute('aria-pressed') === 'false') {
    await press('Only on sale');
  }
  return { cart, games, navigate, fixture, el, settle, press, card };
}

const stillOnSale = async () => ({ [DYING]: offers(1000), [STALKER]: offers(3000) });

describe('LibraryPage: selecting games on sale', () => {
  it('offers Select only while On sale is on', async () => {
    const { el, press } = await open(stillOnSale);
    expect(el.querySelector('[aria-label="Select games"]')).not.toBeNull();
    expect(el.querySelector('[aria-label="HowLongToBeat times"]')).toBeNull();
    await press('Only on sale');
    expect(el.querySelector('[aria-label="Select games"]')).toBeNull();
  });

  it('picks a game with a tap instead of opening it', async () => {
    const { cart, navigate, press, card, settle } = await open(stillOnSale);
    await press('Select games');
    expect(card(DYING).getAttribute('aria-pressed')).toBe('false');
    card(DYING).click();
    await settle();
    expect(card(DYING).getAttribute('aria-pressed')).toBe('true');
    expect(cart.cart().total).toBe(1000);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('picks with the keyboard', async () => {
    const { cart, press, card, settle } = await open(stillOnSale);
    await press('Select games');
    card(DYING).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await settle();
    expect(cart.picked().has(DYING)).toBe(true);
  });

  it('opens games as before when not selecting', async () => {
    const { cart, navigate, card, settle } = await open(stillOnSale);
    expect(card(DYING).getAttribute('aria-pressed')).toBeNull();
    card(DYING).click();
    await settle();
    expect(navigate).toHaveBeenCalled();
    expect(cart.picked().size).toBe(0);
  });

  it('forgets a pick the store check finds off sale', async () => {
    const answer = { [DYING]: null, [STALKER]: offers(3000) };
    const { cart } = await open(async () => answer, [DYING, STALKER]);
    expect([...cart.picked()]).toEqual([STALKER]);
  });

  it('keeps a pick whose price the store check couldn’t read, without counting it', async () => {
    const { cart } = await open(async () => ({ [STALKER]: offers(3000) }), [DYING, STALKER]);
    expect(cart.picked().size).toBe(2);
    expect(cart.cart().total).toBe(3000);
  });

  it('keeps the picks when the store check fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { cart } = await open(() => Promise.reject(new Error('offline')), [DYING, STALKER]);
    expect(cart.picked().size).toBe(2);
    expect(cart.cart().total).toBe(4000);
  });

  it('forgets a pick that left the Wishlist', async () => {
    const { cart, games, settle } = await open(stillOnSale, [DYING, STALKER]);
    games.update((all) =>
      all.map((g) => (g.igdbId === DYING ? { ...g, status: 'backlog' as const } : g)),
    );
    await settle();
    expect([...cart.picked()]).toEqual([STALKER]);
  });

  it('keeps the picks while the library reads as empty (offline)', async () => {
    const { cart, games, settle } = await open(stillOnSale, [DYING]);
    games.set([]);
    await settle();
    expect(cart.picked().has(DYING)).toBe(true);
  });

  it('hides the bar and ends selecting once On sale is off or you leave', async () => {
    const { cart, press, fixture } = await open(stillOnSale, [DYING]);
    await press('Select games');
    await press('Only on sale');
    expect([cart.barShown(), cart.selecting()]).toEqual([false, false]);
    await press('Only on sale');
    expect(cart.barShown()).toBe(true);
    fixture.destroy();
    expect(cart.barShown()).toBe(false);
    expect(cart.picked().has(DYING)).toBe(true);
  });
});

describe('LibraryPage: a time that includes DLC', () => {
  /** Completed with these games, HowLongToBeat's times off unless `hltb`. */
  async function completed(all: Partial<TrackedGame>[], hltb = false) {
    const page = await open(stillOnSale);
    rememberLibraryTab('completed');
    page.fixture.destroy();
    localStorage.setItem('library-hltb', hltb ? '1' : '0');
    page.games.set(
      all.map((g) => ({ ...game(g.igdbId!, `Game ${g.igdbId}`), status: 'completed', ...g })),
    );
    const fixture = TestBed.createComponent(LibraryPage);
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r));
      await fixture.whenStable();
    }
    const el = fixture.nativeElement as HTMLElement;
    return (id: number, label: string) =>
      [...el.querySelectorAll(`[data-browse-id="${id}"] [aria-label]`)]
        .map((e) => e.getAttribute('aria-label')!)
        .find((l) => l.includes(label));
  }
  const main = { igdbId: 1, hoursPlayed: 137.85, completion: 'platinum' } as const;
  const dlc = (igdbId: number) => ({ igdbId, parentId: 1, hoursPlayed: 137.85 });

  it('marks the main game’s time and shows none on the DLC', async () => {
    const label = await completed([main, dlc(2)]);
    expect(label(1, 'played')).toBe('Platinum, 137h 51m played, including 1 DLC');
    expect(label(2, 'played')).toBeUndefined();
  });

  it('counts the DLC, and says nothing without a time or without DLC', async () => {
    const label = await completed([main, dlc(2), dlc(3), { igdbId: 4, hoursPlayed: 5 }]);
    expect(label(1, 'played')).toBe('Platinum, 137h 51m played, including 2 DLCs');
    expect(label(4, 'played')).toBe('5h played');
    TestBed.resetTestingModule();
    const timeless = await completed([{ ...main, hoursPlayed: null }, dlc(2)]);
    expect(timeless(1, 'Platinum')).toBe('Platinum');
  });

  it('says it in HowLongToBeat’s badge too', async () => {
    const hltb = { main: 26, extra: 63, completionist: 106 };
    const label = await completed(
      [
        { ...main, hltb },
        { ...dlc(2), hltb },
      ],
      true,
    );
    expect(label(1, 'HowLongToBeat')).toContain('you played 138 hours, including 1 DLC');
    expect(label(2, 'HowLongToBeat')).not.toContain('you played');
  });
});
