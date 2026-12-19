import { Component, computed, input } from '@angular/core';
import { frameFor, type ArtFrame } from '../../../api/_lib/models.js';
import { frameStyle, ZOOM_MAX } from '../core/art-frame';
import { coverUrl, type ImageSize } from '../core/igdb';

/** A game's box art, or its name on a plain tile when IGDB has no cover. */
@Component({
  selector: 'app-cover',
  host: { class: 'block relative aspect-[3/4] overflow-hidden rounded-[6px] bg-raised' },
  template: `
    @if (src(); as url) {
      <img
        [src]="url"
        [style]="style()"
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
  /** Your framing of the image; drawn only while it is for this coverId. */
  readonly frame = input<ArtFrame | null>(null);
  private readonly applied = computed(() => frameFor(this.frame(), this.coverId()));
  protected readonly style = computed(() => frameStyle(this.applied()));
  protected readonly src = computed(() => {
    const id = this.coverId();
    if (!id) return null;
    // Zoomed past 1.5×, the image is stretched enough to need the next size up (one step only).
    // Artworks stay in the screenshot family, which keeps the 16:9 crop the editor shows.
    const zoomed = Math.min(this.applied()?.zoom ?? 1, ZOOM_MAX) > 1.5;
    const small = this.size() === 'cover_small';
    if (!this.artwork()) {
      if (!zoomed) return coverUrl(id, this.size());
      return coverUrl(id, small ? 'cover_big' : '720p');
    }
    if (zoomed) return coverUrl(id, small ? 'screenshot_big' : 'screenshot_huge');
    return coverUrl(id, small ? 'screenshot_med' : 'screenshot_big');
  });
}
