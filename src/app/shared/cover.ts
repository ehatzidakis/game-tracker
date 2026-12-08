import { Component, computed, input } from '@angular/core';
import { coverUrl, type ImageSize } from '../core/igdb';

/** A game's box art, or its name on a plain tile when IGDB has no cover. */
@Component({
  selector: 'app-cover',
  host: { class: 'block relative aspect-[3/4] overflow-hidden rounded-[6px] bg-raised' },
  template: `
    @if (src(); as url) {
      <img
        [src]="url"
        alt=""
        [attr.loading]="eager() ? null : 'lazy'"
        decoding="async"
        class="size-full object-cover"
        [class.grayscale]="dim()"
        [class.opacity-45]="dim()"
      />
    } @else {
      <span
        class="absolute inset-0 grid place-items-center p-2 text-center text-[12px] leading-4 tracking-normal text-muted"
        [class.grayscale]="dim()"
        [class.opacity-45]="dim()"
      >
        {{ name() }}
      </span>
    }
    <!-- Hairline edge so dark covers don't melt into the black page. -->
    <span
      class="pointer-events-none absolute inset-0 rounded-[inherit] ring-[0.5px] ring-white/15 ring-inset"
      aria-hidden="true"
    ></span>
    <ng-content />
  `,
})
export class Cover {
  readonly coverId = input<string | null | undefined>(null);
  readonly name = input('');
  /**
   * Greyed out and faded (a cancelled game): the art only, so badges and the text on its foot
   * stay readable, as on the card grid.
   */
  readonly dim = input(false);
  readonly size = input<ImageSize>('cover_big');
  readonly eager = input(false);
  /**
   * coverId is an artwork (mostly wide key art, which you picked for the card): loaded at a
   * screenshot size, big enough to stay sharp once cropped to the card.
   */
  readonly artwork = input(false);
  protected readonly src = computed(() => {
    const id = this.coverId();
    if (!id) return null;
    if (!this.artwork()) return coverUrl(id, this.size());
    return coverUrl(id, this.size() === 'cover_small' ? 'screenshot_med' : 'screenshot_big');
  });
}
