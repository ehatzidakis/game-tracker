import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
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
  /** Taps Adjust artwork / Adjust background and waits for the editor, which loads lazily. */
  const adjust = async (text: 'Adjust artwork' | 'Adjust background') => {
    if (!button(text)) click(artRow(el, text === 'Adjust artwork' ? 'artwork' : 'background')!);
    click(button(text));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return {
    el,
    fixture,
    save,
    click,
    button,
    adjust,
    detect: () => fixture.detectChanges(),
    result: () => result,
  };
}

/** A game with artworks and screenshots; `art` overrides the artwork pick and its framing. */
const both = (
  current: string | null,
  art: Partial<NonNullable<EditExtras['artworks']>> = {},
): EditExtras => ({
  artworks: { cover: 'c1', choices: ['a1', 'a2'], current: null, frame: null, ...art },
  backgrounds: { choices: ['s1', 's2', 's3'], current, frame: null },
});
/** The Edit (or Close) button on the Artwork or Background row. */
const artRow = (el: HTMLElement, name: 'artwork' | 'background') =>
  el.querySelector(`button[aria-controls="sheet-${name}"]`) as HTMLButtonElement | null;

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
      artworks: { cover: 'c1', choices: ['a1', 'a2'], current, frame: null },
    });
    const choices = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Artwork"]')] as HTMLButtonElement[];

    it('picks the card’s artwork: the cover or one of the artworks', async () => {
      const { el, click, save, result } = await open({ completion: 'main' }, {}, artworks(null));
      click(artRow(el, 'artwork')!);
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
      back.click(artRow(back.el, 'artwork')!);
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
    const shots = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Background"]')] as HTMLButtonElement[];
    const arts = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Artwork"]')] as HTMLButtonElement[];

    it('keeps Artwork and Background closed until Edit, one open at a time', async () => {
      const { el, click } = await open({ completion: 'main' }, {}, both(null));
      const states = () =>
        (['artwork', 'background'] as const).map((n) => [
          artRow(el, n)!.textContent!.trim(),
          artRow(el, n)!.getAttribute('aria-expanded'),
        ]);
      expect(states()).toEqual([
        ['Edit', 'false'],
        ['Edit', 'false'],
      ]);
      expect([arts(el).length, shots(el).length]).toEqual([0, 0]);
      click(artRow(el, 'artwork')!);
      expect(states()).toEqual([
        ['Close', 'true'],
        ['Edit', 'false'],
      ]);
      expect([arts(el).length, shots(el).length]).toEqual([3, 0]);
      click(artRow(el, 'background')!);
      expect(states()).toEqual([
        ['Edit', 'false'],
        ['Close', 'true'],
      ]);
      expect(arts(el)).toHaveLength(0);
      expect(shots(el).map((b) => b.getAttribute('aria-pressed'))).toEqual([
        'true',
        'false',
        'false',
      ]);
      click(artRow(el, 'background')!);
      expect([arts(el).length, shots(el).length]).toEqual([0, 0]);
    });

    it('closes them again the next time the sheet opens', async () => {
      const first = await open({ completion: 'main' }, {}, both(null));
      first.click(artRow(first.el, 'background')!);
      first.click(first.button('Cancel'));
      const extras = both(null);
      const sheet = TestBed.inject(DetailsSheet);
      const fields = { purchase: false, hours: false, completed: false };
      void sheet.edit(game, fields, '2026-11-28', [], undefined, extras);
      first.detect();
      await first.fixture.whenStable();
      first.detect();
      expect(artRow(first.el, 'background')!.getAttribute('aria-expanded')).toBe('false');
    });

    it('holds the pictures in the same box, one or many, with Adjust under it', async () => {
      const { el, click, button } = await open(
        { completion: 'main' },
        {},
        { backgrounds: { choices: ['s1'], current: null, frame: null } },
      );
      click(artRow(el, 'background')!);
      const box = el.querySelector('.art-box')!;
      expect(box.contains(shots(el)[0])).toBe(true);
      expect(box.contains(button('Adjust background'))).toBe(false);
    });

    it('still saves a pick whose row was closed again', async () => {
      const { el, click, save, result } = await open({ completion: 'main' }, {}, both(null));
      click(artRow(el, 'background')!);
      click(shots(el)[2]);
      click(artRow(el, 'background')!);
      save();
      await Promise.resolve();
      expect(result()).toMatchObject({ backgroundId: 's3' });
    });

    it('saves the screenshot you pick, and nothing when you keep the one shown', async () => {
      const picked = await open({ completion: 'main' }, {}, both(null));
      picked.click(artRow(picked.el, 'background')!);
      picked.click(shots(picked.el)[2]);
      expect(shots(picked.el)[2].getAttribute('aria-pressed')).toBe('true');
      picked.save();
      await Promise.resolve();
      expect(picked.result()).toMatchObject({ backgroundId: 's3' });
      TestBed.resetTestingModule();

      const kept = await open({ completion: 'main' }, {}, both('s2'));
      kept.click(artRow(kept.el, 'background')!);
      expect(shots(kept.el)[1].getAttribute('aria-pressed')).toBe('true');
      kept.click(shots(kept.el)[1]);
      kept.save();
      await Promise.resolve();
      expect(kept.result()).not.toHaveProperty('backgroundId');
    });

    it('keeps the cover as the only artwork, beside Background, for a game with no artworks', async () => {
      const { el, click } = await open(
        { completion: 'main' },
        {},
        {
          artworks: { cover: 'c1', choices: [], current: null, frame: null },
          backgrounds: both(null).backgrounds,
        },
      );
      click(artRow(el, 'artwork')!);
      expect(arts(el).map((b) => b.getAttribute('aria-label'))).toEqual(['Artwork: IGDB cover']);
      click(artRow(el, 'background')!);
      expect(shots(el)).toHaveLength(3);
    });

    it('shows only the Background row for a game with no cover or artworks', async () => {
      const { el, click } = await open(
        { completion: 'main' },
        {},
        {
          artworks: { cover: null, choices: [], current: null, frame: null },
          backgrounds: both(null).backgrounds,
        },
      );
      expect(artRow(el, 'artwork')).toBeNull();
      click(artRow(el, 'background')!);
      expect(shots(el)).toHaveLength(3);
    });
  });

  describe('framing the art', () => {
    const arts = (el: HTMLElement) =>
      [...el.querySelectorAll('button[aria-label^="Artwork"]')] as HTMLButtonElement[];
    const zoomRange = (el: HTMLElement) =>
      el.querySelector('input[aria-label="Zoom"]') as HTMLInputElement;
    const zoomTo = (sheet: Awaited<ReturnType<typeof open>>, value: string) => {
      zoomRange(sheet.el).value = value;
      zoomRange(sheet.el).dispatchEvent(new Event('input'));
      sheet.detect();
    };

    it('adjusts the picked artwork and saves its framing', async () => {
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1' }));
      await sheet.adjust('Adjust artwork');
      expect(sheet.el.querySelector('app-art-adjust')).not.toBeNull();
      expect(arts(sheet.el)).toHaveLength(0);
      zoomTo(sheet, '2');
      sheet.click(sheet.button('Done'));
      expect(sheet.el.querySelector('app-art-adjust')).toBeNull();
      expect(arts(sheet.el)).toHaveLength(3);
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()!.artworkFrame).toEqual({ id: 'a1', x: 0.5, y: 0.5, zoom: 2 });
    });

    it('frames the cover of a game with only a cover', async () => {
      const sheet = await open(
        { completion: 'main' },
        {},
        {
          artworks: { cover: 'c1', choices: [], current: null, frame: null },
          backgrounds: { choices: [], current: null, frame: null },
        },
      );
      expect(artRow(sheet.el, 'background')).toBeNull();
      await sheet.adjust('Adjust artwork');
      zoomTo(sheet, '2');
      sheet.click(sheet.button('Done'));
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()!.artworkFrame).toEqual({ id: 'c1', x: 0.5, y: 0.5, zoom: 2 });
    });

    it('frames the first screenshot when no background is picked', async () => {
      const sheet = await open({ completion: 'main' }, {}, both(null));
      sheet.click(artRow(sheet.el, 'background')!);
      await sheet.adjust('Adjust background');
      zoomTo(sheet, '2');
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()!.backgroundFrame!.id).toBe('s1');
    });

    it('Reset removes a saved framing', async () => {
      const frame = { id: 'a1', x: 0.2, y: 0.5, zoom: 2 };
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1', frame }));
      await sheet.adjust('Adjust artwork');
      sheet.click(sheet.button('Reset'));
      sheet.click(sheet.button('Done'));
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()!.artworkFrame).toBeNull();
    });

    it('saves no framing when untouched, and drops it with another pick', async () => {
      const untouched = await open({ completion: 'main' }, {}, both(null));
      untouched.save();
      await Promise.resolve();
      expect(untouched.result()).not.toHaveProperty('artworkFrame');
      TestBed.resetTestingModule();

      const frame = { id: 'a1', x: 0.2, y: 0.5, zoom: 2 };
      const other = await open({ completion: 'main' }, {}, both(null, { current: 'a1', frame }));
      other.click(artRow(other.el, 'artwork')!);
      other.click(arts(other.el)[2]);
      await other.adjust('Adjust artwork');
      expect(zoomRange(other.el).value).toBe('1');
    });

    it('loads the editor lazily, holding its frame’s space meanwhile', async () => {
      TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1' }));
      sheet.click(artRow(sheet.el, 'artwork')!);
      sheet.click(sheet.button('Adjust artwork'));
      const [artBlock] = await sheet.fixture.getDeferBlocks();
      expect(artBlock).toBeDefined();
      await artBlock.render(DeferBlockState.Placeholder);
      expect(sheet.el.querySelector('app-art-adjust')).toBeNull();
      const artBox = sheet.el.querySelector<HTMLElement>('.art-adjust-placeholder')!;
      expect(artBox.classList).toContain('w-2/3');
      expect(artBox.style.getPropertyValue('--aspect')).toBe('0.75');
      await artBlock.render(DeferBlockState.Complete);
      expect(sheet.el.querySelector('app-art-adjust')).not.toBeNull();
      expect(sheet.el.querySelector('.art-adjust-placeholder')).toBeNull();

      sheet.click(sheet.button('Done'));
      sheet.click(artRow(sheet.el, 'background')!);
      sheet.click(sheet.button('Adjust background'));
      const [bgBlock] = await sheet.fixture.getDeferBlocks();
      await bgBlock.render(DeferBlockState.Placeholder);
      const bgBox = sheet.el.querySelector<HTMLElement>('.art-adjust-placeholder')!;
      expect(bgBox.classList).not.toContain('w-2/3');
      expect(Number(bgBox.style.getPropertyValue('--aspect'))).toBeCloseTo(
        window.innerWidth / 300,
        3,
      );
    });

    it('keeps the saved framing of an art picked again after adjusting another', async () => {
      const frame = { id: 'a1', x: 0.2, y: 0.5, zoom: 1.5 };
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1', frame }));
      sheet.click(artRow(sheet.el, 'artwork')!);
      sheet.click(arts(sheet.el)[2]);
      await sheet.adjust('Adjust artwork');
      zoomTo(sheet, '2');
      sheet.click(sheet.button('Done'));
      sheet.click(arts(sheet.el)[1]);
      await sheet.adjust('Adjust artwork');
      expect(zoomRange(sheet.el).value).toBe('1.5');
      sheet.click(sheet.button('Done'));
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()).not.toHaveProperty('artworkFrame');
      expect(sheet.result()).not.toHaveProperty('artworkId');
    });

    it('keeps the saved framing of an art picked again after resetting another', async () => {
      const frame = { id: 'a1', x: 0.2, y: 0.5, zoom: 1.5 };
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1', frame }));
      sheet.click(artRow(sheet.el, 'artwork')!);
      sheet.click(arts(sheet.el)[2]);
      await sheet.adjust('Adjust artwork');
      sheet.click(sheet.button('Reset'));
      sheet.click(sheet.button('Done'));
      sheet.click(arts(sheet.el)[1]);
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()).not.toHaveProperty('artworkFrame');
    });

    it('keeps the saved framing of a screenshot picked again after adjusting another', async () => {
      const shots = (el: HTMLElement) =>
        [...el.querySelectorAll('button[aria-label^="Background"]')] as HTMLButtonElement[];
      const extras = both(null);
      extras.backgrounds!.frame = { id: 's1', x: 0.5, y: 0.3, zoom: 1.5 };
      const sheet = await open({ completion: 'main' }, {}, extras);
      sheet.click(artRow(sheet.el, 'background')!);
      sheet.click(shots(sheet.el)[1]);
      await sheet.adjust('Adjust background');
      zoomTo(sheet, '2');
      sheet.click(sheet.button('Done'));
      sheet.click(shots(sheet.el)[0]);
      await sheet.adjust('Adjust background');
      expect(zoomRange(sheet.el).value).toBe('1.5');
      sheet.click(sheet.button('Done'));
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()).not.toHaveProperty('backgroundFrame');
    });

    it('saves no framing when Adjust is closed untouched', async () => {
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1' }));
      await sheet.adjust('Adjust artwork');
      sheet.click(sheet.button('Done'));
      sheet.save();
      await Promise.resolve();
      expect(sheet.result()).not.toHaveProperty('artworkFrame');
    });

    it('Cancel drops a framing made in Adjust', async () => {
      const sheet = await open({ completion: 'main' }, {}, both(null, { current: 'a1' }));
      await sheet.adjust('Adjust artwork');
      zoomTo(sheet, '2');
      sheet.click(sheet.button('Done'));
      sheet.click(sheet.button('Cancel'));
      await Promise.resolve();
      expect(sheet.result()).toBeNull();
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
