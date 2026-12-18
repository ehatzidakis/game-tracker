import { Component, input } from '@angular/core';

/**
 * PS Plus: a small gold cross with a darker edge below and to the right, after PlayStation Plus's
 * mark (its button symbols left out: they don't read at this size). `greyed` draws it in the
 * text colour, for a Plus price someone without PS Plus can't get. Decorative; the price beside
 * it says what it is.
 */
@Component({
  selector: 'app-ps-plus-icon',
  host: { class: 'inline-block shrink-0 align-middle', 'aria-hidden': 'true' },
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" class="block">
      <g
        data-part="edge"
        [attr.fill]="greyed() ? 'currentColor' : '#b97806'"
        [attr.fill-opacity]="greyed() ? 0.55 : null"
      >
        <rect x="9" y="3.5" width="7" height="19" rx="1.6" />
        <rect x="3" y="9.5" width="19" height="7" rx="1.6" />
      </g>
      <g data-part="face" [attr.fill]="greyed() ? 'currentColor' : '#fdb913'">
        <rect x="7.5" y="2" width="7" height="19" rx="1.6" />
        <rect x="1.5" y="8" width="19" height="7" rx="1.6" />
      </g>
    </svg>
  `,
})
export class PsPlusIcon {
  readonly size = input(16);
  readonly greyed = input(false);
}
