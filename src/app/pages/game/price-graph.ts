import { Component, computed, input } from '@angular/core';
import type { PricePoint } from '../../../../api/_lib/models.js';
import { euros } from '../../core/ps-price';

/** The graph's lines and axis, in a plot `size.w` wide and `size.h` high (y down). */
export interface PriceGraphShape {
  /** SVG path of the price as a step line, oldest to today; a gap where it wasn't for sale. */
  price: string;
  /** The same for the PS Plus price, only where there was one; '' when never. */
  plus: string;
  /** Where the launch price runs across; null without one. */
  launchY: number | null;
  ticks: { y: number; label: string }[];
  /** The first record's date, "19 Dec" ("19 Dec 2025" in another year). */
  from: string;
  to: string;
}

const DAY_MS = 86_400_000;
const SHORT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const round = (n: number) => Math.round(n * 10) / 10;

/** €5 ticks up to €40, €10 up to €100, then €20. */
function tickStep(max: number): number {
  if (max <= 4000) return 500;
  return max <= 10000 ? 1000 : 2000;
}

/** A step line through `values` (null: a gap) at times `xs`, held to `end`. */
function stepPath(xs: number[], values: (number | null)[], y: (v: number) => number, end: number) {
  let d = '';
  let drawing = false;
  values.forEach((v, i) => {
    if (drawing) d += ` H${round(xs[i])}`;
    if (v === null) {
      drawing = false;
    } else if (drawing) {
      d += ` V${round(y(v))}`;
    } else {
      d += ` M${round(xs[i])} ${round(y(v))}`;
      drawing = true;
    }
  });
  if (drawing) d += ` H${end}`;
  return d.trim();
}

/**
 * The price history (newest first, as stored) as a graph from its first record to `now`; the
 * launch price as a level to compare with. Nothing before the first record is drawn.
 */
export function priceGraph(
  history: readonly PricePoint[],
  launch: { price: number } | null,
  now: number,
  size = { w: 320, h: 160 },
): PriceGraphShape {
  const points = [...history].reverse();
  const start = points[0]?.at ?? now;
  const span = Math.max(now - start, DAY_MS);
  const xs = points.map((p) => ((p.at - start) / span) * size.w);
  const prices = points.map((p) => (p.free ? 0 : p.final));
  const plusPrices = points.map((p) => p.plusFinal);

  const max = Math.max(
    0,
    launch?.price ?? 0,
    ...prices.map((v) => v ?? 0),
    ...plusPrices.map((v) => v ?? 0),
  );
  const step = tickStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const y = (v: number) => size.h - (v / top) * size.h;

  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push({ y: round(y(v)), label: `€${v / 100}` });
  const sameYear = new Date(start).getUTCFullYear() === new Date(now).getUTCFullYear();
  return {
    price: stepPath(xs, prices, y, size.w),
    plus: stepPath(xs, plusPrices, y, size.w),
    launchY: launch ? y(launch.price) : null,
    ticks,
    from: (sameYear ? SHORT : LONG).format(start),
    to: 'Today',
  };
}

/** The game page's price history as a graph: price, PS Plus price, and the launch price. */
@Component({
  selector: 'app-price-graph',
  host: { class: 'block' },
  template: `
    @let g = graph();
    <!-- The plot is 320×160; the margins hold the € ticks (left) and the dates (below). -->
    <svg
      viewBox="-34 -8 354 196"
      class="num w-full"
      role="img"
      [attr.aria-label]="summary()"
      font-size="14"
    >
      @for (t of g.ticks; track t.label) {
        <line
          x1="0"
          x2="320"
          [attr.y1]="t.y"
          [attr.y2]="t.y"
          stroke="var(--color-sep)"
          stroke-dasharray="2 3"
        />
        <text x="-6" [attr.y]="t.y + 5" text-anchor="end" fill="var(--color-muted)">
          {{ t.label }}
        </text>
      }
      @if (g.launchY !== null && launch(); as l) {
        <line
          x1="0"
          x2="320"
          [attr.y1]="g.launchY"
          [attr.y2]="g.launchY"
          stroke="var(--color-muted)"
          stroke-dasharray="6 4"
          opacity="0.6"
        />
        <text
          x="4"
          [attr.y]="g.launchY < 16 ? g.launchY + 15 : g.launchY - 6"
          fill="var(--color-muted)"
        >
          Launch {{ euros(l.price) }}
        </text>
      }
      @if (g.plus) {
        <path
          data-line="plus"
          [attr.d]="g.plus"
          fill="none"
          [attr.stroke]="plus() === false ? 'var(--color-faint)' : '#fdb913'"
          stroke-width="2"
          stroke-linejoin="round"
        />
      }
      <path
        data-line="price"
        [attr.d]="g.price"
        fill="none"
        stroke="var(--color-accent)"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <text x="0" y="184" fill="var(--color-muted)">{{ g.from }}</text>
      <text x="320" y="184" text-anchor="end" fill="var(--color-muted)">{{ g.to }}</text>
    </svg>
  `,
})
export class PriceGraph {
  /** Newest first, as stored. */
  readonly history = input.required<readonly PricePoint[]>();
  readonly launch = input<{ price: number; at: number } | null>(null);
  /** Whether you have PS Plus: false greys the Plus line. */
  readonly plus = input<boolean | undefined>(undefined);

  protected readonly euros = euros;
  protected readonly graph = computed(() => priceGraph(this.history(), this.launch(), Date.now()));
  protected readonly summary = computed(() => {
    const latest = this.history()[0];
    const now = !latest
      ? ''
      : latest.free
        ? ', now free'
        : latest.final === null
          ? ', not for sale now'
          : `, now ${euros(latest.final)}`;
    return `Price from ${this.graph().from} to today${now}`;
  });
}
