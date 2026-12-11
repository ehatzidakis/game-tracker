import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { BrowseService } from './browse';

function setup() {
  const events = new Subject<unknown>();
  TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { events } }] });
  const browse = TestBed.inject(BrowseService);
  const land = (url: string) => events.next(new NavigationEnd(1, url, url));
  // A navigation with its own id; `back` is the id of the one that wrote the entry it returns to.
  let id = 100;
  const visit = (url: string, back?: number) => {
    id++;
    events.next(
      new NavigationStart(
        id,
        url,
        back ? 'popstate' : 'imperative',
        back ? { navigationId: back } : null,
      ),
    );
    events.next(new NavigationEnd(id, url, url));
    return id;
  };
  return { browse, land, visit };
}

describe('BrowseService', () => {
  it('knows the games either side of the one you tapped', () => {
    const { browse, land } = setup();
    browse.start([1, 2, 3], 2, '/library');
    land('/game/2');
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
    expect(browse.neighbours(1)).toEqual({ prev: null, next: null });
  });

  it('has nothing past either end', () => {
    const { browse } = setup();
    browse.start([1, 2, 3], 1, '/library');
    expect(browse.neighbours(1)).toEqual({ prev: null, next: 2 });
    browse.moved(3);
    expect(browse.neighbours(3)).toEqual({ prev: 2, next: null });
  });

  it('follows a swipe', () => {
    const { browse, land } = setup();
    browse.start([1, 2, 3], 1, '/library');
    land('/game/1');
    browse.moved(2);
    land('/game/2');
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
  });

  it('clears when you land on another game, or leave', () => {
    const { browse, land } = setup();
    browse.start([1, 2, 3], 2, '/library');
    land('/game/2');
    // A DLC link from the page (even one that's in the list).
    land('/game/3');
    expect(browse.neighbours(3)).toEqual({ prev: null, next: null });
    land('/game/2');
    expect(browse.neighbours(2)).toEqual({ prev: null, next: null });
  });

  it('is kept on the game’s trophy list', () => {
    const { browse, land } = setup();
    browse.start([1, 2, 3], 2, '/calendar');
    land('/game/2/trophies');
    land('/game/2');
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
    // Not on a game whose id only starts the same.
    land('/game/21');
    expect(browse.neighbours(2)).toEqual({ prev: null, next: null });
  });

  it('says where you are in the list, following swipes', () => {
    const { browse, land } = setup();
    expect(browse.place()).toBeNull();
    browse.start([7, 8, 9], 8, '/library');
    land('/game/8');
    expect(browse.place()).toEqual({ at: 2, of: 3 });
    browse.moved(9);
    land('/game/9');
    expect(browse.place()).toEqual({ at: 3, of: 3 });
    // A DLC link leaves the list.
    land('/game/20');
    expect(browse.place()).toBeNull();
  });

  it('has no place in a list of one, or for a game not in it', () => {
    const { browse } = setup();
    browse.start([7], 7, '/library');
    expect(browse.place()).toBeNull();
    browse.start([7, 8], 9, '/library');
    expect(browse.place()).toBeNull();
  });

  it('says which game to show after Back, once, and only after a swipe', () => {
    const { browse, land } = setup();
    browse.start([1, 2, 3], 1, '/library');
    land('/game/1');
    expect(browse.takeReveal('/library')).toBeNull();

    browse.start([1, 2, 3], 1, '/library');
    browse.moved(2);
    browse.moved(3);
    land('/library');
    expect(browse.takeReveal('/calendar')).toBeNull();
    expect(browse.takeReveal('/library')).toBe(3);
    expect(browse.takeReveal('/library')).toBeNull();
  });

  it('picks the list back up when you go Back to the game from another page', () => {
    const { browse, visit } = setup();
    browse.start([1, 2, 3], 1, '/calendar');
    visit('/game/1');
    browse.moved(2);
    const onTwo = visit('/game/2');
    visit('/company/5');
    expect(browse.place()).toBeNull();
    const backOnTwo = visit('/game/2', onTwo);
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
    expect(browse.place()).toEqual({ at: 2, of: 3 });
    // Again, after another trip away (Back rewrote the entry under its own id).
    visit('/company/5');
    visit('/game/2', backOnTwo);
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
  });

  it('keeps each game page’s own list when you browse another list in between', () => {
    const { browse, visit } = setup();
    browse.start([1, 2, 3], 2, '/calendar');
    const onTwo = visit('/game/2');
    visit('/company/5');
    browse.start([7, 8], 7, '/company/5');
    visit('/game/7');
    expect(browse.neighbours(7)).toEqual({ prev: null, next: 8 });
    visit('/company/5');
    visit('/game/2', onTwo);
    expect(browse.neighbours(2)).toEqual({ prev: 1, next: 3 });
  });

  it('brings the game you swiped to into view at the list, after a trip away and Back', () => {
    const { browse, visit } = setup();
    browse.start([1, 2, 3], 1, '/calendar');
    visit('/game/1');
    browse.moved(3);
    const onThree = visit('/game/3');
    visit('/company/5');
    visit('/game/3', onThree);
    visit('/calendar');
    expect(browse.takeReveal('/calendar')).toBe(3);
  });

  it('doesn’t pick up a list for a different game in that history entry', () => {
    const { browse, visit } = setup();
    browse.start([1, 2, 3], 1, '/calendar');
    const onOne = visit('/game/1');
    visit('/company/5');
    // After a reload the ids start again: an entry with the same id may be another page.
    visit('/game/9', onOne);
    expect(browse.neighbours(9)).toEqual({ prev: null, next: null });
    expect(browse.place()).toBeNull();
  });
});
