# Search Franchises and Series Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Franchises as a fifth Search segment, Series behind a More button, and a page for each listing its games oldest first with how many you've played.

**Architecture:** core/igdb.ts gains query builders and pure ranking/sorting for IGDB `collections` (series) and `franchises`, plus a multiquery that All uses for events, companies and franchises (seeding each kind's cache so See all costs nothing). One `CollectionPage` serves `series/:id` and `franchise/:id`, built on the shared card grid. SearchState gains the new kinds and a per-kind "shown" count.

**Tech Stack:** Angular 22 signals, @tanstack/angular-query-experimental 5, Tailwind, Vitest via `ng test`, the Vercel function api/igdb.ts.

**Spec:** docs/superpowers/specs/2026-12-03-search-franchises-series-design.md (step 1's spec: docs/superpowers/specs/2026-12-03-search-kinds-design.md)

## Global Constraints

- Branch `search-kinds`; never merge into master or push (the user's rule until all four steps are done).
- Played = status `completed` or `shelved`.
- Page games: `game_type = (0,4,8,9,10,11)` and `version_parent = null`; one request, `limit 500`; oldest first, undated after, cancelled (`game_status = 6`) last.
- Header line: "Series · 16 games · 7 played" / "Franchise · 214 games · 0 played"; "1 game" singular.
- Filters on the page, in this order: Not played (`unplayed`), Main games (`main`), Remakes and remasters (`remakes`, game types 8, 9, 10), In my library (`mine`).
- Search rows: "Series · 16 games" / "Franchise · 214 games"; icons Lucide `Layers` (series) and `Library` (franchise); counts use the same game rule as the page; matches with 0 such games are left out.
- Segments: All | Games | Events | Companies | Franchises at 12.5px (as the Library's). More: a round 36px button with Lucide `Ellipsis` after the search field; Tint Blue fill while a More kind is picked.
- All: PREVIEW franchises 4; IGDB requests per pause in typing: 3 (games' 2 + 1 multiquery).
- Copy: "No franchises found.", "No series found.", "Search franchises by name.", "Search series by name.", "There’s no such series.", "There’s no such franchise.", "IGDB lists no games for this series." / "…franchise."
- Dev server on 4300 (already running); test account in `.env` as `UI_TEST_EMAIL` / `UI_TEST_PASSWORD`.

## Review Focus

1. **A series or franchise whose only games are DLC or editions:** not in search results; opened by URL, its page says "IGDB lists no games for this series." Test in Task 1 (`rankCollections` drops it) and Task 3 (page copy, manual).
2. **A bad or unknown id** (`/series/abc`, `/franchise/999999999`): "There’s no such series." / "…franchise.", no request for a non-number. Task 3 manual check.
3. **The multiquery fails** (offline, 429) on All while games succeed: games show, the other three are missing, and All only says the search failed if nothing at all was found (step 1's `allStatus`). Task 4 manual check offline.
4. **A game you own as DLC in a series:** doesn't count towards "played" and isn't on the page. Test in Task 3 (`collectionSummary` ignores ids not on the page).
5. **Switching Franchises ↔ Series ↔ Companies** keeps each kind's Show 30 more count until the words change. Test in Task 2.

---

### Task 1: IGDB: series and franchises

**Files:**
- Modify: `api/igdb.ts` (endpoint enum), `src/app/core/igdb.ts`, `src/app/core/igdb.spec.ts`

**Interfaces:**
- Produces:
  - api/igdb.ts enum also allows `'collections'`, `'franchises'`, `'multiquery'`.
  - `export type CollectionKind = 'series' | 'franchise';` (IGDB endpoint: series → `collections`, franchise → `franchises`; game field: `collections` / `franchises`)
  - `export interface CollectionSummary { id: number; name: string; kind: CollectionKind; count: number }`
  - `export function buildCollectionSearchQuery(term: string): string`: `fields name, games.game_type, games.version_parent; where name ~ *"<escaped>"*; limit 500;`
  - `export function rankCollections(term: string, kind: CollectionKind, hits: readonly { id: number; name: string; games?: { game_type?: number; version_parent?: number }[] }[]): CollectionSummary[]`: count = games with type in `(0,4,8,9,10,11)` and no `version_parent`; drop count 0; rank as `rankCompanies` (starts with, word starts with, rest; then count desc); one per normalized name (the bigger).
  - `export interface CollectionGame extends GameSummary { game_type?: number; game_status?: number }`
  - `export function buildCollectionGamesQuery(kind: CollectionKind, id: number): string`: `fields name, cover.image_id, first_release_date, game_type, game_status; where <collections|franchises> = (<id>) & version_parent = null & game_type = (0,4,8,9,10,11); sort first_release_date asc; limit 500;`
  - `export function oldestFirst(games: readonly CollectionGame[]): CollectionGame[]`: dated by date ascending, then undated, then cancelled (each group stable).
  - `export function buildMultiquery(parts: readonly { endpoint: string; name: string; query: string }[]): string`: one `query <endpoint> "<name>" { <query> };` per part, newline-joined.
  - `IgdbService.searchCollections(kind: CollectionKind, term: string): Promise<CollectionSummary[]>`
  - `IgdbService.collection(kind: CollectionKind, id: number): Promise<{ name: string; games: CollectionGame[] } | null>`: one multiquery (`fields name; where id = <id>;` on the kind's endpoint, plus the games query); null when the first part is empty; games through `oldestFirst`.
  - `IgdbService.searchNamed(term: string): Promise<{ events: EventSummary[]; companies: CompanySummary[]; franchises: CollectionSummary[] }>`: one multiquery of `buildEventSearchQuery(term)`, `buildCompanySearchQuery(term)`, `buildCollectionSearchQuery(term)` on `franchises`, mapped and ranked as the single-kind methods do.
  - `seriesOf(details)` now returns `{ id: number; name: string; games: GameSummary[] } | null`, games **oldest first** (via `oldestFirst`); the details query adds `collections.id`.

- [ ] **Step 1: Write the failing tests** in igdb.spec.ts

```ts
describe('series and franchises', () => {
  const g = (game_type = 0, version_parent?: number) => ({ game_type, version_parent });

  it('searches by name for up to 500, with each game’s type', () => {
    const q = buildCollectionSearchQuery(' final "fantasy" ');
    expect(q).toContain('where name ~ *"final \\"fantasy\\""*;');
    expect(q).toContain('games.game_type, games.version_parent');
    expect(q).toContain('limit 500;');
  });

  it('counts only the games the page lists, leaves out empty ones, ranks like companies', () => {
    const ranked = rankCollections('final fantasy', 'series', [
      { id: 1, name: 'Dissidia Final Fantasy', games: [g(), g(), g()] },
      { id: 2, name: 'Final Fantasy', games: [g(), g(8), g(1), g(0, 99), g(5)] },
      { id: 3, name: 'Final Fantasy DLC pack', games: [g(1), g(2)] },
      { id: 4, name: 'Final Fantasy', games: [g()] },
    ]);
    expect(ranked).toEqual([
      { id: 2, name: 'Final Fantasy', kind: 'series', count: 2 },
      { id: 1, name: 'Dissidia Final Fantasy', kind: 'series', count: 3 },
    ]);
  });

  it('asks for a series’ or a franchise’s games, oldest first, without DLC or editions', () => {
    expect(buildCollectionGamesQuery('series', 7.9)).toContain(
      'where collections = (7) & version_parent = null & game_type = (0,4,8,9,10,11);',
    );
    expect(buildCollectionGamesQuery('franchise', 12)).toContain('where franchises = (12)');
  });

  it('puts undated games after dated ones and cancelled ones last', () => {
    const games = [
      { id: 1, name: 'C', game_status: 6, first_release_date: 100 },
      { id: 2, name: 'U' },
      { id: 3, name: 'B', first_release_date: 300 },
      { id: 4, name: 'A', first_release_date: 200 },
    ];
    expect(oldestFirst(games).map((x) => x.id)).toEqual([4, 3, 2, 1]);
  });

  it('bundles several queries into one multiquery', () => {
    expect(
      buildMultiquery([
        { endpoint: 'events', name: 'events', query: 'fields name;' },
        { endpoint: 'franchises', name: 'franchises', query: 'fields name;' },
      ]),
    ).toBe('query events "events" { fields name; };\nquery franchises "franchises" { fields name; };');
  });
});
```

Also update the existing `seriesOf` test (igdb.spec.ts ~187) to expect `id` and oldest first.

- [ ] **Step 2: Run and watch them fail**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: FAIL (new functions not exported; `seriesOf` order and `id`).

- [ ] **Step 3: Implement the Interfaces above** (api/igdb.ts enum; core/igdb.ts). A multiquery answer is `[{ name, result }]`; pick each part by `name`.

- [ ] **Step 4: Run the whole suite**

Run: `npx ng test --watch=false` → all pass. (The game page's series grid now reads oldest first; no other caller of `seriesOf`.)

- [ ] **Step 5: Commit**

```bash
git add api/igdb.ts src/app/core/igdb.ts src/app/core/igdb.spec.ts
git commit -m "Search: IGDB series and franchises, multiquery"
```

---

### Task 2: Search state for the new kinds

**Files:**
- Modify: `src/app/pages/search/search-state.ts`, `src/app/pages/search/search-state.spec.ts`

**Interfaces:**
- Produces:
  - `SearchKind = 'all' | 'games' | 'events' | 'companies' | 'franchises' | 'series'`
  - `SEARCH_KINDS` (segments) gains `{ kind: 'franchises', label: 'Franchises', placeholder: 'Franchises' }`; All's placeholder becomes "Games, events, companies and franchises".
  - `export const MORE_KINDS: readonly { kind: SearchKind; label: string; placeholder: string }[] = [{ kind: 'series', label: 'Series', placeholder: 'Series' }];`
  - `PREVIEW` gains `franchises: 4` (type `Record<'games' | 'events' | 'companies' | 'franchises', number>`).
  - `export type ListKind = 'companies' | 'franchises' | 'series';` `SearchState.shown(kind: ListKind): number` (a signal read) and `SearchState.showMore(kind: ListKind): void` replace `companyShown` / `showMoreCompanies`; every count resets to 30 when the words change (as now).
  - `remembered()` accepts every kind in `SEARCH_KINDS` and `MORE_KINDS`.

- [ ] **Step 1: Update the tests**: the companies test becomes:

```ts
it('keeps each list’s Show 30 more until the words change', () => {
  const s = state();
  s.setTerm('final');
  s.showMore('companies');
  s.showMore('franchises');
  s.showMore('franchises');
  s.setKind('series');
  s.setKind('franchises');
  expect([s.shown('companies'), s.shown('franchises'), s.shown('series')]).toEqual([60, 90, 30]);
  s.setTerm('star');
  expect(s.shown('franchises')).toBe(30);
});

it('remembers Series, a kind under More', () => {
  state().setKind('series');
  expect(state().kind()).toBe('series');
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx ng test --watch=false --include src/app/pages/search/search-state.spec.ts`
Expected: FAIL (`showMore`, `shown` missing; 'series' not a kind).

- [ ] **Step 3: Implement** the Interfaces above, and rename the two usages in search.ts (`state.shown('companies')`, `state.showMore('companies')`) so everything still builds.

- [ ] **Step 4: Run the suite** → `npx ng test --watch=false` passes.

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/search/search-state.ts src/app/pages/search/search-state.spec.ts src/app/pages/search/search.ts
git commit -m "Search: Franchises and Series kinds, a Show more count per list"
```

---

### Task 3: The Series and Franchise page

**Files:**
- Create: `src/app/pages/collection/collection.ts`, `src/app/pages/collection/collection-cards.ts`, `src/app/pages/collection/collection-cards.spec.ts`
- Modify: `src/app/app.routes.ts` (after `company/:id`), `src/app/shared/card-grid.ts` (title link), `src/app/pages/game/game.ts` + `game.html` (series link)

**Interfaces:**
- Consumes: Task 1's `CollectionKind`, `CollectionGame`, `IgdbService.collection`, `seriesOf` (with `id`).
- Produces:
  - `export function collectionCards(games: readonly CollectionGame[], library: ReadonlyMap<number, TrackedGame>): GridCard[]`: in the given order; `line` = `yearOf` or "Cancelled" (dim) for `game_status === 6`; tags `main` or `remakes` (types 8, 9, 10), `unplayed` unless your copy is completed or shelved, `mine` if in your library; `gameMarks(mine)`.
  - `export function collectionSummary(kind: CollectionKind, games: readonly CollectionGame[], library: ReadonlyMap<number, TrackedGame>): string`: "Series · 16 games · 7 played".
  - `export const COLLECTION_FILTERS: GridFilter[]`: Not played, Main games, Remakes and remasters, In my library (keys from Global Constraints).
  - Routes `series/:id` and `franchise/:id` (`data: { back: true, kind: 'series' | 'franchise' }`, titles "Series · Questloggd" / "Franchise · Questloggd"), both loading `CollectionPage`.
  - `CardGrid` input `titleLink = input<readonly (string | number)[] | null>(null)`: when set, the title is a RouterLink with a trailing 16px chevron (Tint Blue chevron, title text unchanged).

- [ ] **Step 1: Write the failing tests** in collection-cards.spec.ts

```ts
const game = (id: number, extra: Partial<CollectionGame> = {}) =>
  ({ id, name: `G${id}`, first_release_date: 1_000_000 + id, game_type: 0, ...extra }) as CollectionGame;
const mine = (id: number, status: TrackedGame['status']) =>
  [id, { igdbId: id, status } as TrackedGame] as const;

it('counts games and the ones played (Completed or Shelved)', () => {
  const lib = new Map([mine(1, 'completed'), mine(2, 'shelved'), mine(3, 'backlog'), mine(99, 'completed')]);
  expect(collectionSummary('series', [game(1), game(2), game(3), game(4)], lib)).toBe('Series · 4 games · 2 played');
  expect(collectionSummary('franchise', [game(5)], new Map())).toBe('Franchise · 1 game · 0 played');
});

it('tags cards for Not played, remakes, your library, and greys cancelled games', () => {
  const lib = new Map([mine(1, 'completed'), mine(2, 'wishlist')]);
  const cards = collectionCards([game(1), game(2, { game_type: 9 }), game(3, { game_status: 6 })], lib);
  expect(cards.map((c) => c.tags)).toEqual([['main', 'mine'], ['remakes', 'unplayed', 'mine'], ['main', 'unplayed']]);
  expect(cards[2]).toMatchObject({ line: 'Cancelled', dim: true });
  expect(cards[0].link).toEqual(['/game', 1]);
});
```

(Tag order in the implementation must match: type tag, then `unplayed`, then `mine`.)

- [ ] **Step 2: Run and watch it fail**

Run: `npx ng test --watch=false --include src/app/pages/collection/collection-cards.spec.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement collection-cards.ts, then the page**

The page follows CompanyPage's shape (pages/company/company.ts): `id` route input; `kind` from route data; `injectQuery` key `['igdb-collection', kind, id]`, `staleTime` 24h, not enabled for a non-integer id; a muted icon tile (`Layers` / `Library`, as the company page's no-logo tile), the name as the 24px bold h1, the summary line in 15px muted, then `<app-card-grid [cards] [filters]="COLLECTION_FILTERS" allLabel="All games" [initial]="25" [resetKey]="id">`. States: pending skeleton as the company page; error "Couldn’t load this series. Check your connection and try again."; null → "There’s no such series."; zero games → "IGDB lists no games for this series." (franchise wording for franchises). Set the page title through `PageTitle` as other back screens do.

Game page: `series()` passes `id`; the template's `<app-card-grid>` for the series gets `[titleLink]="['/series', s.id]"`.

- [ ] **Step 4: Run the suite and build**

Run: `npx ng test --watch=false` and `npx ng build` → all pass, no warnings.

- [ ] **Step 5: Check in Chrome** (scratchpad Playwright script, test account): open `/series/<Final Fantasy's collection id>` and `/franchise/<id>` (ids from IGDB via the search in Task 4, or the game page's series link on Final Fantasy VII Rebirth): header line, oldest first, Not played filter count, a cancelled game greyed last; `/series/abc` and `/series/999999999` messages; the game page's series title links to the page; 360px no sideways scroll.

- [ ] **Step 6: Commit**

```bash
git add src/app/pages/collection src/app/app.routes.ts src/app/shared/card-grid.ts src/app/pages/game
git commit -m "Series and franchise pages; the game page's series links to its page"
```

---

### Task 4: Search: Franchises, More and Series

**Files:**
- Modify: `src/app/pages/search/search.ts`, `src/app/pages/search/search.html`, `src/app/pages/search/search-status.ts` (no change expected; `allStatus` takes four kinds)

**Interfaces:**
- Consumes: Task 1's `searchCollections`, `searchNamed`, `CollectionSummary`; Task 2's kinds, `MORE_KINDS`, `PREVIEW.franchises`, `shown` / `showMore`.

Behaviour:
- **Segments:** five, labels at 12.5px (`text-[12.5px]!` as library.html:29).
- **More:** after the search field, in the same row (field `flex-1`), a 36px round button (`bg-group`, `text-accent`; `bg-accent-fill text-white` while a More kind is picked) with `Ellipsis` 20px, and a native `<select sheetPicker>` laid invisibly over it as CardGrid's pill does (card-grid.ts:88-118): options "Series" (selected when it's the kind). Picking sets the kind; `aria-label` "More kinds: Series" / "More kinds".
- **Queries** (`SEARCH_CACHE`, `retry: 1`, `keepPreviousData` as step 1):
  - On **All**: games (2 requests as now) + `['igdb-named-search', term]` → `searchNamed(term)`. On success, seed the single-kind caches with `QueryClient.setQueryData`: `['igdb-event-search', term]` = `{ pages: [events], pageParams: [0] }`, `['igdb-company-search', term]` = companies, `['igdb-franchise-search', term]` = franchises. The single-kind event and company queries are enabled only when their kind is picked (not on All any more).
  - **Franchises** alone: `['igdb-franchise-search', term]` → `searchCollections('franchise', term)`; **Series** alone: `['igdb-series-search', term]` → `searchCollections('series', term)`.
- **Rows** for franchise and series results, like company rows: 40px muted tile with `Library` / `Layers` (20px), name, "Franchise · 214 games" (`1 game` singular), chevron; link `['/franchise', id]` / `['/series', id]`. All lists franchises after companies (preview 4, See all → Franchises). One kind: `shown(kind)` rows, "Show 30 more" (`showMore(kind)`) while more are loaded than shown.
- **Status lines:** "No franchises found." / "No series found."; before typing: "Search franchises by name." / "Search series by name."; All's `allStatus` gets four kinds (games, events, companies, franchises), events/companies/franchises from the All query when on All.
- **Placeholder** follows the kind, including Series.

- [ ] **Step 1: Make the changes above.**

- [ ] **Step 2: Build and run the suite**

Run: `npx ng build` and `npx ng test --watch=false` → pass, no warnings.

- [ ] **Step 3: Check in Chrome** (extend the scratchpad script `check.mjs`): All "final fantasy" → 3 IGDB requests, Franchises section with "Final Fantasy · Franchise · N games", See all franchises → no request; More → Series → button blue, no segment selected, placeholder "Series", rows, tap → its page; segments fit at 360 (no sideways scroll, labels not clipped); offline on All → games may show, no crash, failure line only if nothing at all; reload keeps Series picked.

- [ ] **Step 4: Commit**

```bash
git add src/app/pages/search
git commit -m "Search: Franchises segment, More with Series, one multiquery on All"
```

---

### Task 5: Docs and What's new

**Files:** `DESIGN.md`, `PLAN.md`, `api/_lib/changelog.ts`

- [ ] **Step 1:** DESIGN.md: Search's kinds paragraph (five segments, More button, rows for franchises and series, 3 requests on All) and a short paragraph for the Series / Franchise pages; the game page's series section (oldest first, title links). Don't compact anything else.
- [ ] **Step 2:** PLAN.md Log: step 2 entry (spec, plan, what was checked, not on iPhone, branch not merged).
- [ ] **Step 3:** changelog.ts: add to the `2026-12-03-search-kinds` entry's items: "Franchises and series: find one, see its games oldest first and which ones you haven't played." (same id; not pushed, so no extra notification).
- [ ] **Step 4:** `npx ng test --watch=false` → pass; commit:

```bash
git add DESIGN.md PLAN.md api/_lib/changelog.ts docs/superpowers
git commit -m "Search franchises and series: design notes, plan log, What's new"
```

No push, no merge.
