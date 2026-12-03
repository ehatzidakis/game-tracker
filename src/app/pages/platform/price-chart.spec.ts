import { priceLines, type ConsolePrices } from '../../core/console-prices';
import { TestBed } from '@angular/core/testing';
import { chartGeometry, PriceChart, pricesAt } from './price-chart';

const fixture: ConsolePrices = {
  igdbId: 167,
  models: [
    { key: 'disc', name: 'Disc' },
    { key: 'digital', name: 'Digital Edition' },
    { key: 'pro', name: 'Pro' },
  ],
  changes: [
    {
      date: '2020-11-19',
      kind: 'launch',
      prices: { disc: 499.99, digital: 399.99 },
      note: '',
      source: 'https://a',
    },
    {
      date: '2022-08-25',
      kind: 'rise',
      prices: { disc: 549.99, digital: 449.99 },
      note: '',
      source: 'https://b',
    },
    {
      date: '2024-11-07',
      kind: 'new-model',
      prices: { pro: 799.99 },
      note: '',
      source: 'https://c',
    },
    { date: '2025-04-14', kind: 'rise', prices: { digital: null }, note: '', source: 'https://d' },
  ],
};
const lines = priceLines(fixture, '2026-12-03');
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
/** The x of each M/H command in a path, in order. */
const xs = (d: string) => [...d.matchAll(/[MH]\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));

describe('chartGeometry', () => {
  const g = chartGeometry(lines, 300, 180);

  it('draws a step path per line', () => {
    expect(g.paths.map((p) => p.key)).toEqual(['disc', 'digital', 'pro']);
    expect(g.paths[0].d).toMatch(/^M[\d.]+ [\d.]+(H[\d.]+V[\d.]+)*H[\d.]+$/);
  });

  it('stops a line at its gap', () => {
    const disc = xs(g.paths[0].d);
    const digital = xs(g.paths[1].d);
    const left = disc[0];
    const right = disc.at(-1)!;
    const expected =
      left + ((right - left) * days('2020-11-19', '2025-04-14')) / days('2020-11-19', '2026-12-03');
    expect(digital.at(-1)!).toBeCloseTo(expected, 1);
  });

  it('runs euros from 0 to the top price rounded up to €100', () => {
    expect(g.yTicks[0].label).toBe('€0');
    expect(g.yTicks.at(-1)!.label).toBe('€800');
    expect(g.yTicks.at(-1)!.y).toBeLessThan(g.yTicks[0].y);
  });

  it('labels at most 6 years', () => {
    expect(g.xTicks.length).toBeLessThanOrEqual(6);
    expect(g.xTicks.map((t) => t.label)).toEqual(['2021', '2022', '2023', '2024', '2025', '2026']);
    const long = chartGeometry(
      priceLines(
        { ...fixture, changes: [{ ...fixture.changes[0], date: '2006-03-23' }] },
        '2026-12-03',
      ),
      300,
      180,
    );
    expect(long.xTicks.length).toBeLessThanOrEqual(6);
    expect(long.xTicks.every((t) => /^\d{4}$/.test(t.label))).toBe(true);
  });
});

describe('pricesAt', () => {
  it('reads each model’s price on a date, leaving out the ones not on sale or not found', () => {
    expect(pricesAt(lines, '2023-01-01')).toEqual([
      { key: 'disc', name: 'Disc', price: 549.99 },
      { key: 'digital', name: 'Digital Edition', price: 449.99 },
    ]);
    expect(pricesAt(lines, '2026-01-01').map((p) => p.key)).toEqual(['disc', 'pro']);
  });
});

describe('PriceChart', () => {
  async function render() {
    const fixture = TestBed.createComponent(PriceChart);
    fixture.componentRef.setInput('lines', lines);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg')!;
    const pointer = async (type: string, pointerType: string, clientX = 200) => {
      svg.dispatchEvent(new PointerEvent(type, { clientX, pointerType, bubbles: true }));
      await fixture.whenStable();
    };
    const tooltip = () => el.querySelector('div.absolute');
    return { el, pointer, tooltip };
  }

  it('is a block, so it can be as wide as its card', async () => {
    const { el } = await render();
    expect(el.classList).toContain('block');
  });

  it('keeps the readout after a tap lifts, and drops it when a mouse leaves', async () => {
    const { pointer, tooltip } = await render();
    await pointer('pointerdown', 'touch');
    await pointer('pointerup', 'touch');
    await pointer('pointerleave', 'touch');
    expect(tooltip()).not.toBeNull();
    await pointer('pointermove', 'mouse');
    await pointer('pointerleave', 'mouse');
    expect(tooltip()).toBeNull();
  });
});
