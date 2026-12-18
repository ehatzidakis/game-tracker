# Game editions on the game page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A folded "Editions · N" section on the game page lists a game's editions; tapping one
shows what it includes.

**Architecture:** A query builder and a pure `editionsFrom` mapper in `src/app/core/igdb.ts`, an
`IgdbService.editionsOf(id)` like `awardsOfGame`; the game page gets its own TanStack query, a
section between Details and Links using the existing fold pattern, and the swipe prefetch warms it.

**Tech Stack:** Angular 22 (signals, zoneless), TanStack Angular Query, Tailwind 4, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-18-game-editions-design.md`

## Global Constraints

- Section label and heading: `Editions · {count}` (e.g. `Editions · 6`), folded at first, same header button markup as Details/Links (`group-header`, chevron rotating 90°).
- Placed after the Details section and before the Links section in `game.html`.
- Edition name: `version_title`, else `name`. Order: `first_release_date` ascending, undated last, then name.
- Summary shown with line breaks kept (`whitespace-pre-line`), 15px muted, inside the row.
- `/api/igdb` already allows `games`: no server change. No What's new entry.
- Run `npx ng test --watch=false`; Prettier must pass on changed files.

## Review Focus

- A game with no editions: no section at all (not an empty one).
- An edition without a summary: a row that has no chevron and doesn't open.
- The IGDB request failing: no section, nothing else on the page breaks.
- The page shown as a swipe preview: section still folded, no extra request storm (prefetch reuses the query key).
- Opening one edition doesn't open the others; leaving and reopening the game starts folded.

---

### Task 1: Editions on the game page

**Files:**
- Modify: `src/app/core/igdb.ts`, `src/app/pages/game/game.ts`, `src/app/pages/game/game.html`, `DESIGN.md`, `PLAN.md`
- Test: `src/app/core/igdb.spec.ts`, `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Produces (igdb.ts): `export interface Edition { id: number; name: string; summary: string | null }`;
  `export function buildEditionsQuery(id: number): string` →
  `fields name, version_title, summary, first_release_date; where version_parent = {id}; limit 50;`;
  `export function editionsFrom(games: { id: number; name: string; version_title?: string; summary?: string; first_release_date?: number }[]): Edition[]`;
  `IgdbService.editionsOf(id: number): Promise<Edition[]>`.

- [ ] **Step 1: Write the failing tests**

igdb.spec.ts:
```ts
it('asks for a game’s editions', () => {
  expect(buildEditionsQuery(119133)).toBe(
    'fields name, version_title, summary, first_release_date; where version_parent = 119133; limit 50;',
  );
});
it('names editions by their edition title, oldest first, undated last', () => {
  expect(
    editionsFrom([
      { id: 3, name: 'Elden Ring: Deluxe Edition', version_title: 'Deluxe Edition', first_release_date: 200 },
      { id: 2, name: 'Elden Ring Undated' },
      { id: 1, name: 'Elden Ring: Launch Edition', version_title: 'Launch Edition', summary: 'It includes: a SteelBook', first_release_date: 100 },
    ]),
  ).toEqual([
    { id: 1, name: 'Launch Edition', summary: 'It includes: a SteelBook' },
    { id: 3, name: 'Deluxe Edition', summary: null },
    { id: 2, name: 'Elden Ring Undated', summary: null },
  ]);
});
```

game.spec.ts (render gets a last optional param `editions: Edition[] = []`, served by `editionsOf: async () => editions` in the IgdbService mock):
- `'shows no Editions section for a game without editions'`: default render → no `section[aria-label="Editions"]`.
- `'lists editions folded, and opens one to show what it includes'`: render with two editions (one with summary `'Includes the base game\n• The expansion'`, one without) → the section heading text is `Editions · 2`; no rows until the heading button is clicked; after clicking, two rows with the names; the one with a summary has a button with `aria-expanded="false"`, clicking it shows the summary text; the one without has no button.

- [ ] **Step 2: Run, expect FAIL** — `npx ng test --watch=false --include src/app/core/igdb.spec.ts --include src/app/pages/game/game.spec.ts`: `buildEditionsQuery`/`editionsFrom` not exported; no Editions section.

- [ ] **Step 3: Implement**
  - igdb.ts: the interface, `buildEditionsQuery`, `editionsFrom` (sort per Global Constraints), `editionsOf` calling `this.query<…>('games', buildEditionsQuery(id))` then `editionsFrom`.
  - game.ts: `editionsQuery = injectQuery(() => ({ queryKey: ['igdb-game-editions', this.gameId()], queryFn: () => this.igdb.editionsOf(this.gameId()), staleTime: 60 * 60_000, retry: false }))`; `editions = computed(() => this.editionsQuery.data() ?? [])`; an `openEditions` signal (`ReadonlySet<number>`) with `isEditionOpen(id)` / `toggleEdition(id)`; the swipe prefetch adds the same key and fn next to the awards prefetch. Update the fold comment ("Screenshots, Videos, Details, Editions and Links start folded").
  - game.html: `@if (editions().length)` → `<section aria-label="Editions">` with the Details header markup reading `Editions · {{ editions().length }}`; folded body: `<ul class="grouped">`, per edition a `<li>`: with a summary, a full-width `row` button (name, chevron rotating 90° on open, `aria-expanded`) and, when open, `<p class="px-4 pb-3 text-[15px] leading-5 whitespace-pre-line text-muted">{{ e.summary }}</p>`; without a summary, a plain `row` with the name.

- [ ] **Step 4: Run the two spec files, expect PASS; then the full suite** — `npx ng test --watch=false` all pass; `npx prettier --check` on changed files; `npm run build` succeeds.

- [ ] **Step 5: Docs** — DESIGN.md: the game page's folded sections gain Editions (where, heading with count, rows that open to what's included, none without editions; source `version_parent` games). PLAN.md: a dated Log line with the test count.

- [ ] **Step 6: Commit** — `git commit -m "Game page: its editions, folded, each opening to what it includes"` (with the co-author line).
