# Trophies page: cover card and rarity sort — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Trophies page opens with the game's cover beside its progress (no large title), and a
round button beside the filter sorts trophies by rarity.

**Architecture:** All in `src/app/pages/trophies/trophies.ts` (inline template, one component),
following the Library's sort picker (an invisible `<select sheetPicker>` over a button) and its
per-device memory (`core/remembered.ts`). The sort is a pure exported function, tested directly and
through the page.

**Tech Stack:** Angular 22 (signals, standalone, zoneless), Tailwind 4, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-18-trophies-header-sort-design.md`

## Global Constraints

- Mobile only: no sideways scroll, form controls 16px+ font so iOS doesn't zoom (the select gets `text-base`).
- Menu labels exactly: `Rarest first`, `Most common first`, `PlayStation's order`. Default: Rarest first.
- Remember key: `trophies.sort`.
- Cover 88px wide (`w-22`), `app-cover`, as on the game's page.
- Sort button: 32px round (`size-8`), the segmented control's height, `lucideArrowUpDown` 17px, styled like the Library's reverse button when not pressed (`bg-group text-accent active:bg-pressed`).
- Run tests with `npx ng test --watch=false`; Prettier must pass on changed files.
- No What's new entry (owner's standing request for this work).

## Review Focus

- Trophies with no rarity (`rate: null`): last in both Rarest and Most common first.
- Equal rarity: PlayStation's order (`id` ascending) in both directions, not reversed.
- A stale or unknown value in `localStorage['trophies.sort']`: falls back to Rarest first.
- A DLC's Trophies page: the cover is the game the totals come from (the main game), so cover and numbers agree.
- Earned and not-earned trophies mix under Rarest first in the All tab (the old "not earned first" is gone).

---

### Task 1: Rarity sort and its button

**Files:**
- Modify: `src/app/pages/trophies/trophies.ts`
- Test: `src/app/pages/trophies/trophies.spec.ts`

**Interfaces:**
- Produces: `export type TrophySort = 'rarest' | 'common' | 'playstation'`;
  `export const TROPHY_SORTS: readonly { key: TrophySort; label: string }[]` (in the order above);
  `export function sortTrophies(trophies: readonly TrophyItem[], sort: TrophySort): TrophyItem[]`.

- [ ] **Step 1: Write the failing tests** (a new `describe('sortTrophies')` plus page tests)

```ts
const t = (id: number, rate: number | null, earned = false) => trophy(id, { rate, earned });
const ids = (xs: TrophyItem[]) => xs.map((x) => x.id);

it('sorts rarest first, earned or not, unknown rarity last, ties in PlayStation’s order', () => {
  const xs = [t(1, 40), t(2, null), t(3, 0.5, true), t(4, 12), t(5, 12)];
  expect(ids(sortTrophies(xs, 'rarest'))).toEqual([3, 4, 5, 1, 2]);
});
it('sorts most common first, unknown rarity still last, ties still in PlayStation’s order', () => {
  const xs = [t(1, 40), t(2, null), t(3, 0.5, true), t(4, 12), t(5, 12)];
  expect(ids(sortTrophies(xs, 'common'))).toEqual([1, 4, 5, 3, 2]);
});
it('keeps PlayStation’s order', () => {
  expect(ids(sortTrophies([t(3, 1), t(1, 50), t(2, null)], 'playstation'))).toEqual([1, 2, 3]);
});
```

Page tests (use `render`; clear `localStorage` in a `beforeEach`):
- `'sorts rarest first by default and remembers a new sort'`: the sort `<select aria-label="Sort trophies">` has value `rarest`; dispatching `change` with value `common` reorders the rows (row names in order) and sets `localStorage['trophies.sort']` to `common`.
- `'falls back to rarest first for a sort it doesn’t know'`: with `localStorage['trophies.sort'] = 'newest'` before render, the select's value is `rarest`.
- `'offers the three sorts'`: option texts are exactly `['Rarest first', 'Most common first', "PlayStation's order"]`.

