# Search kinds and paging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A segmented control on Search (All | Games | Events | Companies), All as a short overview with See all, and each kind 30 rows at a time with Show 30 more.

**Architecture:** The IGDB layer (src/app/core/igdb.ts) gains offsets and a pure "next games page" function that keeps rows already shown in place. A small root service keeps the kind (remembered on the phone) and what you typed (for as long as the app is open). The Search page swaps its three plain queries for TanStack infinite queries (games, events) and one 500-company query revealed 30 at a time, each enabled only when its kind is showing.

**Tech Stack:** Angular 22 (signals, standalone components), @tanstack/angular-query-experimental 5 (`injectInfiniteQuery`), Tailwind, Vitest through `ng test`.

**Spec:** docs/superpowers/specs/2026-12-03-search-kinds-design.md

## Global Constraints

- Page size 30 for every kind ("Show 30 more"); games fetch 50 per IGDB search per page; companies one request of `limit 500`.
- All's previews: Games 5, Events 4, Companies 4.
- Kinds and labels in this order: All, Games, Events, Companies.
- Placeholders: "Games, events and companies", "Games", "Events", "Companies".
- Empty texts: "Nothing found." (All), "No games found.", "No events found.", "No companies found."
- Companies before typing: "Search developers and publishers by name."
- No more than 4 IGDB requests per pause in typing on All (today's 4); a single kind sends only its own.
- Rows already shown never move when more load.
- Mobile only: nothing may widen the page or scroll sideways at 360px; 17px input text stays (no iOS zoom).
- Dev server on port 4300 (`npm start`); never stop whatever holds 4200.
- Remembered values go through `remembered()` / `remember()` in core/remembered.ts.

## Review Focus

1. **The same game in two IGDB pages** (name search page 2 returns a game the text search gave on page 1): it must never show twice. Test in Task 1.
2. **Show 30 more fails** (offline): rows stay, the footer says "Couldn't load more. Try again" and tapping it retries. Covered in Task 3's manual check.
3. **Coming back from a game opened on the third page:** same kind, same words, same 90 rows, same scroll, no new IGDB request (Network tab). Task 3's manual check.
4. **A remembered kind that's no longer valid** (old or garbage value in storage): Search opens on All. Test in Task 2.
5. **Typing more while a kind is showing:** the old rows stay dimmed until the new ones arrive, as now (keep previous data); the page count starts again at 30. Task 3's manual check.

---

### Task 1: IGDB paging

**Files:**
- Modify: `src/app/core/igdb.ts` (search queries ~54-138, event search ~267-274, company search ~301-345, `IgdbService.search` / `searchEvents` ~653-672)
- Test: `src/app/core/igdb.spec.ts`

**Interfaces:**
- Produces:
  - `export const SEARCH_PAGE = 30;`
  - `export type IgdbGame` (the existing interface, now exported)
  - `buildSearchQuery(term: string, offset = 0): string`, `buildNameQuery(term: string, offset = 0): string`: add `offset N;` when N > 0; limit stays 50 (`FETCH_LIMIT`).
  - `rankSearchResults(term, searchHits, nameHits): IgdbGame[]`: same order, **no cap** (drop the `MAX_RESULTS` slice).
  - `export interface GamePageParam { offset: number; carry: IgdbGame[]; shown: number[]; exhausted: boolean }` and `export const FIRST_GAME_PAGE: GamePageParam = { offset: 0, carry: [], shown: [], exhausted: false }`
  - `export interface GamePage { games: GameSearchResult[]; next: GamePageParam | null }`
  - `export function needsFetch(param: GamePageParam): boolean`: true when `!param.exhausted && param.carry.length < SEARCH_PAGE`.
  - `export function nextGamePage(term: string, param: GamePageParam, hits: { search: IgdbGame[]; name: IgdbGame[] } | null): GamePage`
  - `IgdbService.searchGames(term: string, param: GamePageParam): Promise<GamePage>`
  - `IgdbService.search(term)`: unchanged contract (first 30), now `searchGames(term, FIRST_GAME_PAGE)` → `.games` (the PlayStation page uses it).
  - `buildEventSearchQuery(term: string, offset = 0)`: `limit 30;` plus `offset N;` when N > 0. `IgdbService.searchEvents(term: string, offset = 0)`.
  - `buildCompanySearchQuery(term)`: `limit 500;`. `rankCompanies` returns every ranked company (drop `SHOWN_COMPANIES`).

`nextGamePage` rules (the part the signature doesn't determine):
- Pool = `param.carry` followed by `hits.search` and `hits.name` (when `hits` isn't null), without ids in `param.shown`, ranked with `rankSearchResults(term, [...carry, ...hits.search], hits.name)`.
- `games` = first `SEARCH_PAGE` of the pool, through `toSearchResult`; the rest is the new carry.
- `exhausted` = `param.exhausted` when not fetched; otherwise both `hits.search.length` and `hits.name.length` under 50.
- `next` = null when the new carry is empty and `exhausted`; otherwise `{ offset: param.offset + (fetched ? 50 : 0), carry, shown: [...param.shown, ...ids of games], exhausted }`.
- `searchGames`: fetch both queries at `param.offset` only when `needsFetch(param)`; the text search must succeed, a failed name search counts as `[]` (as today).

- [ ] **Step 1: Write the failing tests** in `igdb.spec.ts`

```ts
describe('search paging', () => {
  const hit = (id: number, extra: Partial<IgdbGame> = {}) =>
    ({ id, name: `Zelda ${id}`, total_rating_count: 500, first_release_date: 1_600_000_000 - id, ...extra }) as IgdbGame;
  const many = (from: number, n: number) => Array.from({ length: n }, (_, i) => hit(from + i));

  it('adds offsets to both game searches after the first page', () => {
    expect(buildSearchQuery('zelda', 50)).toContain('offset 50;');
    expect(buildNameQuery('zelda', 100)).toContain('offset 100;');
    expect(buildSearchQuery('zelda')).not.toContain('offset');
  });

  it('shows 30, keeps the rest for the next page, and never repeats a game', () => {
    const first = nextGamePage('zelda', FIRST_GAME_PAGE, { search: many(1, 50), name: many(40, 50) });
    expect(first.games).toHaveLength(30);
    expect(first.next).toMatchObject({ offset: 50, exhausted: false });
    expect(first.next!.carry).toHaveLength(59); // 89 unique, 30 shown
    expect(needsFetch(first.next!)).toBe(false);

    const second = nextGamePage('zelda', first.next!, null);
    const ids = [...first.games, ...second.games].map((g) => g.id);
    expect(new Set(ids).size).toBe(60);
    expect(second.next!.offset).toBe(50);
  });

  it('drops games already shown when a later page brings them again', () => {
    const param = { offset: 50, carry: [], shown: [1, 2], exhausted: false };
    const page = nextGamePage('zelda', param, { search: [hit(1), hit(3)], name: [hit(2)] });
    expect(page.games.map((g) => g.id)).toEqual([3]);
  });

  it('ends when both searches came back short and nothing is left over', () => {
    const page = nextGamePage('zelda', FIRST_GAME_PAGE, { search: many(1, 10), name: many(5, 10) });
    expect(page.games).toHaveLength(14);
    expect(page.next).toBeNull();
  });

  it('pages events 30 at a time and asks for up to 500 companies', () => {
    expect(buildEventSearchQuery('state', 30)).toContain('limit 30;');
    expect(buildEventSearchQuery('state', 30)).toContain('offset 30;');
    expect(buildCompanySearchQuery('sony')).toContain('limit 500;');
  });

  it('ranks every company it is given, not just 20', () => {
    const hits = Array.from({ length: 45 }, (_, i) => ({ id: i, name: `Studio ${i}`, developed: [1] }));
    expect(rankCompanies('studio', hits)).toHaveLength(45);
  });
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: FAIL (`nextGamePage`, `FIRST_GAME_PAGE`, `needsFetch` not exported; no offset; limit 20).

- [ ] **Step 3: Implement the Interfaces above in `src/app/core/igdb.ts`**

- [ ] **Step 4: Run the whole suite**

Run: `npx ng test --watch=false`
Expected: all pass (existing `rankSearchResults`, company and event query tests unchanged).

- [ ] **Step 5: Commit**

```bash
git add src/app/core/igdb.ts src/app/core/igdb.spec.ts
git commit -m "Search: IGDB paging for games, events and companies"
```

---

### Task 2: What you're searching for, kept

**Files:**
- Create: `src/app/pages/search/search-state.ts`
- Test: `src/app/pages/search/search-state.spec.ts`

**Interfaces:**
- Produces:
  - `export type SearchKind = 'all' | 'games' | 'events' | 'companies';`
  - `export const SEARCH_KINDS: readonly { kind: SearchKind; label: string; placeholder: string }[]` in the order and wording of Global Constraints.
  - `export const PREVIEW: Record<'games' | 'events' | 'companies', number> = { games: 5, events: 4, companies: 4 };`
  - `export const SEARCH_KIND_KEY = 'search-kind';`
  - `@Injectable({ providedIn: 'root' }) export class SearchState { readonly term: WritableSignal<string>; readonly kind: Signal<SearchKind>; setKind(kind: SearchKind): void }`: `kind` starts from `remembered(SEARCH_KIND_KEY, 'all', kinds)`; `setKind` sets and remembers; `term` starts `''` and lives as long as the app (root service).

- [ ] **Step 1: Write the failing tests**

```ts
describe('SearchState', () => {
  beforeEach(() => localStorage.clear());

  it('starts on All and remembers the kind you pick', () => {
    expect(TestBed.inject(SearchState).kind()).toBe('all');
    TestBed.inject(SearchState).setKind('companies');
    expect(localStorage.getItem(SEARCH_KIND_KEY)).toBe('companies');
  });

  it('opens on the remembered kind, and on All when what is stored is not a kind', () => {
    localStorage.setItem(SEARCH_KIND_KEY, 'events');
    expect(new SearchState().kind()).toBe('events');
    localStorage.setItem(SEARCH_KIND_KEY, 'franchises-old');
    expect(new SearchState().kind()).toBe('all');
  });
});
```

(Use `TestBed.runInInjectionContext` or plain `new` as the other `core/*.spec.ts` services do; the service has no injected dependencies.)

- [ ] **Step 2: Run and watch it fail**

Run: `npx ng test --watch=false --include src/app/pages/search/search-state.spec.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `search-state.ts`**

- [ ] **Step 4: Run it again**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/search/search-state.ts src/app/pages/search/search-state.spec.ts
git commit -m "Search: the kind you pick is remembered, what you typed is kept"
```

---

### Task 3: The Search page

**Files:**
- Modify: `src/app/pages/search/search.ts`, `src/app/pages/search/search.html`

**Interfaces:**
- Consumes: Task 1's `searchGames`, `FIRST_GAME_PAGE`, `GamePage`, `SEARCH_PAGE`, `searchEvents(term, offset)`, `searchCompanies(term)` (now up to 500, ranked); Task 2's `SearchState`, `SEARCH_KINDS`, `PREVIEW`.

Behaviour, all from the spec:

- **Term:** `term` becomes `SearchState.term` (so it survives leaving and coming back). If the route has `?q=`, set the term to it and `setKind('games')`.
- **Picker:** a `.segmented` control with `role="tablist"` / `aria-selected`, as Library's (library.html:22-30), inside `.pinned-top` under the search field (`mt-3`); one button per `SEARCH_KINDS`. The field's placeholder and `aria-label` follow the kind.
- **Queries**, each `enabled` only when the term is long enough and its kind shows (`all` or itself), `staleTime` 5 min and `placeholderData: keepPreviousData` as now:
  - games: `injectInfiniteQuery`, key `['igdb-search-games', term]`, `initialPageParam: FIRST_GAME_PAGE`, `getNextPageParam: (last) => last.next ?? undefined`.
  - events: `injectInfiniteQuery`, key `['igdb-event-search', term]`, `initialPageParam: 0`, next `pages.length * SEARCH_PAGE` while the last page has `SEARCH_PAGE` rows.
  - companies: `injectQuery`, key `['igdb-company-search', term]`; a `companyShown` signal starting at `SEARCH_PAGE`, +30 per tap, reset to 30 when the term or kind changes.
  - Shared keys mean All and a single kind read the same cache: switching to a kind after All asks IGDB nothing new.
- **All:** sections Games / Events / Companies (existing `group-header`, row markup unchanged), each only if it found something, showing `PREVIEW[kind]` rows; **See all** (accent text with a chevron, as the strips' "See all" in search.html:47-56, inside the header row) only when the kind has more than its preview (more rows loaded, or `hasNextPage`). See all → `setKind(kind)` and scroll `<main>` to the top. Nothing found in all three → "Nothing found." Remove the events/companies `eventCount` / `companyCount` / `SHOWN_*` "Show N more" logic.
- **One kind:** no section header; all loaded rows; footer button (`group-footer text-accent!`, as today's "Show N more") reading "Show 30 more", "Loading…" while fetching (disabled), "Couldn't load more. Try again" after a failed next page; hidden when there's nothing more. Empty: the kind's text from Global Constraints. A failed first page: "Search failed. Check your connection and try again." for that kind (today only games had it).
- **Before typing:** All as now; Games the three strips only; Events the Upcoming events strip only; Companies the muted footer line. "Search: newest games come first." only on All and Games. Discover and upcoming-events queries run only when their part is showing.

- [ ] **Step 1: Make the changes above**

- [ ] **Step 2: Build and run the suite**

Run: `npx ng build` then `npx ng test --watch=false`
Expected: build succeeds with no new warnings; all tests pass.

- [ ] **Step 3: Check it in Chrome at phone size**

Run `npm start` (port 4300), sign in with the test account, device toolbar at 390×844 and 360×740. Check, with the Network tab open:
- "zelda" on All: 5 games, 4 events or fewer, 4 companies, See all where there are more; 4 requests per pause in typing.
- See all on Companies: Companies segment selected, at the top, 30 rows, Show 30 more reveals 30 more with no request.
- Games: Show 30 more twice → 90 rows, no repeats, the first 30 unchanged.
- Events: "state" → Show 30 more if IGDB has more than 30.
- Offline (Network → Offline) then Show 30 more → "Couldn't load more. Try again"; back online, tap → loads (Review Focus 2).
- Open a game from the third page, Back → same kind, words, rows and scroll; no request (Review Focus 3).
- Type more letters on Games → old rows dim, then 30 new rows (Review Focus 5).
- Reload → the kind is remembered, the words are not.
- Calendar search with no match → "Search all games for '…'" opens on Games with the words.
- Before typing on each kind shows what the spec says; no sideways scroll at 360px; the segmented labels fit.

- [ ] **Step 4: Commit**

```bash
git add src/app/pages/search/search.ts src/app/pages/search/search.html
git commit -m "Search: pick All, Games, Events or Companies; 30 at a time"
```

---

### Task 4: Docs and What's new

**Files:**
- Modify: `DESIGN.md` (the Search parts: the search field line ~306 and wherever Search's results are described), `PLAN.md` (Log), `api/_lib/changelog.ts`

- [ ] **Step 1: DESIGN.md**: describe the Search segmented control (also add "Search's kind" to the Segmented Control's Use line ~298), All's previews with See all, 30 at a time with Show 30 more, and before-typing per kind. Don't compact anything else in DESIGN.md.

- [ ] **Step 2: PLAN.md**: a 2026-12-03 Log entry linking the spec and this plan, what was checked in Chrome, and that the iPhone check is still to do.

- [ ] **Step 3: Draft the What's new entry** (new id `2026-12-03-search-kinds`, newest first), in player language, for example: title "Search for just games, events or companies", points: pick All, Games, Events or Companies under the search field; All shows a few of each with See all; Show 30 more to keep going. **Show the wording to the user and wait for their OK before committing** (pushing it notifies everyone within the hour).

- [ ] **Step 4: Run the suite once more and commit**

Run: `npx ng test --watch=false` → all pass.

```bash
git add DESIGN.md PLAN.md api/_lib/changelog.ts docs/superpowers
git commit -m "Search kinds: design notes, plan log and What's new"
```

Pushing waits for the user.
