import { TestBed } from '@angular/core/testing';
import type { PricePoint } from '../../../../api/_lib/models.js';
import { PriceGraph, priceGraph, priceReadout } from './price-graph';

const DAY = 86_400_000;
const t0 = Date.UTC(2026, 11, 19, 12);
/** Newest first, as stored. */
const history = (...points: PricePoint[]) => [...points].reverse();
const at = (days: number, final: number | null, plusFinal: number | null = null): PricePoint => ({
  at: t0 + days * DAY,
  final,
  plusFinal,
});

describe('priceGraph', () => {
  it('steps down once for one sale and runs on to today', () => {
    const g = priceGraph(history(at(0, 1999), at(2, 1499)), null, t0 + 3 * DAY);
    expect(g.price.match(/V/g)).toHaveLength(1);
    expect(g.price.startsWith('M0 ')).toBe(true);
    expect(g.price.endsWith('H320')).toBe(true);
    expect(g.from).toBe('19 Dec');
    expect(g.to).toBe('Today');
  });

  it('breaks the line while the game was off the store', () => {
    const g = priceGraph(history(at(0, 1999), at(1, null), at(2, 1499)), null, t0 + 3 * DAY);
    expect(g.price.match(/M/g)).toHaveLength(2);
  });

  it('puts the launch price on the €5 ticks', () => {
    const g = priceGraph(history(at(0, 1499)), { price: 1999 }, t0 + DAY);
    expect(g.ticks.map((t) => t.label)).toEqual(['€0', '€5', '€10', '€15', '€20']);
    // €19.99 of €20 on a 160px-high graph.
    expect(g.launchY).toBeCloseTo(160 - (1999 / 2000) * 160, 1);
  });

  it('draws a lone price as a flat line to today', () => {
    const g = priceGraph(history(at(0, 1999)), null, t0);
    expect(g.price).toMatch(/^M0 [\d.]+ H320$/);
    expect(g.ticks.at(-1)!.label).toBe('€20');
  });

  it('counts a free game as €0 and steps €10 for dearer games', () => {
    const g = priceGraph(
      history(at(0, 6999), { at: t0 + DAY, final: null, plusFinal: null, free: true }),
      null,
      t0 + 2 * DAY,
    );
    expect(g.price).toContain('V160');
    expect(g.ticks.map((t) => t.label)).toEqual([
      '€0',
      '€10',
      '€20',
      '€30',
      '€40',
      '€50',
      '€60',
      '€70',
    ]);
  });

  it('draws the PS Plus price only where there was one', () => {
    const g = priceGraph(history(at(0, 1999), at(1, 1999, 1499), at(2, 1999)), null, t0 + 3 * DAY);
    expect(g.plus.match(/M/g)).toHaveLength(1);
    expect(priceGraph(history(at(0, 1999)), null, t0).plus).toBe('');
  });
});

describe('PriceGraph', () => {
  it('labels the launch price and draws the PS Plus line in gold', () => {
    const fixture = TestBed.createComponent(PriceGraph);
    fixture.componentRef.setInput('history', history(at(0, 1999, 1499)));
    fixture.componentRef.setInput('launch', { price: 1999, at: t0 - 400 * DAY });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Launch €19.99');
    expect(el.querySelector('[data-line=plus]')?.getAttribute('stroke')).toBe('#fdb913');
    expect(el.querySelector('svg[role=img]')?.getAttribute('aria-label')).toContain('€19.99');
  });
  it('keeps its labels readable on a phone: 13 of 340 units, about 12px on a 311px panel', () => {
    const fixture = TestBed.createComponent(PriceGraph);
    fixture.componentRef.setInput('history', history(at(0, 1999)));
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg[role=img]')!;
    const width = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    expect(Number(svg.getAttribute('font-size')) / width).toBeGreaterThanOrEqual(13 / 340);
  });
});

