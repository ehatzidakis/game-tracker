import {
  afterNextRender,
  afterRenderEffect,
  effect,
  untracked,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/**
 * A description clamped to 3 lines in 15px muted text, with a Tint Blue More under it only when
 * the text really runs past those lines (measured, so paragraph breaks and phone widths count,
 * not the number of characters). More shows the whole text.
 */
@Component({
  selector: 'app-clamped-text',
  host: { class: 'block' },
  template: `
    <p
      #para
      class="text-[15px] leading-5 whitespace-pre-line text-muted"
      [class.line-clamp-3]="!whole()"
    >
      {{ text() }}
    </p>
    @if (!whole() && overflows()) {
      <button
        type="button"
        class="mt-1 text-[15px] leading-5 text-accent active:opacity-60"
        (click)="whole.set(true)"
      >
        More
      </button>
    }
  `,
})
export class ClampedText {
  readonly text = input.required<string>();

  protected readonly whole = signal(false);
  protected readonly overflows = signal(false);
  private readonly para = viewChild.required<ElementRef<HTMLElement>>('para');

  constructor() {
    const destroyRef = inject(DestroyRef);
    const measure = () => {
      const p = this.para().nativeElement;
      this.overflows.set(p.scrollHeight > p.clientHeight + 1);
    };
    // A new text (another character on the same page) starts clamped again.
    effect(() => {
      this.text();
      untracked(() => this.whole.set(false));
    });
    afterRenderEffect(() => {
      this.text();
      if (!this.whole()) measure();
    });
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      // A turned phone or a font that loads late changes what fits.
      const observer = new ResizeObserver(() => {
        if (!this.whole()) measure();
      });
      observer.observe(this.para().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
