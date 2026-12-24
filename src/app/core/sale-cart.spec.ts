import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { TrackedGame } from '../../../api/_lib/models.js';
import { AuthService } from './auth.service';
import type { CardSale } from './ps-price';
import { cartOf, SaleCartService, type CartSource } from './sale-cart';

const DYING = 1;
const STALKER = 2;
const HADES = 3;

const game = (igdbId: number, name: string) => ({ igdbId, name }) as TrackedGame;
const sale = (base: number, cents: number, endsAt: number | null): CardSale => ({
  now: '',
  discount: '',
  cents,
  base,
  percent: 0,
  plus: false,
  until: null,
  endsAt,
  edition: null,
});
const games = [game(HADES, 'Hades'), game(STALKER, 'Stalker 2'), game(DYING, 'Dying Light')];
const source: CartSource = {
  games,
  sales: {
    [DYING]: sale(4999, 899, Date.UTC(2027, 0, 2)),
    [STALKER]: sale(5999, 3599, Date.UTC(2027, 0, 9)),
    [HADES]: sale(2499, 1249, null),
  },
};

describe('cartOf', () => {
  it('adds up the picks in cents', () => {
    const cart = cartOf(new Set([STALKER, DYING]), source);
    expect(cart).toMatchObject({ base: 10998, total: 4498, saved: 6500 });
  });

  it('puts the soonest to end first, and no end last', () => {
    const cart = cartOf(new Set([HADES, STALKER, DYING]), source);
    expect(cart.rows.map((r) => r.game.igdbId)).toEqual([DYING, STALKER, HADES]);
  });

  it('puts sales that end together by name', () => {
    const end = Date.UTC(2027, 0, 2);
    const sales = { [STALKER]: sale(2, 1, end), [DYING]: sale(2, 1, end) };
    const cart = cartOf(new Set([STALKER, DYING]), { games, sales });
    expect(cart.rows.map((r) => r.game.igdbId)).toEqual([DYING, STALKER]);
  });

  it('names the edition', () => {
    const deluxe = { ...sale(2, 1, null), edition: { edition: 'Hades Deluxe Edition' } };
    const cart = cartOf(new Set([HADES]), { games, sales: { [HADES]: deluxe } });
    expect(cart.rows[0].edition).toBe('Deluxe Edition');
  });

  it('is empty without On sale', () => {
    expect(cartOf(new Set([DYING]), null)).toEqual({ rows: [], base: 0, total: 0, saved: 0 });
  });
});

describe('SaleCartService', () => {
  const user = signal<{ uid: string } | null>({ uid: 'a' });
  let service: SaleCartService;

  beforeEach(() => {
    localStorage.clear();
    user.set({ uid: 'a' });
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { user } }] });
    service = TestBed.inject(SaleCartService);
  });
  afterEach(() => vi.restoreAllMocks());

  it('leaves out a pick with no price yet, and keeps it', () => {
    service.toggle(DYING);
    service.setSource({ games, sales: {} });
    expect(service.cart().rows).toEqual([]);
    expect(service.picked().has(DYING)).toBe(true);
  });

  it('unpicks on a second tap', () => {
    service.toggle(DYING);
    service.toggle(DYING);
    expect(service.picked().size).toBe(0);
  });

  it('remembers picks on the device, for that account only', () => {
    service.toggle(DYING);
    user.set({ uid: 'b' });
    expect(service.picked().size).toBe(0);
    user.set({ uid: 'a' });
    expect([...service.picked()]).toEqual([DYING]);
  });

  it.each(['{oops', '"1"', '{"1":true}', '[1,"2"]'])('starts empty when %s is stored', (text) => {
    localStorage.setItem('sale-cart.a', text);
    expect(service.picked().size).toBe(0);
  });

  it('still works when the device refuses to store', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    service.toggle(DYING);
    expect(service.picked().has(DYING)).toBe(true);
  });

  it('forgets games off sale or off the Wishlist, on the device too', () => {
    service.toggle(DYING);
    service.toggle(STALKER);
    service.toggle(HADES);
    service.forget([DYING]);
    service.keepOnly(new Set([STALKER]));
    expect([...service.picked()]).toEqual([STALKER]);
    expect(localStorage.getItem('sale-cart.a')).toBe(`[${STALKER}]`);
  });

  it('opens only with games in it', () => {
    service.setSource(source);
    service.setOpen(true);
    expect(service.open()).toBe(false);
    service.toggle(DYING);
    service.setOpen(true);
    expect(service.open()).toBe(true);
  });

  it('closes the sheet once empty, and a new pick does not reopen it', () => {
    service.setSource(source);
    service.toggle(DYING);
    service.setOpen(true);
    service.forget([DYING]);
    expect(service.open()).toBe(false);
    service.toggle(STALKER);
    expect(service.open()).toBe(false);
  });

  it('closes the sheet when the prices leave it empty', () => {
    service.setSource(source);
    service.toggle(DYING);
    service.setOpen(true);
    service.setSource({ games, sales: {} });
    service.setSource(source);
    expect(service.open()).toBe(false);
  });

  it('clears everything', () => {
    service.setSource(source);
    service.toggle(DYING);
    service.setOpen(true);
    service.clear();
    expect([service.picked().size, service.open()]).toEqual([0, false]);
  });

  it('shows the bar while selecting or with games', () => {
    service.setSource(source);
    expect(service.barShown()).toBe(false);
    service.toggleSelecting();
    expect(service.barShown()).toBe(true);
    service.toggle(DYING);
    service.toggleSelecting();
    expect(service.barShown()).toBe(true);
  });

  it('ends selecting and hides the bar without On sale, keeping the picks', () => {
    service.setSource(source);
    service.toggleSelecting();
    service.toggle(DYING);
    service.setSource(null);
    expect(service.barShown()).toBe(false);
    expect(service.selecting()).toBe(false);
    expect(service.picked().size).toBe(1);
  });
});
