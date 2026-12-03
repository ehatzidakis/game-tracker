import {
  CONSOLE_PRICES,
  formatEuro,
  priceLines,
  priceRows,
  priceSummaries,
  pricesFor,
  type ConsolePrices,
} from './console-prices';

const ps5: ConsolePrices = {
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
    {
      date: '2025-04-14',
      kind: 'rise',
      prices: { digital: null },
      note: 'Not in the UK',
      source: 'https://d',
    },
  ],
};

describe('console prices', () => {
  it('draws a step line per model, stopping at a gap', () => {
    const lines = priceLines(ps5, '2026-12-03');
    expect(lines.map((l) => [l.model.key, l.points.map((p) => p.price), l.end])).toEqual([
      ['disc', [499.99, 549.99], '2026-12-03'],
      ['digital', [399.99, 449.99], '2025-04-14'],
      ['pro', [799.99], '2026-12-03'],
    ]);
    expect(lines[0].points.map((p) => p.date)).toEqual(['2020-11-19', '2022-08-25']);
  });

  it('starts a new line when a price is found again after a gap', () => {
    const resumed: ConsolePrices = {
      ...ps5,
      changes: [
        ...ps5.changes,
        {
          date: '2026-01-10',
          kind: 'cut',
          prices: { digital: 429.99 },
          note: '',
          source: 'https://e',
        },
      ],
    };
    const digital = priceLines(resumed, '2026-12-03').filter((l) => l.model.key === 'digital');
    expect(digital.map((l) => [l.points.map((p) => p.price), l.end])).toEqual([
      [[399.99, 449.99], '2025-04-14'],
      [[429.99], '2026-12-03'],
    ]);
  });

  it('ends a discontinued model at its date', () => {
    const ended: ConsolePrices = {
      ...ps5,
      models: [{ ...ps5.models[0], discontinued: '2023-11-10' }, ...ps5.models.slice(1)],
    };
    expect(priceLines(ended, '2026-12-03')[0].end).toBe('2023-11-10');
  });

  it('sums up launch → current, current unknown after a gap', () => {
    expect(priceSummaries(ps5).map((s) => [s.model.key, s.launch, s.current])).toEqual([
      ['disc', 499.99, 549.99],
      ['digital', 399.99, null],
      ['pro', 799.99, 799.99],
    ]);
  });

  it('lists changes newest first, saying when a price was not found', () => {
    const rows = priceRows(ps5);
    expect(rows[0]).toEqual({
      date: '2025-04-14',
      label: 'Price rise',
      prices: [{ name: 'Digital Edition', text: 'price not found' }],
      note: 'Not in the UK',
      source: 'https://d',
    });
    expect(rows[1].label).toBe('New model');
    expect(rows.at(-1)!.label).toBe('Launch');
    expect(rows.at(-1)!.prices).toEqual([
      { name: 'Disc', text: '€499.99' },
      { name: 'Digital Edition', text: '€399.99' },
    ]);
  });

  it('formats euros', () => {
    expect(formatEuro(499.99)).toBe('€499.99');
    expect(formatEuro(299)).toBe('€299');
  });

  it('finds a console by its IGDB id', () => {
    expect(pricesFor(-1)).toBeNull();
  });

  it('ends the lines of consoles no longer made, not at today', () => {
    const ended = {
      9: '2017-05-29',
      12: '2016-04-20',
      49: '2020-12-31',
      5: '2013-10-24',
      41: '2017-01-31',
    };
    for (const [id, last] of Object.entries(ended)) {
      const lines = priceLines(pricesFor(Number(id))!, '2026-12-03');
      for (const l of lines) expect(l.end <= last, `${id} ${l.model.key} ends ${l.end}`).toBe(true);
    }
  });

  it('Switch: the 2021 cut has no price (reports differ), the OLED launched at €364.99', () => {
    const switch1 = pricesFor(130)!;
    const cut = switch1.changes.find((c) => c.date === '2021-09-14')!;
    expect(cut.prices).toEqual({ switch: null });
    expect(cut.note).toContain('€299.99');
    expect(cut.note).toContain('€269.99');
    expect(switch1.changes.find((c) => 'oled' in c.prices)!.prices['oled']).toBe(364.99);
  });

  it('every console in the table is sourced and well-formed', () => {
    for (const c of CONSOLE_PRICES) {
      const keys = new Set(c.models.map((m) => m.key));
      const dates = c.changes.map((x) => x.date);
      expect(dates).toEqual([...dates].sort());
      for (const m of c.models) {
        const first = c.changes.find((x) => m.key in x.prices);
        expect(typeof first?.prices[m.key], `${c.igdbId} ${m.key} launch price`).toBe('number');
      }
      for (const m of c.models.filter((m) => m.discontinued)) {
        expect(m.discontinued, `${c.igdbId} ${m.key} end`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(m.discontinuedSource, `${c.igdbId} ${m.key} end source`).toMatch(/^https:\/\//);
      }
      for (const x of c.changes) {
        expect(x.source).toMatch(/^https:\/\//);
        expect(x.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        for (const [k, v] of Object.entries(x.prices)) {
          expect(keys.has(k), `${c.igdbId} ${x.date} ${k}`).toBe(true);
          if (v !== null) expect(v).toBeGreaterThan(0);
        }
      }
    }
    expect(new Set(CONSOLE_PRICES.map((c) => c.igdbId)).size).toBe(CONSOLE_PRICES.length);
  });
});
