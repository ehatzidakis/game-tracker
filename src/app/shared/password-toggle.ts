import { Component, model } from '@angular/core';
import { LucideEye, LucideEyeOff } from '@lucide/angular';

/**
 * The eye at the end of a password row (sign-in, sign-up): shows what you typed, or hides it
 * again. The tap doesn't take the focus, so the keyboard stays up.
 */
@Component({
  selector: 'app-password-toggle',
  imports: [LucideEye, LucideEyeOff],
  host: { class: 'contents' },
  template: `
    <button
      type="button"
      class="-my-2 -mr-2 grid size-11 shrink-0 place-items-center text-muted active:opacity-60"
      [attr.aria-label]="shown() ? 'Hide password' : 'Show password'"
      [attr.aria-pressed]="shown()"
      (pointerdown)="$event.preventDefault()"
      (click)="shown.set(!shown())"
    >
      @if (shown()) {
        <svg lucideEyeOff [size]="20" [strokeWidth]="2"></svg>
      } @else {
        <svg lucideEye [size]="20" [strokeWidth]="2"></svg>
      }
    </button>
  `,
})
export class PasswordToggle {
  readonly shown = model(false);
}