- [ ] **Step 2: Run them, expect failures** — `npx ng test --watch=false --include src/app/pages/trophies/trophies.spec.ts`: `sortTrophies` called with two arguments / no select found.

- [ ] **Step 3: Implement**
  - Replace `sortTrophies` with the two-argument version. Rarest: rate ascending; common: rate descending; both with `null` last and `id` ascending on ties; playstation: `id` ascending.
  - `protected readonly sort = signal<TrophySort>(remembered('trophies.sort', 'rarest', TROPHY_SORTS.map((s) => s.key)))`; a `setSort(event: Event)` that sets it and calls `remember('trophies.sort', value)`.
  - `groups()` uses `sortTrophies(filterTrophies(...), this.sort())`.
  - Template: wrap the segmented control in `<div class="mt-4 flex items-center gap-2">`; the control gets `flex-1` (drop its `mt-4`); after it a `<label>` styled as the round button (Global Constraints) holding `<span class="sr-only">Sort trophies</span>`, the icon, and `<select sheetPicker aria-label="Sort trophies" class="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full text-base opacity-0" (change)="setSort($event)">` with one `<option [value] [selected]>` per `TROPHY_SORTS`. Import `SheetPicker` and `LucideArrowUpDown`.
  - Update the component's doc comment ("Not earned first, then the rarest" → the sort).

- [ ] **Step 4: Run the trophies spec, expect PASS**, then the full suite: `npx ng test --watch=false` — all pass.

- [ ] **Step 5: Commit** — `git commit -m "Trophies: sort by rarity, rarest or most common first, or PlayStation's order"` (with the co-author line).

### Task 2: Cover card in place of the title

**Files:**
- Modify: `src/app/pages/trophies/trophies.ts`, `DESIGN.md` (### Trophies page), `PLAN.md` (Log)
- Test: `src/app/pages/trophies/trophies.spec.ts`

**Interfaces:**
- Consumes: `Cover` (`app-cover`: inputs `coverId`, `artwork`, `name`, `eager`) from `src/app/shared/cover.ts`; `cardArt(game)` from `api/_lib/models.ts`.
- Produces: `summary()` gains `cover: { id: string | null; artwork: boolean }` and `name: string`, taken from the same library game as the totals (`from`).

- [ ] **Step 1: Write the failing tests**
  - `'shows the cover beside the totals instead of a title'`: no `h1` in the page; `section[aria-label="Trophies earned"]` contains an `app-cover` and the text `/` count and `%`.
  - `'shows the main game’s cover on a DLC’s page'`: render the DLC id; the card's `app-cover` gets the main game's name (assert via its fallback text when `coverId` is null, or its `img` src when the fixture's main game has a `coverId`: give `main` a `coverId: 'co1'` and expect the `img` src to contain `co1`).

- [ ] **Step 2: Run, expect FAIL** (an `h1` is still there; no `app-cover`).

- [ ] **Step 3: Implement**
  - Remove the `h1` and the game-name `p`.
  - The card: `<section class="grouped flex items-center gap-4 p-3" aria-label="Trophies earned">` with `<app-cover class="w-22 shrink-0" [coverId]="tr.cover.id" [artwork]="tr.cover.artwork" [name]="tr.name" [eager]="true" />`, then a `min-w-0 flex-1` column holding today's count row, bar and grade row unchanged. The card keeps no top margin of its own beyond the page's (back screens already start below the top bar).
  - The route's `data.title` ('Trophies') already gives the top bar its title on scroll: no change.

- [ ] **Step 4: Run the full suite, expect PASS**; `npx prettier --check` on changed files; `npm run build` succeeds.

- [ ] **Step 5: Docs** — DESIGN.md's Trophies page section: the cover card replaces the title and name; the sort button and its three sorts, rarity only, remembered on the device (replace "Not earned first, then the rarest."). PLAN.md: a dated Log line.

- [ ] **Step 6: Commit** — `git commit -m "Trophies: the game's cover beside its progress, in place of the title"` (with the co-author line).
