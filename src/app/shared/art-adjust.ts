import { Component, computed, input, linkedSignal, output } from '@angular/core';
import type { ArtFrame } from '../../../api/_lib/models.js';
import { frameStyle, newFrame, panFrame, ZOOM_MAX, zoomFrame } from '../core/art-frame';

/**
 * Moves and zooms a picked image inside the frame it's shown in (the card's 3:4, the banner's
 * strip): drag with one finger, pinch with two, or use the slider. Every change is emitted; a
 * framing back at the centre and unzoomed is emitted as null (nothing to save).
 */
@Component({
  selector: 'app-art-adjust',
  host: { class: 'block' },
  template: `
    <!-- touch-action none on the frame only: a gesture in it never scrolls or zooms the page. -->
    <div
      class="relative mx-auto overflow-hidden rounded-[6px] bg-raised"
      [class.w-2/3]="aspect() < 1"
      [style.aspect-ratio]="aspect()"
      style="touch-action: none"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="up($event)"
    >
      <img
        [src]="src()"
        [style]="style()"
        alt=""
        draggable="false"
        class="size-full object-cover select-none"
        (load)="loaded($event)"
      />
      <!-- Hairline edge, as on the cover. -->
      <span
        class="pointer-events-none absolute inset-0 rounded-[inherit] ring-[0.5px] ring-white/15 ring-inset"
        aria-hidden="true"
      ></span>
    </div>
    <input
      type="range"
      class="look-slider mt-1"
      aria-label="Zoom"
      min="1"
      [max]="zoomMax"
      step="0.01"
      [value]="current().zoom"
      [style.--fill]="(current().zoom - 1) / (zoomMax - 1)"
      (input)="slide($event)"
    />
    <div class="flex justify-between">
      <button
        type="button"
        class="py-1 text-[17px] text-accent-raised active:opacity-60"
        (click)="reset()"
      >
        Reset
      </button>
      <button
        type="button"
        class="py-1 text-[17px] font-semibold text-accent-raised active:opacity-60"
        (click)="done.emit()"
      >
        Done
      </button>
    </div>
  `,
})
export class ArtAdjust {
  readonly src = input.required<string>();
  readonly imageId = input.required<string>();
  /** The frame's width ÷ height: 3/4 for the card, the banner's for the background. */
  readonly aspect = input.required<number>();
  /** The framing to start from; null: centred and unzoomed. */
  readonly frame = input<ArtFrame | null>(null);
  readonly frameChange = output<ArtFrame | null>();
  readonly done = output<void>();

  protected readonly zoomMax = ZOOM_MAX;
  /** The framing being edited: the input, clamped to 1–3×, then each change on top of it. */
  protected readonly current = linkedSignal(() => {
    const frame = this.frame() ?? newFrame(this.imageId());
    return zoomFrame(frame, frame.zoom);
  });
  protected readonly style = computed(() => frameStyle(this.current()));
  /** The image's own size, once loaded (until then a drag moves nothing). */
  private readonly natural = linkedSignal<string, { w: number; h: number } | null>({
    source: this.src,
    computation: () => null,
  });
  /** Where each finger on the frame is now. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** A pinch's start: the fingers' distance and the zoom then. */
  private pinch: { distance: number; zoom: number } | null = null;

  protected loaded(event: Event): void {
    const img = event.target as HTMLImageElement;
    this.natural.set({ w: img.naturalWidth, h: img.naturalHeight });
  }

  protected down(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.startPinch();
  }

  protected move(event: PointerEvent): void {
    const last = this.pointers.get(event.pointerId);
    if (!last) return;
    event.preventDefault();
    const now = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, now);
    if (this.pinch) {
      // Fingers that went down on the same spot: the pinch starts once they're apart.
      if (this.pinch.distance === 0) return this.startPinch();
      const zoom = (this.pinch.zoom * this.distance()) / this.pinch.distance;
      return this.change(zoomFrame(this.current(), zoom));
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const box = { w: rect.width, h: rect.height };
    this.change(panFrame(this.current(), now.x - last.x, now.y - last.y, box, this.natural()));
  }

  /** A finger lifted: a pinch starts over with those left; one left drags on from where it is. */
  protected up(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    this.startPinch();
  }

  protected slide(event: Event): void {
    this.change(zoomFrame(this.current(), Number((event.target as HTMLInputElement).value)));
  }

  protected reset(): void {
    this.current.set(newFrame(this.imageId()));
    this.frameChange.emit(null);
  }

  /** With two fingers or more on the frame, a pinch measured from here; else none. */
  private startPinch(): void {
    this.pinch =
      this.pointers.size >= 2 ? { distance: this.distance(), zoom: this.current().zoom } : null;
  }

  /** Between the first two fingers on the frame. */
  private distance(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private change(frame: ArtFrame): void {
    const was = this.current();
    if (frame.x === was.x && frame.y === was.y && frame.zoom === was.zoom) return;
    this.current.set(frame);
    const centred = frame.x === 0.5 && frame.y === 0.5 && frame.zoom === 1;
    this.frameChange.emit(centred ? null : frame);
  }
}
