import { Component, input } from '@angular/core';

/**
 * Pre-ordered: a box with a clock, drawn in Lucide's style (Lucide has none). With `bell`, the
 * box with Lucide's bell in place of the clock: pre-ordered with the release alert on (the
 * Calendar's cards show one icon). Decorative; the badge or row that holds it says what it is.
 */
@Component({
  selector: 'app-preorder-icon',
  host: { class: 'block shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="block"
    >
      <path d="M11 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6" />
      <path d="M3 9h18" />
      <path d="M10 3v6M14 3v6" />
      @if (bell()) {
        <!-- Lucide's bell at 45%, where the clock is; its stroke scaled back up to 2. -->
        <g data-part="bell" transform="translate(12.1 12.1) scale(0.45)" stroke-width="4.4">
          <path d="M10.268 21a2 2 0 0 0 3.464 0" />
          <path
            d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
          />
        </g>
      } @else {
        <circle cx="17.5" cy="17.5" r="4.5" />
        <path d="M17.5 15.5v2l1.5 1" />
      }
    </svg>
  `,
})
export class PreorderIcon {
  readonly size = input(16);
  readonly bell = input(false);
}
