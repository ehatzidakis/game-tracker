import { Injectable, signal } from '@angular/core';
import { remember, remembered } from './remembered';

/**
 * The app's theme: its background (the ground), the greys stepped up from it and its accent,
 * chosen in Settings → Theme and kept on this device. Each palette lives in styles.css under
 * [data-ground="…"]; Black has no attribute on <html> (the tokens' own values). Black and Slate
 * are plain; the rest are gradients that fill the whole screen (<html data-gradient>), with their
 * own accent. All stay dark and the gradients start black at the top: the iPhone status bar is
 * always black in the home-screen app, so anything lighter would leave a band there.
 */
export type Ground =
  | 'black'
  | 'slate'
  | 'arcade'
  | 'synthwave'
  | 'plasma'
  | 'frost'
  | 'toxic'
  | 'inferno'
  | 'treasure'
  | 'rgb';

export interface GroundOption {
  key: Ground;
  label: string;
  /** What it looks like, for screen readers (the Theme screen's tiles show it). */
  hint: string;
  /** The page colour. */
  ground: string;
  /** Gradients only: their brightest colour, which game art over them is dimmed against. */
  peak?: string;
  /** Its secondary text colour, if not the usual grey (game art keeps 4.5:1 against it). */
  muted?: string;
}

/** Secondary text on Black and Slate (--color-muted in styles.css). */
export const MUTED = '#98989f';

export const GROUNDS: readonly GroundOption[] = [
  { key: 'black', label: 'Black', hint: 'True black', ground: '#000000' },
  { key: 'slate', label: 'Slate', hint: 'Cool blue-grey', ground: '#16181c' },
  {
    key: 'arcade',
    label: 'Arcade',
    hint: 'Grape and hot pink',
    ground: '#120a1f',
    peak: '#73105e',
    muted: '#c2b4de',
  },
  {
    key: 'synthwave',
    label: 'Synthwave',
    hint: 'Night sky over a magenta sunset',
    ground: '#0f0a26',
    peak: '#8b2451',
    muted: '#cbc7ec',
  },
  {
    key: 'plasma',
    label: 'Plasma',
    hint: 'Electric blue and violet',
    ground: '#0a0b24',
    peak: '#0d4274',
    muted: '#b8bee8',
  },
  {
    key: 'frost',
    label: 'Frost',
    hint: 'Navy and ice blue',
    ground: '#06111c',
    peak: '#094f64',
    muted: '#bcd2df',
  },
  {
    key: 'toxic',
    label: 'Toxic',
    hint: 'Black and acid green',
    ground: '#07110a',
    peak: '#26540e',
    muted: '#bad4bf',
  },
  {
    key: 'inferno',
    label: 'Inferno',
    hint: 'Crimson and embers',
    ground: '#150706',
    peak: '#8e250e',
    muted: '#e2c6bb',
  },
  {
    key: 'treasure',
    label: 'Treasure',
    hint: 'Bronze and gold',
    ground: '#120d05',
    peak: '#6e4207',
    muted: '#dacbab',
  },
  {
    key: 'rgb',
    label: 'RGB',
    hint: 'Red, violet, blue, teal and green',
    ground: '#0c0c12',
    peak: '#0f4926',
    muted: '#c2c2d0',
  },
];

/** Where the choice is kept; index.html reads the same key before the app starts (no flash). */
export const GROUND_KEY = 'ground';

/**
 * The browser's theme colour (the status bar on Android): the same as the top of the screen, which
 * is the page colour in every theme (the gradients start in it too).
 */
export function themeColour(option: GroundOption): string {
  return option.ground;
}

/** Sets the palette on <html> and the browser's theme colour to match. */
export function applyGround(ground: Ground): void {
  const root = document.documentElement;
  const option = GROUNDS.find((g) => g.key === ground) ?? GROUNDS[0];
  if (option.key === 'black') delete root.dataset['ground'];
  else root.dataset['ground'] = option.key;
  if (option.peak) root.dataset['gradient'] = '';
  else delete root.dataset['gradient'];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColour(option));
}

@Injectable({ providedIn: 'root' })
export class GroundService {
  readonly current = signal<Ground>(
    remembered<Ground>(
      GROUND_KEY,
      'black',
      GROUNDS.map((g) => g.key),
    ),
  );

  constructor() {
    applyGround(this.current());
  }

  set(ground: Ground): void {
    this.current.set(ground);
    remember(GROUND_KEY, ground);
    applyGround(ground);
  }
}
