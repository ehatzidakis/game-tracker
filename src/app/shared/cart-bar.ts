import { Component, inject } from '@angular/core';
import { LucideChevronRight, LucideShoppingCart } from '@lucide/angular';
import { euros } from '../core/ps-price';
import { SaleCartService } from '../core/sale-cart';

/**
 * The cart's bar, just above the tab bar: how many games you picked, what they cost together and
 * what you save; tap it for the cart. Rendered once, in the shell's frame rather than the Library
 * (iOS misplaces bars pinned from a scrolling page), and beside the tab bar rather than in it (a
 * blur inside a blur doesn't draw).
 */
@Component({
  selector: 'app-cart-bar',
  imports: [LucideChevronRight, LucideShoppingCart],
  // Takes no space in the frame's column.
  host: { class: 'contents' },
  template: `
    <div aria-live="polite">
      @if (cart.barShown()) {
        @let c = cart.cart();
        <div class="cart-bar absolute inset-x-4 z-30 overflow-hidden">
          @if (c.rows.length) {
            <button
              type="button"
              class="num flex size-full items-center gap-3 pr-3 pl-5 text-left active:opacity-60"
              aria-haspopup="dialog"
              (click)="cart.setOpen(true)"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[17px] leading-5.5 font-semibold"
                  >{{ c.rows.length }} {{ c.rows.length === 1 ? 'game' : 'games' }} ·
                  {{ euros(c.total) }}</span
                >
                <span class="block truncate text-[13px] leading-4.5 text-muted"
                  >You save {{ euros(c.saved) }}</span
                >
              </span>
              <span class="flex shrink-0 items-center gap-1 text-accent-raised">
                <span class="sr-only">Open cart</span>
                <svg lucideShoppingCart [size]="22" [strokeWidth]="2" aria-hidden="true"></svg>
                <svg lucideChevronRight [size]="20" [strokeWidth]="2.25" aria-hidden="true"></svg>
              </span>
            </button>
          } @else {
            <p class="grid size-full place-items-center px-5 text-center text-[15px] leading-5">
              Tap games to add them up
            </p>
          }
        </div>
      }
    </div>
  `,
})
export class CartBar {
  protected readonly cart = inject(SaleCartService);
  protected readonly euros = euros;
}
