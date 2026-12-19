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
    <!-- Notes whether the field was open as the finger went down (on iPhone leaving the field can
         close it before the click), and keeps the field's focus where the browser allows. -->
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
      (pointerdown)="openAtPress = field().shown(); $event.preventDefault()"
      (click)="field().toggle(openAtPress ?? undefined); openAtPress = null"
    >
      <svg lucideSearch [size]="17" [strokeWidth]="2.25"></svg>
    </button>
  `,
})
export class SearchButton {
  readonly field = input.required<SearchField>();
  protected openAtPress: boolean | null = null;
}
