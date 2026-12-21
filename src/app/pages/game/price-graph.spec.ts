import { TestBed } from '@angular/core/testing';
import type { PricePoint } from '../../../../api/_lib/models.js';
import { PriceGraph, priceGraph } from './price-graph';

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
    expect(el.querySelector('svg')?.getAttribute('aria-label')).toContain('€19.99');
  });
  it('keeps its labels readable on a phone: 13 of 340 units, about 12px on a 311px panel', () => {
    const fixture = TestBed.createComponent(PriceGraph);
    fixture.componentRef.setInput('history', history(at(0, 1999)));
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    const width = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    expect(Number(svg.getAttribute('font-size')) / width).toBeGreaterThanOrEqual(13 / 340);
  });
});
