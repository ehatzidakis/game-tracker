import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { formatEuro, type PriceLine } from '../../core/console-prices';

/**
 * One colour per model, in this fixed order (the dataviz skill's categorical slots, stepped for a
 * dark surface). Validated with its script against every theme's grouped surface: five slots pass
 * on the adjacent pairs a line chart is checked on; the Xbox 360's five tiers are the most any
 * console has.
 */
export const MODEL_COLOURS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'] as const;

/** The colour of the model at this place in a console's table (and on its chart). */
export function modelColour(index: number): string {
  return MODEL_COLOURS[index % MODEL_COLOURS.length];
}

export const CHART_HEIGHT = 180;
const PAD = { left: 40, right: 10, top: 10, bottom: 24 };
/** Year labels the x-axis has room for on a phone. */
const MAX_YEARS = 6;

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const round = (n: number) => Math.round(n * 10) / 10;

/** Dates to x and euros to y, over every line's span: first launch to the latest end. */
export function chartScale(lines: readonly PriceLine[], width: number, height: number) {
  const start = Math.min(...lines.map((l) => time(l.points[0].date)));
  const end = Math.max(...lines.map((l) => time(l.end)));
  const left = PAD.left;
  const right = width - PAD.right;
  const top = PAD.top;
  const bottom = height - PAD.bottom;
  const highest = Math.max(...lines.flatMap((l) => l.points.map((p) => p.price)));
  const topEuro = Math.max(100, Math.ceil(highest / 100) * 100);
  return {
    left,
    right,
    top,
    bottom,
    start,
    end,
    topEuro,
    x: (iso: string) =>
      round(left + ((right - left) * (time(iso) - start)) / Math.max(end - start, 1)),
    y: (euros: number) => round(bottom - ((bottom - top) * euros) / topEuro),
  };
}

/**
 * A step path per line (flat until the next change, then straight up or down), euro ticks from 0
 * to the top price rounded up to the next €100, and a tick per year (thinned to six labels).
 */
export function chartGeometry(
  lines: readonly PriceLine[],
  width: number,
  height: number,
): {
  paths: { key: string; d: string }[];
  yTicks: { y: number; label: string }[];
  xTicks: { x: number; label: string }[];
} {
  if (!lines.length) return { paths: [], yTicks: [], xTicks: [] };
  const s = chartScale(lines, width, height);

  const paths = lines.map((line) => {
    const [first, ...rest] = line.points;
    const steps = rest.map((p) => `H${s.x(p.date)}V${s.y(p.price)}`).join('');
    return {
      key: line.model.key,
      d: `M${s.x(first.date)} ${s.y(first.price)}${steps}H${s.x(line.end)}`,
    };
  });

  const step =
    [100, 200, 250, 300, 500].find((n) => s.topEuro % n === 0 && s.topEuro / n <= 5) ??
    s.topEuro / 2;
  const yTicks = [];
  for (let euros = 0; euros <= s.topEuro; euros += step) {
    yTicks.push({ y: s.y(euros), label: formatEuro(euros) });
  }

  const firstYear = new Date(s.start).getUTCFullYear() + 1;
  const lastYear = new Date(s.end).getUTCFullYear();
  const years = [];
  for (let year = firstYear; year <= lastYear; year++) years.push(year);
  const every = Math.ceil(years.length / MAX_YEARS);
  const xTicks = years
    .filter((_, i) => i % every === 0)
    .map((year) => ({ x: s.x(`${year}-01-01`), label: String(year) }));

  return { paths, yTicks, xTicks };
}

/**
 * Each model's price on a date, in line order: models not on sale yet, or past a price we
 * couldn't find, are left out. On the chart's last day, the lines that run to it count.
 */
export function pricesAt(
  lines: readonly PriceLine[],
  date: string,
): { key: string; name: string; price: number }[] {
  const last = lines.reduce((max, l) => (l.end > max ? l.end : max), '');
  return lines
    .filter((l) => l.points[0].date <= date && (date < l.end || (l.end === last && date === last)))
    .map((l) => ({
      key: l.model.key,
      name: l.model.name,
      price: l.points.filter((p) => p.date <= date).at(-1)!.price,
    }));
}

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * A console's price in Europe over time: a step line per model, on the grouped surface. Touch or
 * hover moves a crosshair to the nearest price change and shows every model's price on that day;
 * the arrow keys do the same when it's focused. The page lists the models under it in the same
 * colours (the legend) and the changes after them (the table view).
 */
