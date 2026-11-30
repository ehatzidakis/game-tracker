import { Injectable, signal } from '@angular/core';
import { remember, remembered } from './remembered';

/** Where the choice is kept. */
export const NAMES_KEY = 'game-names';

/**
 * Settings → Game names, kept on this device: whether grids of cards show names under the covers.
 * While they're off, what was under the name (date, status) is on the cover's foot
 * (.cover-foot in styles.css). List rows keep their names.
 */
@Injectable({ providedIn: 'root' })
export class NamesService {
  readonly shown = signal(remembered(NAMES_KEY, '1', ['0', '1']) === '1');

  set(shown: boolean): void {
    this.shown.set(shown);
    remember(NAMES_KEY, shown ? '1' : '0');
  }
}
