import { Component, inject } from '@angular/core';
import { LucideCheck } from '@lucide/angular';
import { GROUNDS, GroundService } from '../../core/ground';
import { WallpaperService } from '../../core/wallpaper';

/**
 * Settings → Theme: the app's background and colours. Tall tiles, three a row, each a small
 * screen drawn in that theme (its gradient, a list, its accent on the tab bar); tapping one uses
 * it at once, behind this screen too. A wallpaper covers the theme's background but keeps its
 * colours, so the screen says so and can remove it.
 */
@Component({
  selector: 'app-theme',
  imports: [LucideCheck],
  template: `
    <h1 class="large-title">Theme</h1>

    @if (wallpaper.option(); as w) {
      <p class="group-footer px-0!">
        Your wallpaper ({{ w.label }}) covers the theme’s background. Its colours still apply.
      </p>
      <button
        type="button"
        class="min-h-11 text-[15px] text-accent active:opacity-60"
        (click)="wallpaper.clear()"
      >
        Remove wallpaper
      </button>
    }

    <ul class="mt-4 grid grid-cols-3 gap-x-3 gap-y-4" role="radiogroup" aria-label="Theme">
      @for (o of grounds; track o.key) {
        @let chosen = ground.current() === o.key;
        <li>
          <button
            type="button"
            role="radio"
            class="block w-full text-left active:opacity-70"
            [attr.aria-checked]="chosen"
            [attr.aria-label]="o.label + ', ' + o.hint"
            (click)="ground.set(o.key)"
          >
            <!-- data-ground gives everything inside it that theme's colours. -->
            <span
              class="relative block aspect-9/16 overflow-hidden rounded-[10px] ring-[0.5px] ring-white/15"
              [class]="chosen ? 'ring-2! ring-accent!' : ''"
              [attr.data-ground]="o.key"
              aria-hidden="true"
            >
              <span class="theme-tile absolute inset-0"></span>
              <span class="absolute top-3.5 left-2.5 h-1.5 w-9 rounded-full bg-label"></span>
              <span class="absolute inset-x-2.5 top-9 block rounded-[5px] bg-group p-1.5">
                <span class="block h-1 w-6 rounded-full bg-accent"></span>
                <span class="mt-1.5 block h-1 w-10 rounded-full bg-muted"></span>
              </span>
              <span
                class="absolute inset-x-2.5 bottom-2.5 grid h-4 grid-cols-4 place-items-center rounded-full bg-raised px-1"
              >
                <span class="size-1.5 rounded-full bg-accent"></span>
                <span class="size-1.5 rounded-full bg-muted"></span>
                <span class="size-1.5 rounded-full bg-muted"></span>
                <span class="size-1.5 rounded-full bg-muted"></span>
              </span>
              @if (chosen) {
                <span
                  class="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-accent-fill text-white"
                >
                  <svg lucideCheck [size]="15" [strokeWidth]="3"></svg>
                </span>
              }
            </span>
            <span class="mt-1.5 block text-[13px] leading-4">{{ o.label }}</span>
          </button>
        </li>
      }
    </ul>
    <p class="group-footer px-0! pt-4!">On this phone only.</p>
  `,
})
export class ThemePage {
  protected readonly ground = inject(GroundService);
  protected readonly wallpaper = inject(WallpaperService);
  protected readonly grounds = GROUNDS;
}
