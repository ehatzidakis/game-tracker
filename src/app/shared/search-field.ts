import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { LucideCircleX, LucideSearch } from '@lucide/angular';

let nextId = 0;

/**
 * An iOS search field with a clear button, for filtering what's on a screen.
 *
 * Collapsible (the Calendar and Library): hidden until its page's search button opens it, sliding
 * down into its own row; shown while opened or while there's a search. Closed, it takes no space
 * and is inert. The page's button calls `toggle()` and reads `shown()` and `fieldId`. A tap
 * anywhere else (not a scroll) leaves it: an empty field closes, a search stays with the keyboard
 * down. iOS doesn't take focus from a field for a tap on something that isn't a control, so taps
 * are watched rather than relying on blur.
 */
@Component({
  selector: 'app-search-field',
  imports: [LucideSearch, LucideCircleX],
  host: {
    class: 'block',
    '[class.search-collapsible]': 'collapsible()',
    '[class.search-closed]': '!shown()',
    '(document:pointerdown)': 'press($event)',
    '(document:pointerup)': 'release($event)',
    '(document:pointercancel)': 'pressAt = null',
  },
  template: `
    <!-- Collapsible: the 8px above the field is inside the part that folds away, so a closed
         field leaves no gap. -->
    <div
      class="search-inner"
      [class.pt-2]="collapsible()"
      [attr.inert]="shown() ? null : ''"
      #inner
    >
      <div class="relative">
        <svg
          lucideSearch
          [size]="17"
          [strokeWidth]="2.25"
          class="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted"
        ></svg>
        <!-- 17px text: 16px or more stops iOS zooming in on focus. -->
        <input
          #field
          type="search"
          autocomplete="off"
          enterkeyhint="search"
          class="search-field h-9 w-full rounded-[10px] bg-fill pr-9 pl-8 text-[17px] outline-none"
          [id]="fieldId"
          [placeholder]="label()"
          [attr.aria-label]="label()"
          [value]="query()"
          (input)="query.set(field.value)"
          (keydown.enter)="field.blur()"
          (blur)="leave()"
        />
        @if (query()) {
          <!-- Clears the search and keeps the keyboard up, as in iOS. -->
          <button
            type="button"
            class="absolute top-0 right-0 grid h-9 w-9 place-items-center text-muted active:opacity-60"
            aria-label="Clear search"
            (pointerdown)="$event.preventDefault()"
            (click)="query.set(''); field.focus()"
          >
            <svg lucideCircleX [size]="18" class="fill-current *:stroke-group"></svg>
          </button>
        }
      </div>
    </div>
  `,
})
export class SearchField {
  readonly query = model('');
  /** Placeholder and accessible name: "Search your library". */
  readonly label = input.required<string>();
  /** Hidden until opened (by its page's search button), rather than always there. */
  readonly collapsible = input(false);
  /** For the opening button's aria-controls. */
  readonly fieldId = `search-field-${nextId++}`;

  private readonly opened = signal(false);
  /** On screen: always when not collapsible; else while opened or holding a search. */
  readonly shown = computed(() => !this.collapsible() || this.opened() || this.query() !== '');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly inner = viewChild.required<ElementRef<HTMLElement>>('inner');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  /** Where a finger went down outside the open field, to tell a tap from a scroll. */
  protected pressAt: { x: number; y: number } | null = null;

  /**
   * The page's search button: opens the field with the keyboard up, or closes it and clears the
   * search. `wasShown` is whether it was open when the finger went down: on iPhone the field
   * loses focus on the way to the tap, and an empty field closes then, before the click.
   */
  toggle(wasShown = this.shown()): void {
    if (wasShown) {
      this.opened.set(false);
      this.query.set('');
      this.field().nativeElement.blur();
      return;
    }
    this.opened.set(true);
    // iOS raises the keyboard only for focus inside the tap, so lift inert and focus now rather
    // than after the next render.
    this.inner().nativeElement.removeAttribute('inert');
    this.field().nativeElement.focus();
  }

  /** Leaving an empty field closes it, giving its row back. */
  protected leave(): void {
    if (this.collapsible() && !this.query()) this.opened.set(false);
  }

  protected press(event: PointerEvent): void {
    const target = event.target as Element | null;
    const outside =
      this.collapsible() &&
      this.shown() &&
      !!target &&
      !this.host.nativeElement.contains(target) &&
      !target.closest?.('app-search-button');
    this.pressAt = outside ? { x: event.clientX, y: event.clientY } : null;
  }

  /** A tap outside (moved under 10px; a scroll moves further or is cancelled) leaves the field. */
  protected release(event: PointerEvent): void {
    const at = this.pressAt;
    this.pressAt = null;
    if (!at || Math.hypot(event.clientX - at.x, event.clientY - at.y) >= 10) return;
    this.field().nativeElement.blur();
    if (!this.query()) this.opened.set(false);
  }
}
