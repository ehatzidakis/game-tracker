import { Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { LucideShoppingCart, LucideX } from '@lucide/angular';
import { cardArt } from '../../../api/_lib/models.js';
import { BrowseService } from '../core/browse';
import { percentOff } from '../../../api/_lib/ps-store.js';
import { euros } from '../core/ps-price';
import { type CartRow, SaleCartService } from '../core/sale-cart';
import { Cover } from './cover';
import { PsPlusIcon } from './ps-plus-icon';

/** The cart, as a bottom sheet: the games you picked and what they cost. Rendered once, in the shell. */
@Component({
  selector: 'app-cart-sheet',
  imports: [Cover, PsPlusIcon, LucideShoppingCart, LucideX],
  template: `
    <dialog
      #dialog
      class="sheet m-0 mx-auto mt-auto w-full max-w-md bg-transparent p-0 text-label"
      aria-labelledby="cart-sheet-title"
      (cancel)="$event.preventDefault(); cart.setOpen(false)"
      (click)="onBackdropClick($event)"
    >
      @if (cart.open()) {
        @let c = cart.cart();
        <div class="px-2 pb-[max(env(safe-area-inset-bottom),8px)]">
          <div class="grouped rounded-[14px]! bg-sheet! backdrop-blur-xl">
            <div class="flex items-center justify-between pl-4">
              <h2 id="cart-sheet-title">
                <svg lucideShoppingCart [size]="22" [strokeWidth]="2" aria-hidden="true"></svg>
                <span class="sr-only">Cart</span>
              </h2>
              <button
                type="button"
                class="min-h-12 px-4 text-[17px] text-accent-raised active:opacity-60"
                (click)="cart.clear()"
              >
                Clear
              </button>
            </div>
            <ul class="max-h-[50dvh] overflow-y-auto overscroll-contain">
              @for (row of c.rows; track row.game.igdbId) {
                @let art = cardArt(row.game);
                @let about = details(row);
                <li class="flex items-center border-t-[0.5px] border-sep">
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left active:opacity-60"
                    (click)="openGame(row)"
                  >
                    <app-cover
                      class="w-10 shrink-0"
                      size="cover_small"
                      [coverId]="art.id"
                      [artwork]="art.artwork"
                      [frame]="art.frame"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-[17px] leading-5.5">{{
                        row.game.name
                      }}</span>
                      @if (about) {
                        <span class="num block text-[13px] leading-4.5 text-muted">{{
                          about
                        }}</span>
                      }
                    </span>
                    <span class="num shrink-0 text-right">
                      <span class="flex items-center justify-end gap-1 text-[17px] leading-5.5">
                        @if (row.sale.plus) {
                          <app-ps-plus-icon [size]="14" />
                          <span class="sr-only">with PS Plus</span>
                        }
                        {{ euros(row.sale.cents) }}
                      </span>
                      <span class="block text-[13px] leading-4.5">
                        <span class="font-semibold text-accent-raised">{{
                          row.sale.discount
                        }}</span>
                        <s class="ml-1.5 text-muted"
                          ><span class="sr-only">full price </span>{{ euros(row.sale.base) }}</s
                        >
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="grid size-11 shrink-0 place-items-center text-muted active:opacity-60"
                    [attr.aria-label]="'Remove ' + row.game.name"
                    (click)="cart.toggle(row.game.igdbId)"
                  >
                    <svg lucideX [size]="18" [strokeWidth]="2.25"></svg>
                  </button>
                </li>
              }
            </ul>
            <dl class="num border-t-[0.5px] border-sep px-4 py-3 text-[15px] leading-6">
              <div class="flex justify-between gap-3 text-muted">
                <dt>Full price</dt>
                <dd>{{ euros(c.base) }}</dd>
              </div>
              <div class="flex justify-between gap-3 text-muted">
                <dt>You save</dt>
                <dd>
                  <span class="mr-1.5 font-semibold text-accent-raised">{{
                    percentOff(c.base, c.total)
                  }}</span>
                  −{{ euros(c.saved) }}
                </dd>
              </div>
              <div class="mt-1 flex justify-between gap-3 text-[17px] font-semibold">
                <dt>Total</dt>
                <dd aria-live="polite">{{ euros(c.total) }}</dd>
              </div>
            </dl>
          </div>
          <div class="grouped mt-2 rounded-[14px]! bg-sheet! backdrop-blur-xl">
            <button
              type="button"
              class="row min-h-14.25! justify-center text-[17px] font-semibold text-accent-raised"
              (click)="cart.setOpen(false)"
            >
              Close
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styles: `
    .sheet[open] {
      animation: sheet-up 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @keyframes sheet-up {
      from {
        transform: translateY(100%);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sheet[open] {
        animation: none;
      }
    }
  `,
})
export class CartSheet {
  protected readonly cart = inject(SaleCartService);
  private readonly browse = inject(BrowseService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly euros = euros;
  protected readonly percentOff = percentOff;
  protected readonly cardArt = cardArt;

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.cart.open() && !el.open) el.showModal();
      if (!this.cart.open() && el.open) el.close();
    });
  }

  /** "Deluxe Edition · Until 9 Jan" */
  protected details(row: CartRow): string {
    return [row.edition, row.sale.until].filter(Boolean).join(' · ');
  }

  /** Its page swipes through the cart's games, as from any list. */
  protected openGame(row: CartRow): void {
    const id = row.game.igdbId;
    const ids = this.cart.cart().rows.map((r) => r.game.igdbId);
    this.cart.setOpen(false);
    this.browse.start(ids, id, this.router.url);
    void this.router.navigate(['/game', id]);
  }

  // Tapping the dimmed area outside the sheet closes it.
  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.cart.setOpen(false);
  }
}