/** Dying Light: The Beast as stored: a PS Plus price two days before the sale opened to all. */
const beast = history(
  { at: t0, final: 6999, plusFinal: 3499 },
  { at: t0 + 2 * DAY - 3 * 3_600_000, final: 3499, plusFinal: null, base: 6999 },
);
const beastNow = t0 + 2 * DAY + 3_600_000;

describe('priceReadout', () => {
  it('gives the price in force on the day at the far left', () => {
    expect(priceReadout(beast, beastNow, 0)).toMatchObject({
      date: '19 Dec 2026',
      price: '€69.99',
      plus: '€34.99',
      x: 0,
    });
  });

  it('gives today at the far right, without a PS Plus price once the sale is for everyone', () => {
    expect(priceReadout(beast, beastNow, 1)).toMatchObject({
      date: 'Today',
      price: '€34.99',
      plus: null,
      x: 320,
    });
  });

  it('moves a whole day at a time', () => {
    const r = priceReadout(beast, beastNow, 0.45);
    expect(r.date).toBe('20 Dec 2026');
    expect(r.price).toBe('€69.99');
  });

  it('says when it was free or off the store', () => {
    const off = history({ at: t0, final: null, plusFinal: null });
    expect(priceReadout(off, t0 + DAY, 0).price).toBe('Not for sale');
    const free = history({ at: t0, final: null, plusFinal: null, free: true });
    expect(priceReadout(free, t0 + DAY, 0).price).toBe('Free');
  });
});

describe('PriceGraph touch', () => {
  const make = (h: readonly PricePoint[]) => {
    const fixture = TestBed.createComponent(PriceGraph);
    fixture.componentRef.setInput('history', h);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg[role=img]')!;
    // 354 px wide, like the viewBox, so the plot's left edge is at 34 px.
    svg.getBoundingClientRect = () => ({ left: 0, width: 354, top: 0, height: 196 }) as DOMRect;
    const touch = (type: string, x: number, target: Element = svg) => {
      target.dispatchEvent(new MouseEvent(type, { clientX: x, bubbles: true }));
      fixture.detectChanges();
    };
    const readout = () => el.querySelector('[data-readout]')!.textContent!.replace(/\s+/g, ' ');
    return { el, svg, touch, readout };
  };

  it('shows today until touched, then the day under the finger, and keeps it after lifting', () => {
    const { touch, readout, el } = make(beast);
    expect(readout()).toContain('Today');
    expect(el.querySelector('[data-marker]')).toBeNull();
    touch('pointerdown', 34);
    expect(readout()).toContain('19 Dec 2026');
    expect(readout()).toContain('€69.99');
    expect(readout()).toContain('€34.99');
    touch('pointerup', 34);
    expect(readout()).toContain('19 Dec 2026');
    expect(el.querySelector('[data-marker]')).not.toBeNull();
  });

  it('follows the finger while it is down, and not after', () => {
    const { touch, readout } = make(beast);
    touch('pointerdown', 34);
    touch('pointermove', 354);
    expect(readout()).toContain('Today');
    touch('pointerup', 354);
    touch('pointermove', 34);
    expect(readout()).toContain('Today');
  });

  it('goes back to today on a tap outside the graph', () => {
    const { touch, readout } = make(beast);
    touch('pointerdown', 34);
    touch('pointerup', 34);
    touch('pointerdown', 0, document.body);
    expect(readout()).toContain('Today');
  });

  it('puts back what was shown when the page takes the swipe to scroll', () => {
    const { touch, readout } = make(beast);
    touch('pointerdown', 34);
    touch('pointercancel', 34);
    expect(readout()).toContain('Today');
  });

  it('has a key for the price and, when there is one, the PS Plus price', () => {
    expect(make(beast).el.querySelector('[data-key]')!.textContent).toContain('PS Plus');
    const plain = make(history({ at: t0, final: 1999, plusFinal: null }));
    expect(plain.el.querySelector('[data-key]')!.textContent).toContain('Price');
    expect(plain.el.querySelector('[data-key]')!.textContent).not.toContain('PS Plus');
  });
});
