# Wishlist sale check and price graph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pressing the Wishlist's On sale (%) button re-checks the PS Store 20 games at a time while the stored sales show at once; the game page's price history gets a List | Graph switch.

**Architecture:** A new `check: true` form of `POST /api/psn` refreshes up to 20 games whose price is over 10 minutes old and answers with their sales. The Library shows the stored sales first, then runs batches one after another, laying each batch's answers over the stored ones. The graph is a small SVG component fed by the shown edition's history; its geometry is a pure, tested function.

**Tech Stack:** Angular 22 signals, TanStack Angular Query, Vitest (`ng test`), Vercel functions + Firebase Admin, zod.

**Spec:** `docs/superpowers/specs/2026-12-21-sale-check-and-price-graph-design.md`

## Global Constraints

- Batches of 20, in order, one request at a time; the server answers only for the batch it was sent.
- A game checked in the last 10 minutes isn't asked again (`CHECK_FRESH_MS = 10 * 60_000`).
- Concept searches keep their 7-day wait and failed checks their 1-hour `retryAt`: the 10-minute rule only shortens the age of a known price.
- No chart library: the graph is hand-drawn SVG.
- Phone layouts only; no sideways scroll; text ≥ 16px only where iOS would zoom (inputs).
- Files are CRLF in the working copy; run `npx prettier --write` on touched files.
- Copy: progress line "Checking prices · 20 of 64"; switch labels "List" / "Graph"; launch label "Launch €19.99".

## Review Focus

- A batch request that fails (502, offline): the stored sales stay for those games and the next batch still runs.
- Turning % off or leaving the page mid-run: no further requests, no state written after.
- A wishlist edited mid-run (game added/removed): the run finishes with the list it started; a game removed meanwhile simply isn't shown.
- History with a "not for sale" point (`final: null`) or a free point: the line breaks / sits at €0 rather than throwing.
- A game with a single history point and no launch price: the graph is a flat line to today, with a sensible y-axis.

---

### Task 1: Server — check a batch against the store

**Files:**
- Modify: `api/_lib/ps-price-record.ts` (`isPriceStale` gains `maxAge`)
- Modify: `api/_lib/ps-prices.ts` (new `checkedSales`)
- Modify: `api/psn.ts` (the `check: true` body)
- Test: `src/app/core/ps-prices.spec.ts` (isPriceStale), new `src/app/core/ps-prices-check.spec.ts`

**Interfaces:**
- Produces: `isPriceStale(record: PsPriceRecord, now: number, maxAge?: number): boolean` — a record with a price is stale after `min(maxAge, PRICE_STALE_MS)`, an empty one after `min(maxAge, EMPTY_STALE_MS)`; the retryAt and concept-search branches are unchanged.
- Produces: `CHECK_FRESH_MS = 600_000` and `checkedSales(db, games: readonly {id: number; edition?: string|null}[], now = Date.now(), { refresh = refreshPrice, clock = Date.now } = {}): Promise<Record<string, SaleOffers>>` exported from `api/_lib/ps-prices.ts`.
- Produces: `POST /api/psn { sales: [...≤20], check: true }` → `{ sales: Record<string, SaleOffers> }`; over 20 → 400.

- [ ] **Step 1: Write the failing tests**

In `ps-prices.spec.ts` under `describe('isPriceStale')`:
- `it('is stale after maxAge when that is shorter')`: record with a price checked at `now - 11 * 60_000` → `isPriceStale(r, now, 600_000)` is `true`; checked at `now - 9 * 60_000` → `false`.
- `it('keeps the concept wait and retryAt whatever maxAge says')`: no conceptId, lookedUpAt `now - DAY` → `false` with maxAge 600_000; retryAt `now + HOUR` → `false`.

New `ps-prices-check.spec.ts` (copy `fakeDb` and `record` from `ps-prices-queue.spec.ts`; records live at `psPrices/<id>`; add `getAll(...refs)` to the fake if used):
- `it('refreshes a price older than 10 minutes and answers from the new record')`: refresh stub returns a record whose default edition is on sale → result has that id; stub called once.
- `it('leaves a price checked in the last 10 minutes alone')`: checkedAt `now - 5 * 60_000` → stub not called; stored sale returned.
- `it('keeps the stored sale and waits an hour when the store fails')`: stub throws → stored sale returned; saved record has `retryAt: now + HOUR`.
- `it('skips a game with nothing stored when the check fails')`: no record, stub throws → id absent, no throw.
- `it('checks at most 5 at once')`: 12 stale games, stub tracks concurrent calls → max ≤ 5, all 12 called.
- `it('stops starting checks after 20 seconds and answers from what is stored')`: `clock` jumps 21 s after the first wave → games not started use stored data.

