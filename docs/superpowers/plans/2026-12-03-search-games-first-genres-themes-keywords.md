# Search step 4: Games first, Genres, Themes, Keywords Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search starts on Games (All removed) with "Also found in" links, every tab shows a start list before typing, and Genres, Themes and Keywords join More, each opening a best-rated paged page of games.

**Architecture:** IGDB builders, parsers and service methods in `core/igdb.ts` (pure, tested); Search state loses `'all'`; the Search page swaps All's previews for per-tab start lists and the also-found line; genre/theme/keyword pages are the list page (`pages/collection`) in its paged mode, generalised from step 3's engine paging.

**Tech Stack:** Angular 22 (signals, standalone), TanStack angular-query v5, IGDB via `api/igdb.ts`, Vitest (`npx ng test --watch=false`), Lucide.

**Spec:** docs/superpowers/specs/2026-12-03-search-games-first-genres-themes-keywords-design.md

## Global Constraints

- Branch `search-kinds`; commit per task; **no push, no merge** (the user asks for that separately). Pushing a What's new entry notifies every user within the hour.
- Mobile only: no sideways scroll at 360px, nothing under 16px in inputs/selects (iOS zoom).
- IGDB: about 4 requests a second; a query string stays under 4000 characters; terms go through `escapeTerm`; ids through `Math.trunc`.
- Game rule everywhere: `version_parent = null & game_type = (0,4,8,9,10,11)` (`COLLECTION_GAME_TYPES`).
- Best rated: `total_rating_count >= 10`, `sort total_rating desc`; muted line "Games with at least 10 ratings"; card line "2017 · 94".
- Copy: "Also found in", "No genres found.", "No themes found.", "No keywords found.", "From the games in your library.", "There’s no such genre." (theme, keyword), "Genre · 41,203 games".
- More order: Series, Platforms, Characters, Engines, Genres, Themes, Keywords. Segments: Games, Events, Companies, Franchises.
- Check in Chrome on the scratch server (http://localhost:4400, API 3002); never touch 4200/4300/3001.

## Review Focus

1. **A device that remembered All** opens on Games, not a broken state (Task 4 test).
2. **An empty library** (or a new account): Companies/Franchises/Series/Engines/Keywords fall back to their muted lines, no empty headers (Task 2 `libraryLists([])` test; Task 6 template).
3. **An also-found count that disagrees with its tab:** companies deduplicated by name, lists capped at 500 ("500+"), characters shown without a number (Task 3 tests).
4. **Best rated vs Newest on the same genre:** Best rated leaves out games under 10 ratings, Newest lists them all, the summary count is IGDB's count by the game rule either way (Task 1 builder tests; Task 7 summary test).
5. **A big library** (an id list past the query cap): the lookup batches and merges counts across batches (Task 2 test).

---

### Task 1: IGDB genres, themes, keywords and paged browsing

**Files:**
- Modify: `src/app/core/igdb.ts` (+ `igdb.spec.ts`), `api/igdb.ts` (endpoint allow-list: `genres`, `themes`, `keywords`)

**Interfaces:**
- Consumes: `ListPage`, `CollectionGame`, `listGamesWhere`, `LIST_GAME_FIELDS`, `ENGINE_PAGE`, `nameTier`, `escapeTerm` (existing).
- Produces:
  - `type BrowseKind = 'genre' | 'theme' | 'keyword'`; `BROWSE_ENDPOINT: Record<BrowseKind, 'genres' | 'themes' | 'keywords'>` (the games field has the same name).
  - `type ListOrder = 'newest' | 'oldest' | 'rated'`; `RATED_MIN = 10`.
  - `interface Tag { id: number; name: string }`.
  - `buildTagListQuery(): string` → `'fields name; sort name asc; limit 500;'`.
  - `filterTags(term: string, tags: readonly Tag[]): Tag[]` — name contains the term (case-insensitive), ranked by `nameTier` then name; an empty term returns all, A–Z.
  - `buildKeywordSearchQuery(term)`, `rankKeywords(term, hits: Tag[]): Tag[]` (name tiers then A–Z; limit 500).
  - `buildPagedGamesQuery(field: 'game_engines' | 'genres' | 'themes' | 'keywords', id, order: ListOrder, offset): string` — fields add `total_rating`; `rated` adds `& total_rating_count >= 10` to the where and sorts `total_rating desc`; newest/oldest as engines. `buildEngineGamesQuery(id, order, offset)` stays as a wrapper.
  - `CollectionGame.total_rating?: number`.
  - Service: `tags(kind: 'genre' | 'theme'): Promise<Tag[]>`, `searchKeywords(term): Promise<Tag[]>`, `browse(kind: BrowseKind, id): Promise<ListPage | null>` (one multiquery: the tag's `name` + `games/count` by the rule; `image: null, makers: [], games: [], complete: false`), `browseGames(kind, id, order: ListOrder, offset): Promise<CollectionGame[]>`.

- [ ] **Step 1: Write the failing tests** (`describe('genres, themes and keywords')`):
  - `buildPagedGamesQuery('genres', 31, 'rated', 100)` contains `where genres = (31) & version_parent = null & game_type = (0,4,8,9,10,11) & total_rating_count >= 10;`, `sort total_rating desc;`, `limit 100;`, `offset 100;`, and `total_rating` in fields; `'newest'` has no `total_rating_count` and sorts `first_release_date desc` (Review Focus 4).
  - `buildEngineGamesQuery(13, 'oldest', 0)` is unchanged (`where game_engines = (13)…`, `sort first_release_date asc;`).
  - `filterTags('ror', [{id:1,name:'Horror'},{id:2,name:'Error'},{id:3,name:'Action'}])` → ids `[2, 1]` (neither starts with "ror", so A–Z: Error, Horror; Action left out); `filterTags('', tags)` → A–Z all.
  - `rankKeywords('time', [{id:1,name:'space time'},{id:2,name:'time travel'},{id:3,name:'time'}])` → ids `[3, 2, 1]`.
  - `buildKeywordSearchQuery('say "hi"')` escapes the quotes and has `limit 500;`.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/igdb.spec.ts` — Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the interfaces above; add `'genres', 'themes', 'keywords'` to the proxy's endpoint list.
- [ ] **Step 4: Run** the same — Expected: PASS. Then the whole suite.
- [ ] **Step 5: Commit** `git commit -m "IGDB: genres, themes, keywords and best-rated paging"`

### Task 2: Your library's companies, franchises, series, engines and keywords

**Files:**
- Modify: `src/app/core/igdb.ts` (+ spec)

**Interfaces:**
- Produces:
  - `interface LibraryItem { id: number; name: string; logoId?: string; count: number }`.
  - `interface LibraryLists { companies; franchises; series; engines; keywords: LibraryItem[] }`.
  - `libraryIdBatches(ids: readonly number[], maxChars = 3000): number[][]` — splits so each `id = (…)` list stays under `maxChars`.
  - `buildLibraryTagsQuery(ids: readonly number[]): string` — `fields involved_companies.developer, involved_companies.publisher, involved_companies.company.name, involved_companies.company.logo.image_id, franchises.name, collections.name, game_engines.name, game_engines.logo.image_id, keywords.name; where id = (…); limit 500;`.
  - `libraryLists(games: readonly IgdbLibraryGame[]): LibraryLists` — per kind, how many distinct games have it, ranked by count desc then name, top 20; companies only as developer or publisher; keywords leave out `BOOKKEEPING_KEYWORDS` (a `Set` of lower-case names; start with: achievements, steam achievements, playstation trophies, xbox achievements, digital distribution, steam trading cards, cloud saves, steam cloud, controller support, full controller support, partial controller support, steam workshop, leaderboards — extend after looking at a real library in Task 6).
  - Service: `libraryLists(ids: readonly number[]): Promise<LibraryLists>` — one `games` query per batch, results merged before ranking.

- [ ] **Step 1: Write the failing tests:**
  - `libraryLists([])` → every list `[]` (Review Focus 2).
  - Two games both by Nintendo (developer) and one by Sony (publisher only) and one company with neither flag → companies `[{name:'Nintendo',count:2}, {name:'Sony',count:1}]`, the third left out; logo id kept.
  - Keywords: `achievements` on both games, `time travel` on one → keywords `[{name:'time travel',count:1}]`.
  - `libraryIdBatches` of 1000 six-digit ids with `maxChars` 3000 → several batches, every id once, each `ids.join(',')` ≤ 3000 (Review Focus 5).
  - A franchise counted once per game even if listed twice on it.
- [ ] **Step 2: Run** the igdb spec — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "IGDB: your library's companies, franchises, series, engines and keywords"`

### Task 3: "Also found in" counts

**Files:**
- Modify: `src/app/core/igdb.ts` (+ spec)

**Interfaces:**
- Consumes: `Tag`, `filterTags` (Task 1); the search builders' where clauses (`buildEventSearchQuery`, `buildCompanySearchQuery`, `buildCollectionSearchQuery`, `buildPlatformSearchQuery`, `buildEngineSearchQuery`, `buildKeywordSearchQuery`, `buildCharacterSearchQuery`) — reuse their `where`, don't copy it.
- Produces:
  - `type FoundKind = 'events' | 'companies' | 'franchises' | 'series' | 'platforms' | 'characters' | 'engines' | 'genres' | 'themes' | 'keywords'` (the `SearchKind`s other than games).
  - `interface AlsoFound { kind: FoundKind; count: number | null }` — `null`: matches exist but the tab's own rule can't be counted here (characters).
  - `buildAlsoFoundQuery(term: string): string` — a multiquery of ≤ 10 parts: `events/count`, `companies` (`fields name;` + its where, `limit 500`), `franchises/count`, `collections/count`, `platforms/count`, `characters/count`, `game_engines/count`, `keywords/count`.
  - `alsoFound(answer, term, genres: Tag[], themes: Tag[]): AlsoFound[]` — tab order (events, companies, franchises, series, platforms, characters, engines, genres, themes, keywords), only kinds with matches; companies counted after the same name de-duplication `rankCompanies` does; genres/themes by `filterTags`; characters `count: null`; for kinds whose tab lists at most 500 (all but events), a count over 500 stays as is (the UI shows "500+").
  - Service: `alsoFound(term, genres, themes): Promise<AlsoFound[]>`.

- [ ] **Step 1: Write the failing tests** (Review Focus 3):
  - An answer with events 3, companies `[{name:'Nintendo'},{name:'NINTENDO'},{name:'Nintendo EPD'}]`, franchises 0, series 2, characters 5, keywords 0, genres/themes lists without matches → `[{kind:'events',count:3},{kind:'companies',count:2},{kind:'series',count:2},{kind:'characters',count:null}]`.
  - Genres `[{id:1,name:'Fighting'}]` with term "fight" → includes `{kind:'genres',count:1}` after characters/engines.
  - `buildAlsoFoundQuery('mario')` has 8 `query ` parts and contains `query characters/count`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "IGDB: also-found counts for a search"`

### Task 4: Search state without All

**Files:**
- Modify: `src/app/pages/search/search-state.ts` (+ spec)

**Interfaces:**
- Produces: `SearchKind` without `'all'`, plus `'genres' | 'themes' | 'keywords'`; `SEARCH_KINDS` = games, events, companies, franchises; `MORE_KINDS` += `{genres,'Genres','Genres'}`, `{themes,'Themes','Themes'}`, `{keywords,'Keywords','Keywords'}`; `ListKind` += the three; `PREVIEW` removed; remembered default `'games'`.

- [ ] **Step 1: Write the failing tests:**
  - With `localStorage['search-kind'] = 'all'` (as `remember` stores it), a new `SearchState` has `kind()` `'games'` (Review Focus 1); with nothing stored, `'games'`.
  - `SEARCH_KINDS.map(k => k.kind)` → `['games','events','companies','franchises']`; `MORE_KINDS` order ends `…,'engines','genres','themes','keywords'`.
  - `showMore('keywords')` → 60.
  - Replace the old "All's placeholder" test.
- [ ] **Step 2: Run** `--include src/app/pages/search/search-state.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** (`search.ts` won't compile until Task 5; this task and Task 5 commit together if the build is red — note it in the ledger.)
- [ ] **Step 4: Run** the spec — Expected: PASS.
- [ ] **Step 5: Commit** with Task 5.

### Task 5: Search page: All gone, Genres, Themes and Keywords

**Files:**
- Modify: `src/app/pages/search/search.ts`, `search.html`, `search-status.ts` (+ specs that reference All), `src/app/core/igdb.ts` (remove `searchNamed`/`buildNamedQuery` if nothing else uses them, with their tests)

**Interfaces:**
- Consumes: Task 1 service methods; Task 4 state.

- [ ] **Step 1: Write the failing tests:** in `search-status.spec.ts` (or the nearest pure spec), anything that encoded All's combined status is removed or rewritten; add a pure test for a new `tagRows(kind, tags)` helper if one is extracted (genre → link `['/genre', id]`, theme → `['/theme', id]`, keyword → `['/keyword', id]`).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Remove All: `namedSearch`, previews, See all, `allState`, the header template, `shows()`'s All branch; Events/Companies/Franchises use their own queries.
  - Genres/Themes: one query per kind for `tags(kind)` (`staleTime` and `gcTime` a day), filtered by `filterTags` as you type (no request); rows like the step-3 rows with a Raised Grey tile and `Shapes`/`Palette`; "No genres found." / "No themes found.".
  - Keywords: `injectQuery` on `searchKeywords` like the other More kinds; `Hash` icon; "No keywords found."; Show 30 more.
  - The More pill icon `@switch` adds `lucideShapes`, `lucidePalette`, `lucideHash`.
- [ ] **Step 4: Run** `npx ng test --watch=false` — Expected: all pass. Chrome 4400 at 360px: Search opens on Games; Genres lists IGDB's genres and filters as you type; "time" on Keywords finds "time travel"; no sideways scroll; console clean.
- [ ] **Step 5: Commit** `git commit -m "Search: Games first, All removed; Genres, Themes and Keywords under More"`

### Task 6: Start lists and "Also found in"

**Files:**
- Modify: `src/app/pages/search/search.ts`, `search.html`; `src/app/core/igdb.ts` (`pricedPlatforms()`)

**Interfaces:**
- Consumes: Task 2 `libraryLists`; Task 3 `alsoFound`; `CONSOLE_PRICES` (`core/console-prices.ts`); `LibraryService.byId()`.
- Produces: `pricedPlatforms(): Promise<PlatformSummary[]>` — one `platforms` query for `CONSOLE_PRICES`' ids, rows in the table's order, mapped as `rankPlatforms` maps them (extract that mapping as `toPlatformSummary` and reuse it).

- [ ] **Step 1: Write the failing tests:** `pricedPlatforms` builder: `buildPricedPlatformsQuery()` has `where id = (9,48,167,12,49,169,5,41,130,508);`; a pure `alsoFoundText(found: AlsoFound)` → "Companies 2", "Companies 500+" (count 501), "Characters" (null).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Before typing, per tab (spec table): Companies/Franchises/Series/Engines/Keywords from one `libraryLists` query (key `['igdb-library-lists', sortedIds]`, `staleTime` a day, enabled only on those tabs with a non-empty library), a group header ("YOUR COMPANIES", "YOUR FRANCHISES", "YOUR SERIES", "YOUR ENGINES", "IN YOUR LIBRARY"), rows as the kind's search rows with "N of your games", footer "From the games in your library."; empty → the kind's muted line. Platforms: "PRICES IN EUROPE" and `pricedPlatforms`. Genres/Themes: "GENRES"/"THEMES" and the whole list. Games and Events unchanged; Characters keeps its line.
  - Run the lookup once against the test account's library in Chrome; add any bookkeeping keyword that tops the list to `BOOKKEEPING_KEYWORDS` (ledger it).
  - "Also found in" on Games after typing: query key `['igdb-also-found', term]`, `SEARCH_CACHE`, enabled only on Games with the term long enough; under the game results and under "No games found."; hidden while loading or on error; links in Tint Blue joined by " · " that call `setKind(kind)` (the term stays) and scroll to the top.
- [ ] **Step 4: Run** the suite — Expected: all pass. Chrome 4400 at 360px: each tab has its start; "final fantasy" on Games shows "Also found in … Franchises …" and tapping it opens Franchises with the same text; "nintendo" shows Companies; 3 IGDB requests per pause on Games; no sideways scroll; console clean.
- [ ] **Step 5: Commit** `git commit -m "Search: a start list on every tab; Also found in"`

### Task 7: Genre, theme and keyword pages

**Files:**
- Modify: `src/app/core/igdb.ts` (`ListPageKind`), `src/app/pages/collection/collection.ts`, `collection-cards.ts` (+ spec), `src/app/app.routes.ts`

**Interfaces:**
- Consumes: Task 1 `browse`, `browseGames`, `ListOrder`, `RATED_MIN`.
- Produces:
  - `ListPageKind` += `'genre' | 'theme' | 'keyword'`; `BROWSE_KINDS` check `isBrowse(kind)`.
  - `BROWSE_ORDERS` = [{rated,'Best rated','Best rated'}, {newest,'Newest first','Newest'}, {oldest,'Oldest first','Oldest'}]; `BROWSE_ORDER_KEY = 'browse-order'` (default `'rated'`).
  - `pagedGamesKey(kind, id, order)` → `['igdb-paged-games', kind, id, order]` (engines move to it).
  - `collectionCards(games, library, { rating: boolean })` — with rating, line "2017 · 94" (rounded `total_rating`; just the year when it has none).
  - `listSummary` nouns Genre, Theme, Keyword; `listPageCopy` for the three.
  - Routes `genre/:id`, `theme/:id`, `keyword/:id` → `CollectionPage`, `data: { back: true, kind }`.

- [ ] **Step 1: Write the failing tests:**
  - `listSummary('genre', {…, total: 41203, complete: false}, lib)` → "Genre · 41,203 games" (Review Focus 4).
  - `collectionCards([{…first_release_date 2017, total_rating: 93.6}], lib, { rating: true })[0].line` → "2017 · 94"; without the option "2017".
  - `pagedGamesKey('genre', 31, 'rated')` → `['igdb-paged-games','genre',31,'rated']`.
  - `listPageCopy('keyword').missing` → "There’s no such keyword.".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement:** the page picks `browse` for the three kinds; header icon `Shapes`/`Palette`/`Hash`; always paged; the order pill offers `BROWSE_ORDERS` on these kinds (else `COLLECTION_ORDERS`), each remembered under its own key; in `rated` order the muted line "Games with at least 10 ratings" above the grid and cards with ratings.
- [ ] **Step 4: Run** the suite — Expected: all pass. Chrome 4400: a genre (Adventure) opens Best rated with ratings on cards and the line above; Newest shows unrated games too; Show more fetches 100; `/genre/abc` "There’s no such genre."; no sideways scroll; console clean.
- [ ] **Step 5: Commit** `git commit -m "Genre, theme and keyword pages, best rated first"`

### Task 8: Game page links, docs, What's new

**Files:**
- Modify: `src/app/core/igdb.ts` (details query asks `genres.id`, `themes.id`; `tagLinks`), `src/app/pages/game/game.ts`, `game.html`, `DESIGN.md`, `PLAN.md`, `api/_lib/changelog.ts`

**Interfaces:**
- Produces: `tagLinks(details, field: 'genres' | 'themes'): { name: string; link: (string | number)[] | null }[]` (link `['/genre', id]` / `['/theme', id]`; null without an id), shown as the Engine row is.

- [ ] **Step 1: Write the failing test:** `tagLinks({ genres: [{ id: 31, name: 'Adventure' }] }, 'genres')` → `[{ name: 'Adventure', link: ['/genre', 31] }]`; `buildDetailsQuery(1)` contains `genres.id` and `themes.id`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; the Genres row falls back to the library's genre names (unlinked) when details haven't loaded, as today.
- [ ] **Step 4:** DESIGN.md (Search's tabs without All, start lists, Also found in, the three pages, Best rated, the links); PLAN.md log entry; a **new** changelog entry at the top: id `2026-12-03-search-games-first`, date `2026-12-03`, title "Search starts on Games", summary "Every tab shows something before you type, and Games tells you where else a name turns up.", items:
  - "Search opens on Games; All is gone. Under the results, “Also found in” takes you to the companies, franchises and more with that name."
  - "Each tab shows something before you type: your library’s companies, franchises and engines, the consoles with prices, every genre and theme."
  - "Genres, themes and keywords: open one to see its best-rated games, or the newest."
  - "On a game’s page, its genres and themes open their pages."
- [ ] **Step 5: Run** `npx ng test --watch=false` — Expected: all pass. Commit `git commit -m "Genre and theme links on the game page; design notes, plan log, What's new"`. No push.
