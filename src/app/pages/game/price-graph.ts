import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { PricePoint } from '../../../../api/_lib/models.js';
import { euros } from '../../core/ps-price';
import { PsPlusIcon } from '../../shared/ps-plus-icon';

/** The graph's lines and axis, in a plot `size.w` wide and `size.h` high (y down). */
export interface PriceGraphShape {
  /** SVG path of the price as a step line, oldest to today; a gap where it wasn't for sale. */
  price: string;
  /** The same for the PS Plus price, only where there was one; '' when never. */
  plus: string;
  /** Where the launch price runs across; null without one. */
  launchY: number | null;
  ticks: { y: number; label: string }[];
  /** The top tick's price in cents: a price `v` is at y = h - v / top * h. */
  top: number;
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
    top,
    from: (sameYear ? SHORT : LONG).format(start),
    to: 'Today',
  };
}

/** What the readout above the graph says for one day. */
export interface PriceReadout {
  /** "19 Dec 2026", or "Today". */
  date: string;
  /** "€69.99", "Free" or "Not for sale". */
  price: string;
  /** The PS Plus price that day, when there was one. */
  plus: string | null;
  /** Where the day is across the plot, 0 to `w`. */
  x: number;
  /** For the dots on the lines: the prices in cents (null: no dot). */
  cents: number | null;
  plusCents: number | null;
}

const DAY_LABEL = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * The day at `fraction` (0 left, 1 right) across the graph, a whole day at a time from the first
 * record, and the prices in force that day: the newest record on or before it.
 */
export function priceReadout(
  history: readonly PricePoint[],
  now: number,
  fraction: number,
  w = 320,
): PriceReadout {
  const oldest = history.at(-1);
  const start = oldest?.at ?? now;
  const span = Math.max(now - start, DAY_MS);
  const f = Math.min(1, Math.max(0, fraction));
  let at = Math.min(start + Math.round((f * span) / DAY_MS) * DAY_MS, now);
  const today = f >= 1 || sameDay(at, now);
  if (today) at = now;
  const point = history.find((p) => p.at <= at) ?? oldest;
  const cents = !point ? null : point.free ? 0 : point.final;
  return {
    date: today ? 'Today' : DAY_LABEL.format(at),
    price: !point ? '' : point.free ? 'Free' : cents === null ? 'Not for sale' : euros(cents),
    plus: point?.plusFinal == null ? null : euros(point.plusFinal),
    x: round(((at - start) / span) * w),
    cents,
    plusCents: point?.plusFinal ?? null,
  };
}

/** The game page's price history as a graph: price, PS Plus price, and the launch price. */
@Component({
  selector: 'app-price-graph',
  imports: [PsPlusIcon],
  host: {
    class: 'block',
    '(document:pointerdown)': 'outside($event)',
  },
  template: `
    @let g = graph();
    @let r = readout();
    <!-- The day under your finger (today until you touch the graph), always there so nothing
         moves. -->
    <div class="num flex items-center justify-between gap-3 py-1.5" data-readout aria-live="polite">
      <span class="text-muted">{{ r.date }}</span>
      <span class="flex items-center gap-1.5">
        {{ r.price }}
        @if (r.plus) {
          <span class="inline-flex items-center gap-1" [class.text-faint]="plus() === false">
            {{ r.plus }}
            <app-ps-plus-icon [greyed]="plus() === false" />
            <span class="sr-only">PS Plus</span>
          </span>
        }
      </span>
    </div>
    <!-- The plot is 320×160; the margins hold the € ticks (left) and the dates (below). -->
    <!-- Touch or slide to pick a day; an up-and-down swipe still scrolls the page. -->
    <svg
      #plot
      style="touch-action: pan-y; -webkit-touch-callout: none"
      (pointerdown)="press($event)"
      (pointermove)="slide($event)"
      (pointerup)="lift()"
      (pointercancel)="cancel()"
      viewBox="-34 -8 354 196"
      class="num w-full select-none"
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
      @if (picked() !== null) {
        <g data-marker>
          <line
            [attr.x1]="r.x"
            [attr.x2]="r.x"
            y1="0"
            y2="160"
            stroke="var(--color-label)"
            stroke-width="1"
            opacity="0.5"
          />
          @if (r.plusCents !== null) {
            <circle
              [attr.cx]="r.x"
              [attr.cy]="160 - (r.plusCents / g.top) * 160"
              r="4"
              [attr.fill]="plus() === false ? 'var(--color-faint)' : '#fdb913'"
            />
          }
          @if (r.cents !== null) {
            <circle
              [attr.cx]="r.x"
              [attr.cy]="160 - (r.cents / g.top) * 160"
              r="4"
              fill="var(--color-accent)"
            />
          }
        </g>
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
    <!-- What the colours are. -->
    <div class="mt-1 flex gap-4 text-[13px] leading-4.5 text-muted" data-key>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-0.5 w-3.5 rounded-full bg-accent" aria-hidden="true"></span>Price
      </span>
      @if (g.plus) {
        <span class="inline-flex items-center gap-1.5">
          <span
            class="h-0.5 w-3.5 rounded-full"
            [style.background]="plus() === false ? 'var(--color-faint)' : '#fdb913'"
            aria-hidden="true"
          ></span
          >PS Plus
        </span>
      }
    </div>
  `,
})
export class PriceGraph {
  /** Newest first, as stored. */
  readonly history = input.required<readonly PricePoint[]>();
  readonly launch = input<{ price: number; at: number } | null>(null);
  /** Whether you have PS Plus: false greys the Plus line. */
  readonly plus = input<boolean | undefined>(undefined);

  protected readonly euros = euros;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly plot = viewChild.required<ElementRef<SVGSVGElement>>('plot');
  /** The day picked, as a fraction across the plot; null shows today. */
  protected readonly picked = signal<number | null>(null);
  /** The finger is down on the graph. */
  private pressing = false;
  /** What was picked before this touch, put back if the page takes it as a scroll. */
  private before: number | null = null;
  protected readonly readout = computed(() =>
    priceReadout(this.history(), Date.now(), this.picked() ?? 1),
  );

  /** Across the plot, 0 to 1, from where the finger is (the viewBox's left 34 are the € ticks). */
  private fractionAt(event: MouseEvent): number {
    const box = this.plot().nativeElement.getBoundingClientRect();
    if (!box.width) return 1;
    const x = ((event.clientX - box.left) / box.width) * 354 - 34;
    return Math.min(1, Math.max(0, x / 320));
  }

  protected press(event: MouseEvent): void {
    this.pressing = true;
    this.before = this.picked();
    this.picked.set(this.fractionAt(event));
  }

  protected slide(event: MouseEvent): void {
    if (this.pressing) this.picked.set(this.fractionAt(event));
  }

  protected lift(): void {
    this.pressing = false;
  }

  protected cancel(): void {
    this.pressing = false;
    this.picked.set(this.before);
  }

  /** A tap anywhere else goes back to today. */
  protected outside(event: Event): void {
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) this.picked.set(null);
  }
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