- [ ] **Step 2: Run to verify they fail**

Run: `npx ng test --include src/app/core/ps-prices.spec.ts --include src/app/core/ps-prices-check.spec.ts --watch=false`
Expected: FAIL (`checkedSales` not exported; maxAge ignored).

- [ ] **Step 3: Implement**

`isPriceStale`: last line becomes `now - record.checkedAt >= Math.min(maxAge, hasPrice(record) ? PRICE_STALE_MS : EMPTY_STALE_MS)` with `maxAge = Infinity` default.
`checkedSales`: read records (as `storedSales`), pick the stale ones by `isPriceStale(r, now, CHECK_FRESH_MS)` (missing records count as stale), run them through `refresh` with a pool of 5 and a `CHECK_BUDGET_MS = 20_000` start budget measured with `clock`; on failure log, and save `{...stored, retryAt: now + RETRY_AFTER_FAILURE_MS}` as `psPriceFor` does; then `saleOf(record, edition, now)` per game.
`api/psn.ts`: a `CheckBody = z.object({ sales: <same item schema>.max(20), check: z.literal(true) })` tried before `SalesBody`; update the header comment.

- [ ] **Step 4: Run tests and API typecheck**

Run: the Step 2 command, then `npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit** — `git commit -m "PS prices: check a batch of up to 20 games against the store"`

### Task 2: Client — run the check in batches

**Files:**
- Modify: `src/app/core/ps-price.ts` (`PsPriceService.checkSales`)
- Create: `src/app/core/sale-check.ts`
- Test: `src/app/core/sale-check.spec.ts`

**Interfaces:**
- Consumes: Task 1's `POST { sales, check: true }`.
- Produces: `PsPriceService.checkSales(games: readonly SaleGame[]): Promise<Record<string, SaleOffers>>` where `export type SaleGame = { id: number; edition?: string | null }` (in `ps-price.ts`; reuse it in `sales()`).
- Produces (`sale-check.ts`):
  - `SALE_BATCH = 20`
  - `checkOrder(shownIds: readonly number[], games: readonly SaleGame[]): SaleGame[]` — the shown games first in shown order, then the rest in their given order, no duplicates.
  - `runSaleCheck(games: readonly SaleGame[], check: (batch: SaleGame[]) => Promise<Record<string, SaleOffers>>, onBatch: (batch: SaleGame[], sales: Record<string, SaleOffers> | null) => void, signal: AbortSignal): Promise<void>` — batches in order, one at a time; `null` for a failed batch (logged); stops before the next batch and drops a late answer once `signal.aborted`.
  - `withChecked(stored: Record<string, SaleOffers>, checked: ReadonlyMap<number, SaleOffers | null>): Record<string, SaleOffers>` — a checked entry replaces the stored one; `null` removes it.

- [ ] **Step 1: Write the failing tests** (`sale-check.spec.ts`)
- `checkOrder`: `checkOrder([5, 2], [{id:1},{id:2},{id:3},{id:5}])` → ids `[5, 2, 1, 3]`.
- `runSaleCheck` sends 45 games as batches of 20, 20, 5, in order, never two at once.
- a rejected batch calls `onBatch(batch, null)` and the next batch still runs.
- aborting during batch 1 → `onBatch` not called for it, batch 2 never requested.
- `withChecked({1: s1, 2: s2}, new Map([[1, null], [3, s3]]))` → `{2: s2, 3: s3}`.

- [ ] **Step 2: Run to verify they fail** — `npx ng test --include src/app/core/sale-check.spec.ts --watch=false` → FAIL (module missing).
- [ ] **Step 3: Implement** `sale-check.ts` and `checkSales` (same fetch as `sales()` with `check: true` in the body).
- [ ] **Step 4: Run tests** — same command → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Sale check: batches of 20, one after another"`

### Task 3: Library — show stored sales, then correct them batch by batch

**Files:**
- Modify: `src/app/pages/library/library.ts`, `src/app/pages/library/library.html`

**Interfaces:**
- Consumes: Task 2's `checkOrder`, `runSaleCheck`, `withChecked`, `PsPriceService.checkSales`.

