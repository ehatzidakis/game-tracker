import { Injectable, signal } from '@angular/core';

/**
 * What the three dots in the game screen's top bar do. The bar is the shell's, so the game screen
 * sets its action here ("Edit my data") while there is one: null, and there are no dots.
 */
@Injectable({ providedIn: 'root' })
export class PageAction {
  readonly action = signal<{ label: string; run: () => void } | null>(null);
}
