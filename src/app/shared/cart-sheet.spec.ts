import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { TrackedGame } from '../../../api/_lib/models.js';
import { AuthService } from '../core/auth.service';
import { BrowseService } from '../core/browse';
import { cardSale } from '../core/ps-price';
import { SaleCartService } from '../core/sale-cart';
import { CartBar } from './cart-bar';
import { CartSheet } from './cart-sheet';

const DYING = 1;
const STALKER = 2;

const game = (igdbId: number, name: string) => ({ igdbId, name }) as TrackedGame;
const offer = (base: number, final: number, day: number) => ({
  base,
  final,
  discount: null,
  endsAt: Date.UTC(2027, 0, day, 12),
});
const source = {
  games: [game(STALKER, 'Stalker 2'), game(DYING, 'Dying Light')],
  sales: {
    [DYING]: cardSale({ price: offer(4999, 899, 2), plusPrice: null })!,
    [STALKER]: cardSale({
      price: null,
      plusPrice: offer(5999, 3599, 9),
      edition: { edition: 'Stalker 2 Deluxe Edition' },
    })!,
  },
};

/** The bar or the sheet, with these games picked. */
function render<T>(component: new () => T, picks: number[]) {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: signal({ uid: 'a' }) } },
    ],
  });
  const cart = TestBed.inject(SaleCartService);
  cart.setSource(source);
  for (const id of picks) cart.toggle(id);
  const fixture = TestBed.createComponent(component);
  const el = fixture.nativeElement as HTMLElement;
  const text = () => el.textContent!.replace(/\s+/g, ' ');
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === name || b.textContent?.includes(name),
    )!;
  return { cart, fixture, el, text, button };
}

describe('CartSheet', () => {
  async function open() {
    const page = render(CartSheet, [DYING, STALKER]);
    page.cart.setOpen(true);
    await page.fixture.whenStable();
    return { ...page, dialog: page.el.querySelector('dialog')! };
  }

  it('lists the games with their edition and end, and the totals', async () => {
    const { text, dialog } = await open();
    expect(dialog.open).toBe(true);
    expect(text()).toContain('Deluxe Edition · Until 9 Jan');
    expect(text()).toContain('€8.99');
    expect(text()).toContain('€109.98');
    expect(text()).toContain('−€65.00');
    expect(text()).toContain('€44.98');
  });

  it('shows each game’s sale percentage', async () => {
    const { text } = await open();
    expect(text()).toContain('-82%');
    expect(text()).toContain('-40%');
  });

  it('shows the whole cart’s sale percentage beside what you save', async () => {
    const { text } = await open();
    // €44.98 instead of €109.98; the games' own are -82% and -40%.
    expect(text()).toMatch(/You save\s*-59%\s*−€65\.00/);
  });

  it('shows a cart icon as its title, still named for screen readers', async () => {
    const { el } = await open();
    const title = el.querySelector('h2')!;
    expect(title.querySelector('svg')).not.toBeNull();
    expect(title.querySelector('.sr-only')?.textContent).toBe('Cart');
  });

  it('marks a PS Plus price', async () => {
    const { el } = await open();
    expect(el.querySelectorAll('app-ps-plus-icon').length).toBe(1);
  });

  it('removes one game', async () => {
    const { cart, button, text, fixture } = await open();
    button('Remove Dying Light').click();
    await fixture.whenStable();
    expect([...cart.picked()]).toEqual([STALKER]);
    expect(text()).not.toContain('Dying Light');
  });

  it('empties and closes with Clear', async () => {
    const { cart, button, dialog, fixture } = await open();
    button('Clear').click();
    await fixture.whenStable();
    expect(cart.picked().size).toBe(0);
    expect(dialog.open).toBe(false);
  });

  it('opens a game, swiping through the cart, and closes', async () => {
    const { cart, button, fixture } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    button('Stalker 2').click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/game', STALKER]);
    expect(TestBed.inject(BrowseService).neighbours(STALKER).prev).toBe(DYING);
    expect(cart.open()).toBe(false);
  });
});

describe('CartBar', () => {
  it('says how many games, what they cost and what you save, and opens the cart', async () => {
    const { cart, el, text, fixture } = render(CartBar, [DYING, STALKER]);
    await fixture.whenStable();
    expect(text()).toContain('2 games · €44.98');
    expect(text()).toContain('You save €65.00');
    el.querySelector('button')!.click();
    expect(cart.open()).toBe(true);
  });

  it('shows a cart icon, not the word, but says it to screen readers', async () => {
    const { el, fixture } = render(CartBar, [DYING]);
    await fixture.whenStable();
    expect(el.querySelector('svg[lucideShoppingCart]')).not.toBeNull();
    expect(el.querySelector('.sr-only')?.textContent).toBe('Open cart');
  });

  it('says "1 game" for one', async () => {
    const { text, fixture } = render(CartBar, [DYING]);
    await fixture.whenStable();
    expect(text()).toContain('1 game · €8.99');
  });

  it('says what to do while selecting with nothing picked', async () => {
    const { cart, el, text, fixture } = render(CartBar, []);
    await fixture.whenStable();
    expect(text().trim()).toBe('');
    cart.toggleSelecting();
    await fixture.whenStable();
    expect(text()).toContain('Tap games to add them up');
    expect(el.querySelector('button')).toBeNull();
  });
});