@Component({
  selector: 'app-price-chart',
  // A block, so it's as wide as its card (an inline host measures 0 wide).
  host: { class: 'block' },
  template: `
    <div class="relative">
      <svg
        [attr.width]="width()"
        [attr.height]="height"
        [attr.viewBox]="'0 0 ' + width() + ' ' + height"
        class="block touch-pan-y outline-none select-none"
        role="img"
        tabindex="0"
        [attr.aria-label]="label()"
        (pointerdown)="track($event)"
        (pointermove)="track($event)"
        (pointerleave)="leave($event)"
        (blur)="at.set(null)"
        (keydown)="step($event)"
      >
        @for (t of geometry().yTicks; track t.label) {
          <line
            [attr.x1]="scale().left"
            [attr.x2]="scale().right"
            [attr.y1]="t.y"
            [attr.y2]="t.y"
            class="stroke-sep"
            stroke-width="1"
          />
          <text
            [attr.x]="scale().left - 6"
            [attr.y]="t.y"
            text-anchor="end"
            dominant-baseline="middle"
            class="fill-muted text-[11px] tabular-nums"
          >
            {{ t.label }}
          </text>
        }
        @for (t of geometry().xTicks; track t.label) {
          <line
            [attr.x1]="t.x"
            [attr.x2]="t.x"
            [attr.y1]="scale().bottom"
            [attr.y2]="scale().bottom + 4"
            class="stroke-sep"
            stroke-width="1"
          />
          <text
            [attr.x]="clampLabel(t.x)"
            [attr.y]="height - 6"
            text-anchor="middle"
            class="fill-muted text-[11px] tabular-nums"
          >
            {{ t.label }}
          </text>
        }
        @for (p of geometry().paths; track $index) {
          <path
            [attr.d]="p.d"
            fill="none"
            [attr.stroke]="colour(p.key)"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        }
        @if (at(); as date) {
          <line
            [attr.x1]="scale().x(date)"
            [attr.x2]="scale().x(date)"
            [attr.y1]="scale().top"
            [attr.y2]="scale().bottom"
            class="stroke-muted"
            stroke-width="1"
          />
          @for (p of readout(); track p.key) {
            <circle
              [attr.cx]="scale().x(date)"
              [attr.cy]="scale().y(p.price)"
              r="4"
              [attr.fill]="colour(p.key)"
              class="stroke-group"
              stroke-width="2"
            />
          }
        }
      </svg>
      @if (at(); as date) {
        <!-- On the side away from the crosshair, so it never covers the day it describes. -->
        <div
          class="pointer-events-none absolute top-1 rounded-[10px] bg-raised px-2.5 py-1.5 text-[13px] leading-4.5 shadow-lg"
          [style.left.px]="onLeft() ? scale().left + 4 : null"
          [style.right.px]="onLeft() ? null : 10"
          aria-hidden="true"
        >
          <p class="text-muted">{{ dayText(date) }}</p>
          @for (p of readout(); track p.key) {
            <p class="flex items-center gap-1.5">
              <span class="h-0.5 w-2.5 rounded-full" [style.background]="colour(p.key)"></span>
              <span class="num font-semibold">{{ euro(p.price) }}</span>
              <span class="text-muted">{{ p.name }}</span>
            </p>
          } @empty {
            <p class="text-muted">Price not found</p>
          }
        </div>
      }
    </div>
  `,
})
export class PriceChart {
  readonly lines = input.required<readonly PriceLine[]>();

  protected readonly height = CHART_HEIGHT;
  protected readonly width = signal(320);
  /** The day the crosshair is on, or null. */
  protected readonly at = signal<string | null>(null);

  protected readonly scale = computed(() => chartScale(this.lines(), this.width(), this.height));
  protected readonly geometry = computed(() =>
    chartGeometry(this.lines(), this.width(), this.height),
  );
  /** Each model once, in the table's order (a model resumed after a gap has two lines). */
  protected readonly models = computed(() => [
    ...new Map(this.lines().map((l) => [l.model.key, l.model])).values(),
  ]);
  /** The days the crosshair snaps to: every price change, and the chart's last day. */
  private readonly days = computed(() =>
    [
      ...new Set([
        ...this.lines().flatMap((l) => l.points.map((p) => p.date)),
        ...this.lines().map((l) => l.end),
      ]),
    ].sort(),
  );
  protected readonly readout = computed(() => {
    const date = this.at();
    return date ? pricesAt(this.lines(), date) : [];
  });
  protected readonly onLeft = computed(() => {
    const date = this.at();
    return date !== null && this.scale().x(date) > this.width() / 2;
  });
  protected readonly label = computed(() => {
    const years = this.geometry().xTicks;
    const span = years.length ? ` from ${years[0].label} to ${years.at(-1)!.label}` : '';
    return `Price in Europe${span}, a line per model. The changes are listed below.`;
  });

  protected readonly euro = formatEuro;

  constructor() {
    const host = inject(ElementRef).nativeElement as HTMLElement;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) =>
      this.width.set(Math.max(240, Math.floor(entry.contentRect.width))),
    );
    afterNextRender(() => observer.observe(host));
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  protected colour(key: string): string {
    const index = this.models().findIndex((m) => m.key === key);
    return modelColour(index);
  }

  protected clampLabel(x: number): number {
    return Math.min(x, this.width() - 16);
  }

  protected dayText(date: string): string {
    return DAY.format(new Date(`${date}T00:00:00Z`));
  }

  /**
   * A mouse leaving takes the crosshair away. A finger lifting leaves it where it was tapped (the
   * browser sends pointerleave right after pointerup on touch), until the next tap or a blur.
   */
  protected leave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.at.set(null);
  }

  /** The crosshair goes to the price change nearest the pointer. */
  protected track(event: PointerEvent): void {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const x = event.clientX - box.left;
    const s = this.scale();
    let best = this.days()[0];
    for (const day of this.days()) {
      if (Math.abs(s.x(day) - x) < Math.abs(s.x(best) - x)) best = day;
    }
    this.at.set(best);
  }

  protected step(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const days = this.days();
    const now = this.at();
    const index = now === null ? -1 : days.indexOf(now);
    const next =
      event.key === 'ArrowRight'
        ? Math.min(days.length - 1, index + 1)
        : index < 0
          ? days.length - 1
          : Math.max(0, index - 1);
    this.at.set(days[next]);
  }
}
