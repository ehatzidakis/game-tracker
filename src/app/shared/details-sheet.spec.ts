import { TestBed } from '@angular/core/testing';
import type { TrackedGame } from '../../../api/_lib/models.js';
import {
  DetailsSheet,
  DetailsSheetOutlet,
  type EditExtras,
  type SheetResult,
  type StatusEdit,
} from './details-sheet';

const game = {
  igdbId: 7,
  name: 'Test Game',
  status: 'backlog',
  completion: null,
  hoursPlayed: null,
  completedAt: null,
  physical: false,
  sold: false,
} as unknown as TrackedGame;

/** The "Edit my data" sheet, open on a game, with Completed picked. */
async function open(
  initial: Partial<TrackedGame> = {},
  edit: Partial<StatusEdit> = {},
  extras?: EditExtras,
) {
  // jsdom has no modal dialogs or scrolling.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  Element.prototype.scrollIntoView ??= () => undefined;

  const fixture = TestBed.createComponent(DetailsSheetOutlet);
  const sheet = TestBed.inject(DetailsSheet);
  let result: SheetResult | null | undefined;
  void sheet
    .edit(
      { ...game, ...initial },
      { purchase: true, hours: false, completed: true },
      '2026-11-28',
      [],
      {
        status: 'completed',
        rating: null,
        released: true,
        hoursFromPsn: true,
        preordered: false,
        ...edit,
      },
      extras,
    )
    .then((r) => (result = r));
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const save = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };
  const click = (target: Element) => {
    (target as HTMLElement).click();
    fixture.detectChanges();
  };
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  return { el, save, click, button, result: () => result };
}

