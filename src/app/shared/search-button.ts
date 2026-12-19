import { Component, input } from '@angular/core';
import { LucideSearch } from '@lucide/angular';
import type { SearchField } from './search-field';

/**
 * The toolbar's round search button (the Calendar's and Library's): opens its collapsible
 * search field into its own row, blue while open; tapping again closes it and clears the search.
 */
@Component({
  selector: 'app-search-button',
  imports: [LucideSearch],
  host: { class: 'shrink-0' },
  template: `
    <!-- Keeps the field's focus on pointerdown, so leaving the field doesn't close it first. -->
    <button
      type="button"
      class="grid size-8 place-items-center rounded-full"
      [class]="
        field().shown()
          ? 'bg-accent-fill text-white active:brightness-90'
          : 'bg-group text-accent active:bg-pressed'
      "
      aria-label="Search"
      [attr.aria-expanded]="field().shown()"
      [attr.aria-controls]="field().fieldId"
      (pointerdown)="$event.preventDefault()"
      (click)="field().toggle()"
    >
      <svg lucideSearch [size]="17" [strokeWidth]="2.25"></svg>
    </button>
  `,
})
export class SearchButton {
  readonly field = input.required<SearchField>();
}
