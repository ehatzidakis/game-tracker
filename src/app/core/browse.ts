import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** A list you opened games from, in the order you saw them. */
interface List {
  ids: readonly number[];
  /** The list's address, the game you tapped there and the last one you swiped to. */
  fromUrl: string | null;
  tapped: number;
  last: number;
}

/** A game's page in the history and the list you were browsing on it. */
interface Spot {
  list: List;
  game: number;
}

/** How many game pages in the history remember their list. */
const REMEMBERED = 50;

/**
 * Swiping between games: the list you opened a game from (a Library tab, the Calendar, Now playing,
 * a grid of cards like an event's games shown or a company's games) hands its games over here, in
 * the order you saw them, when you tap one. The game's page then swipes to the games either side.
 *
 * Landing on any other page, another game included, stops it, but each game page in the history
 * remembers its list: going Back to it (from a developer's page, say) swipes through the list
 * again. Its trophy list keeps it too. Kept in memory only, so a reload ends it.
 */
@Injectable({ providedIn: 'root' })
export class BrowseService {
  /** Where you are now; null when not browsing. */
  private readonly spot = signal<Spot | null>(null);
  /** The list you browsed last, kept after you leave it so Back to it can bring a game into view. */
  private list: List | null = null;
  /** Each game page's spot, by the id of the navigation that last wrote its history entry. */
  private readonly spots = new Map<number, Spot>();
  /** Where a tap or a swipe is taking you, until you land there. */
  private pending: Spot | null = null;
  /** Back or Forward is underway, to the history entry written by this navigation. */
  private restoring: number | null = null;

  /** Where you are in the list (from 1), for the game page's counter; null if there's no list. */
  readonly place = computed(() => {
    const spot = this.spot();
    if (!spot) return null;
    const at = spot.list.ids.indexOf(spot.game);
    // A list of one has nothing to swipe to, so it has no counter.
    return at >= 0 && spot.list.ids.length > 1 ? { at: at + 1, of: spot.list.ids.length } : null;
  });

  constructor() {
    inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.restoring = event.restoredState?.navigationId ?? null;
      } else if (event instanceof NavigationEnd) {
        this.landed(event.id, event.urlAfterRedirects);
      }
    });
  }

  /** You tapped `id` in a list showing `ids`, at the address `fromUrl`. */
  start(ids: readonly number[], id: number, fromUrl: string): void {
    this.list = { ids: [...ids], fromUrl, tapped: id, last: id };
    this.go({ list: this.list, game: id });
  }

  /** The games either side of `id` in the list; both null when you aren't browsing at `id`. */
  neighbours(id: number): { prev: number | null; next: number | null } {
    const spot = this.spot();
    const at = spot?.game === id ? spot.list.ids.indexOf(id) : -1;
    if (!spot || at < 0) return { prev: null, next: null };
    return { prev: spot.list.ids[at - 1] ?? null, next: spot.list.ids[at + 1] ?? null };
  }

  /** A swipe moved you to `id`. */
  moved(id: number): void {
    const list = this.spot()?.list ?? this.list;
    if (!list) return;
    list.last = id;
    this.go({ list, game: id });
  }

  private go(spot: Spot): void {
    this.pending = spot;
    this.spot.set(spot);
  }

  /** A navigation (`id`) ended at `url`: carry on with the list, pick it back up, or stop. */
  private landed(id: number, url: string): void {
    const game = gameOf(url);
    const now = this.spot();
    const restored = this.restoring === null ? undefined : this.spots.get(this.restoring);
    let spot: Spot | null = null;
    if (this.pending && game === this.pending.game) spot = this.pending;
    else if (restored && game === restored.game) spot = restored;
    // The game's trophy list, and back from it.
    else if (now && onGame(url, now.game)) spot = now;
    this.pending = null;
    if (this.restoring !== null) this.spots.delete(this.restoring);
    this.restoring = null;

    this.spot.set(spot);
    if (!spot) return;
    this.list = spot.list;
    if (game === null) return;
    // Back and Forward rewrite the entry under the new navigation's id: remember it by that.
    this.spots.set(id, spot);
    if (this.spots.size > REMEMBERED) this.spots.delete(this.spots.keys().next().value!);
  }

  /**
   * Back at the list's address: the game to bring into view (the last one you swiped to), once.
   * Null if you didn't swipe away from the one you tapped (the list's own scroll is right then).
   */
  takeReveal(url: string): number | null {
    const list = this.list;
    if (!list || url !== list.fromUrl || list.last === list.tapped) return null;
    list.fromUrl = null;
    return list.last;
  }
}

/** The game whose page this is (not its trophy list), or null. */
function gameOf(url: string): number | null {
  const match = /^\/game\/(\d+)$/.exec(url.split(/[?#]/)[0]);
  return match ? Number(match[1]) : null;
}

/** The address is this game's page, or one under it (its trophy list). */
function onGame(url: string, id: number): boolean {
  const path = url.split(/[?#]/)[0];
  return path === `/game/${id}` || path.startsWith(`/game/${id}/`);
}