describe('DetailsSheetOutlet', () => {
  describe('the Completed date', () => {
    const done = Date.parse('2026-03-10T20:00:00Z');
    const dateField = (el: HTMLElement) =>
      el.querySelector('input[name="completedOn"]') as HTMLInputElement;

    it('shows when it was completed, and a changed day is saved as set by you', async () => {
      const { el, save, result } = await open({ completion: 'main', completedAt: done });
      expect(dateField(el).value).toBe('2026-03-10');
      dateField(el).value = '2026-03-12';
      save();
      await Promise.resolve();
      expect(result()).toMatchObject({
        completedAt: Date.parse('2026-03-12T12:00:00Z'),
        completedAtManual: true,
      });
    });

    it('saves nothing about the date when it wasn’t changed', async () => {
      const { save, result } = await open({ completion: 'main', completedAt: done });
      save();
      await Promise.resolve();
      expect(result()!.completedAt).toBeUndefined();
      expect(result()!.completedAtManual).toBeUndefined();
    });

    it('says where the date came from, and puts yours back in step with PlayStation', async () => {
      const fromTrophies = await open(
        { completion: 'main', completedAt: done },
        { trophyDated: true },
      );
      expect(fromTrophies.el.textContent).toContain('From your PlayStation trophies');
      TestBed.resetTestingModule();

      const yours = await open(
        { completion: 'main', completedAt: done },
        { trophyDated: true, completedAtManual: true },
      );
      expect(yours.el.textContent).toContain('Set by you');
      yours.click(yours.button('Use PlayStation’s date'));
      yours.save();
      await Promise.resolve();
      expect(yours.result()!.completedAtManual).toBe(false);
      expect(yours.result()!.completedAt).toBeUndefined();
    });

    it('offers DLC no Platinum in How far you got', async () => {
      const { el } = await open({ completion: 'main', completedAt: done }, { dlc: true });
      const choices = [...el.querySelectorAll('[aria-labelledby="sheet-completion-label"] button')];
      expect(choices.map((b) => b.textContent?.trim())).toEqual(['Main story', 'Main + sides']);
    });
  });

  it('says why Save did nothing, by the Save button, and marks the field to fix', async () => {
    const { el, save, click, button, result } = await open();
    save();
    await Promise.resolve();
    expect(result()).toBeUndefined();
    expect(el.querySelector('app-sheet-error')?.textContent).toContain(
      'Pick how far you got before saving.',
    );
    // Right above Save, in the footer that stays on screen.
    const footer = el.querySelector('form > .sticky')!;
    expect(footer.querySelector('app-sheet-error')).not.toBeNull();
    expect(el.querySelector('[data-field="completion"]')!.classList).toContain('field-invalid');

    // Picking how far you got clears it, and then it saves.
    click(button('Main story'));
    expect(el.querySelector('app-sheet-error')).toBeNull();
    expect(el.querySelector('.field-invalid')).toBeNull();
    save();
    await Promise.resolve();
    expect(result()).toMatchObject({ status: 'completed', completion: 'main' });
  });

  it('offers Sold only for a physical copy, and another copy turns Sold off', async () => {
    const { el, click, button } = await open();
    const soldRow = () => el.querySelector('#sheet-sold-label');
    expect(soldRow()).toBeNull();

    click(button('Physical'));
    expect(soldRow()).not.toBeNull();
    const sold = el.querySelector('[aria-labelledby="sheet-sold-label"]')!;
    click(sold);
    expect(sold.getAttribute('aria-checked')).toBe('true');

    click(button('Digital'));
    expect(soldRow()).toBeNull();
    click(button('Physical'));
    expect(
      el.querySelector('[aria-labelledby="sheet-sold-label"]')!.getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('still shows Sold for a game marked sold before it had to be physical', async () => {
    const { el } = await open({ sold: true, physical: false });
    expect(el.querySelector('#sheet-sold-label')).not.toBeNull();
  });

  it('picks the copy, Copy sitting first in the purchase details', async () => {
    const { el, click, button, save, result } = await open({ completion: 'main' });
    const labels = [...el.querySelectorAll('form .row')].map((r) => r.textContent!.trim());
    const copyAt = labels.findIndex((t) => t.startsWith('Copy'));
    expect(labels.findIndex((t) => t.startsWith('Rating'))).toBeLessThan(copyAt);
    expect(labels.findIndex((t) => t.startsWith('Price'))).toBe(copyAt + 1);
    // Nothing picked yet (you haven't said).
    expect(
      el.querySelector('[aria-labelledby="sheet-copy-label"] [aria-checked="true"]'),
    ).toBeNull();

    click(button('Digital'));
    save();
    await Promise.resolve();
    expect(result()).toMatchObject({ copy: 'digital', physical: false });
  });

  it('hides the price, store and date for a subscription, and saves them empty', async () => {
    const { el, click, button, save, result } = await open({
      completion: 'main',
      pricePaid: 70,
      boughtFrom: 'Amazon',
      orderedOn: '2026-01-02',
    });
    click(button('Subscription'));
    expect(el.querySelector('input[name="price"]')).toBeNull();
    expect(el.querySelector('input[name="store"]')).toBeNull();
    expect(el.querySelector('input[name="ordered"]')).toBeNull();
    save();
    await Promise.resolve();
    expect(result()).toMatchObject({
      copy: 'subscription',
      physical: false,
      pricePaid: null,
      boughtFrom: null,
      orderedOn: null,
    });
  });

  it('hides them for a rented game too, which can’t be sold', async () => {
    const { el, click, button, save, result } = await open({
      completion: 'main',
      pricePaid: 70,
      boughtFrom: 'Amazon',
      orderedOn: '2026-01-02',
    });
    click(button('Rent'));
    expect(el.querySelector('input[name="price"]')).toBeNull();
    expect(el.querySelector('input[name="store"]')).toBeNull();
    expect(el.querySelector('input[name="ordered"]')).toBeNull();
    expect(el.querySelector('#sheet-sold-label')).toBeNull();
    save();
    await Promise.resolve();
    expect(result()).toMatchObject({
      copy: 'rent',
      physical: false,
      sold: false,
      pricePaid: null,
      boughtFrom: null,
      orderedOn: null,
    });
  });

  it('reads an older physical copy as Physical, and offers no Subscription or Rent for a pre-order', async () => {
    const { button } = await open({ physical: true });
    expect(button('Physical').getAttribute('aria-checked')).toBe('true');

    const preorder = await open({ preordered: true });
    expect(preorder.button('Subscription')).toBeUndefined();
    expect(preorder.button('Rent')).toBeUndefined();
    expect(preorder.button('Digital')).toBeDefined();
  });

  describe('the card’s artwork', () => {
    const artworks = (current: string | null) => ({
      artworks: { cover: 'c1', choices: ['a1', 'a2'], current },
    });
    const choices = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Artwork"]')] as HTMLButtonElement[];

    it('picks the card’s artwork: the cover or one of the artworks', async () => {
      const { el, click, save, result } = await open({ completion: 'main' }, {}, artworks(null));
      expect(choices(el).map((b) => b.getAttribute('aria-pressed'))).toEqual([
        'true',
        'false',
        'false',
      ]);
      click(choices(el)[1]);
      save();
      await Promise.resolve();
      expect(result()).toMatchObject({ artworkId: 'a1' });
    });

    it('goes back to IGDB’s cover, and saves nothing when untouched', async () => {
      const back = await open({ completion: 'main' }, {}, artworks('a1'));
      expect(choices(back.el)[1].getAttribute('aria-pressed')).toBe('true');
      back.click(choices(back.el)[0]);
      back.save();
      await Promise.resolve();
      expect(back.result()).toMatchObject({ artworkId: null });
      TestBed.resetTestingModule();

      const untouched = await open({ completion: 'main' }, {}, artworks('a1'));
      untouched.save();
      await Promise.resolve();
      expect(untouched.result()).not.toHaveProperty('artworkId');
    });
  });

  describe('the game’s background', () => {
    const both = (current: string | null) => ({
      artworks: { cover: 'c1', choices: ['a1', 'a2'], current: null },
      backgrounds: { choices: ['s1', 's2', 's3'], current },
    });
    const tab = (el: HTMLElement, name: string) =>
      [...el.querySelectorAll('[role=tablist] [role=tab]')].find(
        (t) => t.textContent!.trim() === name,
      ) as HTMLButtonElement | undefined;
    const shots = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Background"]')] as HTMLButtonElement[];
    const arts = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Artwork"]')] as HTMLButtonElement[];

    it('shows Artwork and Background as tabs, Artwork first', async () => {
      const { el, click } = await open({ completion: 'main' }, {}, both(null));
      expect(tab(el, 'Artwork')?.getAttribute('aria-selected')).toBe('true');
      expect(tab(el, 'Background')?.getAttribute('aria-selected')).toBe('false');
      expect(arts(el)).toHaveLength(3);
      expect(shots(el)).toHaveLength(0);
      click(tab(el, 'Background')!);
      expect(tab(el, 'Background')?.getAttribute('aria-selected')).toBe('true');
      expect(arts(el)).toHaveLength(0);
      expect(shots(el).map((b) => b.getAttribute('aria-pressed'))).toEqual([
        'true',
        'false',
        'false',
      ]);
    });

    it('saves the screenshot you pick, and nothing when you keep the one shown', async () => {
      const picked = await open({ completion: 'main' }, {}, both(null));
      picked.click(tab(picked.el, 'Background')!);
      picked.click(shots(picked.el)[2]);
      expect(shots(picked.el)[2].getAttribute('aria-pressed')).toBe('true');
      picked.save();
      await Promise.resolve();
      expect(picked.result()).toMatchObject({ backgroundId: 's3' });
      TestBed.resetTestingModule();

      const kept = await open({ completion: 'main' }, {}, both('s2'));
      kept.click(tab(kept.el, 'Background')!);
      expect(shots(kept.el)[1].getAttribute('aria-pressed')).toBe('true');
      kept.click(shots(kept.el)[1]);
      kept.save();
      await Promise.resolve();
      expect(kept.result()).not.toHaveProperty('backgroundId');
    });

    it('shows only the screenshots, without tabs, for a game with no artworks', async () => {
      const { el } = await open(
        { completion: 'main' },
        {},
        {
          artworks: { cover: 'c1', choices: [], current: null },
          backgrounds: both(null).backgrounds,
        },
      );
      expect(el.querySelector('[role=tablist]')).toBeNull();
      expect(shots(el)).toHaveLength(3);
      expect(el.textContent).toContain('Background');
    });
  });

  describe('a DLC', () => {
    const owned = { status: 'backlog' as const, released: true, hoursFromPsn: false };
    const bought = {
      parentId: 1,
      pricePaid: 4.99,
      orderedOn: '2026-11-01',
      copy: 'physical' as const,
      boughtFrom: 'Amazon',
    };

    it('asks no hours, copy or store, and keeps price and date', async () => {
      // A game opened the same way asks its hours.
      const asGame = await open(bought, owned);
      expect(asGame.el.querySelector('input[name=hours]')).not.toBeNull();
      TestBed.resetTestingModule();

      const { el, save, result } = await open(bought, { ...owned, dlc: true });
      expect(el.querySelector('input[name=hours]')).toBeNull();
      expect(el.querySelector('[aria-labelledby=sheet-copy-label]')).toBeNull();
      expect(el.querySelector('input[name=store]')).toBeNull();
      expect(
        [...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Amazon'),
      ).toBe(false);
      expect(el.querySelector('#sheet-sold-label')).toBeNull();
      save();
      await Promise.resolve();
      expect(result()).toMatchObject({ pricePaid: 4.99, orderedOn: '2026-11-01' });
      for (const key of ['copy', 'physical', 'boughtFrom', 'hoursPlayed', 'sold', 'soldFor']) {
        expect(result()).not.toHaveProperty(key);
      }
    });

    it('pre-orders a DLC without copy or store', async () => {
      const fixture = TestBed.createComponent(DetailsSheetOutlet);
      const sheet = TestBed.inject(DetailsSheet);
      void sheet.askPurchase('preorder', 'Lazarus', '2026-12-08', ['Amazon'], true);
      fixture.detectChanges();
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('input[name=price]')).not.toBeNull();
      expect(el.querySelector('[aria-labelledby=sheet-copy-label]')).toBeNull();
      expect(el.querySelector('input[name=store]')).toBeNull();
    });
  });
});
