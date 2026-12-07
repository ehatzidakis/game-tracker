import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
} from '@angular/core';
import { LucideGripVertical } from '@lucide/angular';
import { LibraryService } from '../../core/library.service';
import {
  dropIndex,
  forgetLibraryTab,
  moveTab,
  tabLabel,
  tabOrder,
  type LibraryTab,
} from '../library/library-tabs';

/** A row being dragged by its handle: where it started and how far it has gone. */
interface Drag {
  from: number;
  startY: number;
  dy: number;
  rowHeight: number;
}

/**
 * Settings → Library → Tab order: the Library's tabs in your order, dragged by their handles as
 * in iOS lists; the Library opens on the first. Saved to your account as soon as you let go.
 * VoiceOver and keyboard users get a Move up and a Move down button in each row instead.
 */
@Component({
  selector: 'app-library-tabs',
  imports: [LucideGripVertical],
  template: `
    <h1 class="large-title">Tab order</h1>

    <ul class="grouped mt-4" aria-label="Library tabs">
      @for (tab of order(); track tab; let i = $index, first = $first, last = $last) {
        @let label = tabLabel(tab);
        <li
          class="row py-0! pr-0!"
          [class]="
            drag()?.from === i
              ? 'z-10 bg-raised shadow-[0_8px_24px_rgb(0_0_0/0.45)]'
              : drag()
                ? 'transition-transform duration-150 motion-reduce:transition-none'
                : ''
          "
          [style.transform]="offset(i)"
          [attr.data-tab]="tab"
        >
          <span data-name class="min-w-0 flex-1 truncate py-2.75">{{ label }}</span>
          @if (first) {
            <span class="row-value shrink-0">Opens first</span>
          }
          @if (!first) {
            <button
              type="button"
              class="sr-only focus-visible:not-sr-only focus-visible:text-accent"
              data-dir="up"
              (click)="step(i, -1)"
            >
              Move {{ label }} up
            </button>
          }
          @if (!last) {
            <button
              type="button"
              class="sr-only focus-visible:not-sr-only focus-visible:text-accent"
              data-dir="down"
              (click)="step(i, 1)"
            >
              Move {{ label }} down
            </button>
          }
          <!-- The handle: drag only; the buttons above do the same for VoiceOver and keys. -->
          <span
            data-handle
            class="grid size-11 shrink-0 cursor-grab touch-none place-items-center text-faint select-none"
            aria-hidden="true"
            (pointerdown)="start($event, i)"
            (pointermove)="move($event)"
            (pointerup)="end($event)"
            (pointercancel)="cancel()"
          >
            <svg lucideGripVertical [size]="20" [strokeWidth]="2.25"></svg>
          </span>
        </li>
      }
    </ul>
    <p class="group-footer">The Library opens on the first tab.</p>
  `,
})
export class LibraryTabsPage {
  private readonly library = inject(LibraryService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly tabLabel = tabLabel;

  private readonly injector = inject(Injector);

  /**
   * Your order. A move shows here at once; the save comes back from Firestore a moment later
   * (and an order changed on another phone replaces it).
   */
  protected readonly order = linkedSignal(() => tabOrder(this.library.settings().libraryTabs));
  protected readonly drag = signal<Drag | null>(null);

  /** Where the drag would drop the row now. */
  private readonly target = computed(() => {
    const d = this.drag();
    return d ? dropIndex(d.from, d.dy, d.rowHeight, this.order().length) : null;
  });

  /** The dragged row follows your finger (within the list); the rows it passes make room. */
  protected offset(i: number): string | null {
    const d = this.drag();
    const to = this.target();
    if (!d || to === null) return null;
    if (i === d.from) {
      const n = this.order().length;
      const dy = Math.min((n - 1 - d.from) * d.rowHeight, Math.max(-d.from * d.rowHeight, d.dy));
      return `translateY(${dy}px)`;
    }
    if (d.from < to && i > d.from && i <= to) return `translateY(${-d.rowHeight}px)`;
    if (to < d.from && i >= to && i < d.from) return `translateY(${d.rowHeight}px)`;
    return null;
  }

  protected start(event: PointerEvent, from: number): void {
    const handle = event.currentTarget as HTMLElement;
    // Keep getting moves even when your finger drifts off the handle.
    handle.setPointerCapture?.(event.pointerId);
    const rowHeight = handle.closest('li')?.getBoundingClientRect().height || 44;
    this.drag.set({ from, startY: event.clientY, dy: 0, rowHeight });
  }

  protected move(event: PointerEvent): void {
    const d = this.drag();
    if (d) this.drag.set({ ...d, dy: event.clientY - d.startY });
  }

  protected end(event: PointerEvent): void {
    this.move(event);
    const d = this.drag();
    const to = this.target();
    this.drag.set(null);
    if (d && to !== null && to !== d.from) this.save(moveTab(this.order(), d.from, to));
  }

  protected cancel(): void {
    this.drag.set(null);
  }

  /** Move up or down one place, keeping focus on that tab's row for the next press. */
  protected step(i: number, by: -1 | 1): void {
    const tab = this.order()[i];
    this.save(moveTab(this.order(), i, i + by));
    // Once the row is drawn in its new place: the same button, or its other one at an end.
    afterNextRender(
      () => {
        const row = this.host.nativeElement.querySelector(`li[data-tab="${tab}"]`);
        const dir = by < 0 ? 'up' : 'down';
        (
          row?.querySelector<HTMLElement>(`button[data-dir="${dir}"]`) ??
          row?.querySelector<HTMLElement>('button[data-dir]')
        )?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Saved to your account at once; the Library then opens on the new first tab. */
  private save(order: LibraryTab[]): void {
    this.order.set(order);
    this.library.saveSettings({ libraryTabs: order });
    forgetLibraryTab();
  }
}