- [ ] **Step 1: Wire it** in `library.ts`:
  - `private readonly checked = signal<ReadonlyMap<number, SaleOffers | null>>(new Map())` and `protected readonly checking = signal<{ done: number; total: number } | null>(null)`.
  - `sales` reads `withChecked(this.salesQuery.data() ?? {}, this.checked())`.
  - An `effect` keyed on `saleActive()`: when it turns true, clear `checked`, start `runSaleCheck(checkOrder(shown ids now, saleGames()), …)` under `untracked`, with an `AbortController` aborted in `onCleanup`; each batch adds its games to `checked` (`sales[id] ?? null`, skipped when the batch failed) and advances `checking`; at the end set `checking` to null and `queryClient.invalidateQueries({ queryKey: ['ps-price'] })` so game pages show the new prices.
  - `emptyTitle`: while `checking()` is set and nothing is shown yet → 'Looking for sales…' (as while pending).
- [ ] **Step 2: Progress line** in `library.html`, below the toolbar row of the game tabs, only while `saleActive() && checking()`: `<p class="num mt-1 text-[13px] leading-4.5 text-muted" aria-live="polite">Checking prices · {{ done }} of {{ total }}</p>`.
- [ ] **Step 3: Build and full tests** — `npm test -- --watch=false` and `npx ng build` → all pass; only the existing budget warning.
- [ ] **Step 4: Commit** — `git commit -m "Library: On sale re-checks the store 20 games at a time"`

### Task 4: Game page — price graph

**Files:**
- Create: `src/app/pages/game/price-graph.ts`
- Test: `src/app/pages/game/price-graph.spec.ts`
- Modify: `src/app/pages/game/game.ts`, `game.html`, `game.spec.ts`

**Interfaces:**
- Produces: `priceGraph(history: readonly PricePoint[], launch: { price: number } | null, now: number, size = { w: 320, h: 160 }): PriceGraph`, with
  `interface PriceGraph { price: string; plus: string; launchY: number | null; ticks: { y: number; label: string }[]; from: string; to: string }` — `price`/`plus` are SVG path `d` strings (step lines, oldest → `now`; a `final: null` point breaks the line with a new `M`; free counts as 0; `plus` only over points with `plusFinal`); y runs 0 → the top tick, ticks every €5 below €40 tops else every €10, top = first tick ≥ max(price, launch); `from` is the first point's date ("19 Dec"), `to` is "Today".
- Produces: `<app-price-graph [history] [launch] [plus]>` (`plus` = hasPlus; a non-member's Plus line uses the faint colour).

- [ ] **Step 1: Write the failing tests** (`price-graph.spec.ts`)
- two points (1999 then 1499, at t0 and t0+2d), now t0+3d → `price` path has exactly one vertical step down and ends at x = w.
- a `final: null` point → `price` contains two `M` commands.
- launch 1999 → `launchY` equals the y of €19.99; ticks `€0, €5, €10, €15, €20`.
- one point, no launch → path is one horizontal segment; ticks top ≥ the price.
- component renders the launch label "Launch €19.99" and a Plus path stroked `#fdb913` when `plusFinal` is set.

- [ ] **Step 2: Run to verify they fail** — `npx ng test --include src/app/pages/game/price-graph.spec.ts --watch=false` → FAIL.
- [ ] **Step 3: Implement** `priceGraph` and the component: an `<svg viewBox="0 0 320 180" class="w-full">` with dashed gridlines (`--color-sep`), tick labels in `--color-muted` 11px, the price line in `--color-accent` 2px, Plus line `#fdb913`, launch line dashed `--color-faint` with its label at its left end, x labels `from` / `to` under the axis; `role="img"` with an `aria-label` summarising ("Price from 19 Dec to today, now €14.99").
- [ ] **Step 4: Switch on the game page**: in `game.ts` `protected readonly priceView = signal(remembered('price-view', 'list', ['list', 'graph'] as const))` and `setPriceView(v)` calling `remember`; in `game.html` above the history `<dl>`, a `<div class="segmented mt-3" role="radiogroup" aria-label="Price history view">` with List / Graph buttons (`role="radio"`, `aria-checked`); Graph replaces the history rows (the "Lowest in 30 days" row stays above in both). Shown only when there is at least one history point. Add to `game.spec.ts`: `it('switches the price history to a graph and remembers it')`.
- [ ] **Step 5: Run tests and build** — `npm test -- --watch=false`, `npx ng build` → pass.
- [ ] **Step 6: Commit** — `git commit -m "Game page: price history as a graph"`

### Task 5: Wrap up

- [ ] Add a PLAN.md log entry for both changes.
- [ ] Prettier on touched files; full `npm test -- --watch=false`, `npm run typecheck`, `npx ng build`.
- [ ] Commit; start the dev server on 4300 for phone testing (http://192.168.1.229:4300/).
