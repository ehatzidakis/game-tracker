# Search: Platforms, Characters and Engines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search can find platforms, characters and engines (under More), each opening its own page; a platform's page shows its European prices over time, release dates and versions.

**Architecture:** A hand-researched euro price table (`src/app/core/console-prices.ts`) with pure helpers for the chart and the list; IGDB queries for the three kinds in `core/igdb.ts`; Search gains three More kinds; a new Platform page; the series page (`pages/collection`) grows into a page for any list of games (series, franchise, character, engine), with server paging for engines over 500 games.

**Tech Stack:** Angular 22 (signals, standalone), TanStack angular-query v5, Tailwind, Vitest via `npx ng test`, IGDB through `api/igdb.ts`.

**Spec:** docs/superpowers/specs/2026-12-03-search-platforms-characters-engines-design.md

## Global Constraints

- Branch `search-kinds`; no merge, no push until step 4 is done too.
- Mobile only: 360px wide with no sideways scroll; iPhone safe areas; 16px+ text in selects (no iOS zoom).
- Pickers are native `<select sheetPicker>` (DESIGN.md).
- Played = Completed or Shelved.
- The game rule for every games list: `game_type = (0,4,8,9,10,11) & version_parent = null` (`COLLECTION_GAME_TYPES`).
- Prices: official eurozone recommended prices (Germany's where they differ); every change has a source URL; nothing guessed.
- A model is a buyable tier; a redesign that replaced a tier continues its line, marked "New model".
- Engines over 500 games load 100 at a time.
- IGDB: about 4 requests a second; the proxy caps a query at 4000 characters.
- DESIGN.md is never compacted. What's new: add to the existing `2026-12-03-search-kinds` entry.
- The second dev server (scratchpad dev2.ts, 4400/3002) is for browser checks; never touch the user's 4300/3001.

## Review Focus

1. **A platform with nothing extra** (no versions, no European date, not in the price table, e.g. PC or Dreamcast): the page shows only its header, no empty sections. Test in Task 5 (`platformView`).
2. **A price gap** (a known change without a sourced price): that model's chart line stops at the gap date and the list says "price not found". Test in Task 1 (`priceLines`, `priceRows`).
3. **Engine over 500 games, switching order:** the page drops loaded pages and fetches from the other end; the count stays IGDB's count; no "played". Test in Task 6 (`engineMode`, query key includes the order).
4. **Search by abbreviation or nickname** ("ps5", "xsx", "nx"): the platform is found and ranked first on an exact abbreviation match. Test in Task 3 (`rankPlatforms`).
5. **Character or engine with no listed games, or an unknown id:** "IGDB lists no games for this character." / "There's no such engine." Test in Task 6 (page copy by kind).

---

### Task 1: The price table's model and helpers

**Files:**
- Create: `src/app/core/console-prices.ts`, `src/app/core/console-prices.spec.ts`

**Interfaces:**
- Produces:
  - `interface PriceModel { key: string; name: string; discontinued?: string /* YYYY-MM-DD */ }`
  - `type PriceChangeKind = 'launch' | 'rise' | 'cut' | 'new-model'`
  - `interface PriceChange { date: string; kind: PriceChangeKind; prices: Record<string, number | null>; note: string; source: string }` — `null` = the change happened but its price wasn't found.
  - `interface ConsolePrices { igdbId: number; models: PriceModel[]; changes: PriceChange[] }` (changes oldest first)
  - `const CONSOLE_PRICES: readonly ConsolePrices[]` (empty here; filled in Task 2)
  - `pricesFor(igdbId: number): ConsolePrices | null`
  - `interface PriceLine { model: PriceModel; points: { date: string; price: number }[]; end: string }` — a step line; `end` is the date it stops (gap, discontinued, or `today`).
  - `priceLines(prices: ConsolePrices, today: string): PriceLine[]` — one per model; a line can be split into several `PriceLine`s by a gap (a `null` stops the current line; the next sourced price starts a new one).
  - `priceSummaries(prices): { model: PriceModel; launch: number; current: number | null }[]` — `current` null when the latest change for it is a gap.
  - `priceRows(prices): { date: string; label: string; prices: { name: string; text: string }[]; source: string }[]` — newest first; label from kind ("Launch", "Price rise", "Price cut", "New model"); text `€549.99` or `price not found`.
  - `formatEuro(n: number): string` → `€499.99`, `€299` (no decimals when whole).

- [ ] **Step 1: Write the failing tests** in `console-prices.spec.ts` with a fixture (not the real table):

```ts
const ps5: ConsolePrices = {
  igdbId: 167,
  models: [{ key: 'disc', name: 'Disc' }, { key: 'digital', name: 'Digital Edition' }, { key: 'pro', name: 'Pro' }],
  changes: [
    { date: '2020-11-19', kind: 'launch', prices: { disc: 499.99, digital: 399.99 }, note: '', source: 'https://a' },
    { date: '2022-08-25', kind: 'rise', prices: { disc: 549.99, digital: 449.99 }, note: '', source: 'https://b' },
    { date: '2024-11-07', kind: 'new-model', prices: { pro: 799.99 }, note: '', source: 'https://c' },
    { date: '2025-04-14', kind: 'rise', prices: { digital: null }, note: '', source: 'https://d' },
  ],
};
it('draws a step line per model, stopping at a gap', () => {
  const lines = priceLines(ps5, '2026-12-03');
  expect(lines.map((l) => [l.model.key, l.points.map((p) => p.price), l.end])).toEqual([
    ['disc', [499.99, 549.99], '2026-12-03'],
    ['digital', [399.99, 449.99], '2025-04-14'],
    ['pro', [799.99], '2026-12-03'],
  ]);
});
it('ends a discontinued model at its date', () => { /* models[0].discontinued = '2023-11-10' → end '2023-11-10' */ });
it('sums up launch → current, current unknown after a gap', () => {
  expect(priceSummaries(ps5).map((s) => [s.model.key, s.launch, s.current])).toEqual([
    ['disc', 499.99, 549.99], ['digital', 399.99, null], ['pro', 799.99, 799.99],
  ]);
});
it('lists changes newest first, saying when a price was not found', () => {
  const rows = priceRows(ps5);
  expect(rows[0]).toEqual({ date: '2025-04-14', label: 'Price rise', prices: [{ name: 'Digital Edition', text: 'price not found' }], source: 'https://d' });
  expect(rows.at(-1)!.label).toBe('Launch');
});
it('formats euros', () => { expect(formatEuro(499.99)).toBe('€499.99'); expect(formatEuro(299)).toBe('€299'); });
```

Plus the **table integrity test** that runs over `CONSOLE_PRICES` (passes while it is empty, guards Task 2):

```ts
it('every console in the table is sourced and well-formed', () => {
  for (const c of CONSOLE_PRICES) {
    const keys = new Set(c.models.map((m) => m.key));
    expect([...c.changes].map((x) => x.date)).toEqual([...c.changes].map((x) => x.date).sort());
    for (const m of c.models) {
      const first = c.changes.find((x) => m.key in x.prices);
      expect(first && typeof first.prices[m.key] === 'number').toBe(true); // a sourced launch price
    }
    for (const x of c.changes) {
      expect(x.source).toMatch(/^https:\/\//);
      for (const [k, v] of Object.entries(x.prices)) { expect(keys.has(k)).toBe(true); if (v !== null) expect(v).toBeGreaterThan(0); }
    }
  }
});
```

- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/console-prices.spec.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the types and helpers above in `console-prices.ts` with `CONSOLE_PRICES = []`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Console prices: table model, chart lines, summaries and rows"`

### Task 2: Research and fill the price table

**Files:**
- Modify: `src/app/core/console-prices.ts`

**Interfaces:** Consumes Task 1's types. Produces `CONSOLE_PRICES` entries for IGDB ids 9, 48, 167, 12, 49, 169, 5, 41, 130, 508.

Models (buyable tiers; redesigns continue a line with a `new-model` change):
- PS3 (9): 20 GB, 60 GB at launch where sold in the eurozone (Europe launched with 60 GB only: then one line), later tiers as sold side by side (e.g. 40 GB / 80 GB, Slim continuing).
- PS4 (48): PS4 (Slim continues it), PS4 Pro.
- PS5 (167): Disc, Digital Edition (Slim continues both), PS5 Pro.
- Xbox 360 (12): Arcade/Core, Pro/Premium, Elite (S and E continue them).
- Xbox One (49): Xbox One (One S continues it), One X; plus One S All-Digital if it was sold alongside.
- Xbox Series X|S (169): Series X, Series S (later storage or digital models as sold side by side).
- Wii (5): Wii. Wii U (41): Basic, Premium. Switch (130): Switch, Lite, OLED. Switch 2 (508): Switch 2 (standalone).

- [ ] **Step 1:** Load web search (`ToolSearch "select:WebSearch"`). For each console, find the eurozone launch price per model and every official price change (date, new price) from the maker's announcement or reputable press (Eurogamer, VGC, The Verge, IGN, GamesIndustry.biz, Nintendo/Sony/Xbox newsrooms). Read the page (web-fetch agent) when a search snippet doesn't state the euro price. Record each change with its source URL. A change found without a sourced euro price → `null` for that model.
- [ ] **Step 2:** Write the entries, oldest change first, with a one-line `note` ("Slim replaces the original at the same price").
- [ ] **Step 3: Run** `npx ng test --watch=false --include src/app/core/console-prices.spec.ts` — Expected: PASS (the integrity test now covers ten consoles).
- [ ] **Step 4:** Ledger a summary: per console, the number of changes and any `null` gaps.
- [ ] **Step 5: Commit** `git commit -m "Console prices: PlayStation, Xbox and Nintendo since the PS3, sourced"`

### Task 3: IGDB: platforms, characters and engines

**Files:**
- Modify: `src/app/core/igdb.ts`, `src/app/core/igdb.spec.ts`, `api/igdb.ts` (enum adds `'characters'`, `'game_engines'`)

**Interfaces:**
- Produces:
  - `interface PlatformSummary { id: number; name: string; abbreviation?: string; logoId?: string; line: string }` — `line` "Console · PlayStation" (type · family, whichever exist; "" when neither).
  - `buildPlatformSearchQuery(term): string` — `fields name, abbreviation, alternative_name, generation, platform_logo.image_id, platform_family.name, platform_type.name; where name ~ *"t"* | abbreviation ~ *"t"* | alternative_name ~ *"t"*; limit 500;`
  - `rankPlatforms(term, hits): PlatformSummary[]` — exact abbreviation or alternative name (case-insensitive) first, then name starts with, then a word starts with, then the rest; ties: newer generation first, then name.
  - `interface CharacterSummary { id: number; name: string; imageId?: string; count: number }`; `buildCharacterSearchQuery(term)` (`fields name, mug_shot.image_id, games.game_type, games.version_parent; where name ~ *"t"*; limit 500;`); `rankCharacters(term, hits)` — count by the game rule (share the counting with `rankCollections`: extract `countListed(games)`), none-counted dropped, tiers as `rankCollections`.
  - `interface EngineSummary { id: number; name: string; logoId?: string; companies: string[] }`; `buildEngineSearchQuery(term)` (`fields name, logo.image_id, companies.name; where name ~ *"t"*; limit 500;`); `rankEngines(term, hits)` — name tiers, then name.
  - `interface PlatformDetails { id; name; logoId?; line: string /* "Console · 9th generation · PlayStation" */; versions: PlatformVersion[] }`, `interface PlatformVersion { id; name; imageId?; summary?; hardware: { label: string; value: string }[]; dates: { region: string; date: number }[] }`; `buildPlatformQuery(id)`; `toPlatformDetails(raw): PlatformDetails`. Region labels: europe → Europe, north_america → North America, australia → Australia, new_zealand → New Zealand, japan → Japan, china → China, asia → Asia, worldwide → Worldwide, korea → Korea, brazil → Brazil. Hardware labels in order: CPU, Graphics, Memory, Storage, Media, Connectivity, OS.
  - `europeanRelease(versions): number | null` — earliest Europe date over all versions, else earliest Worldwide, else null.
  - Service: `searchPlatforms(term)`, `searchCharacters(term)`, `searchEngines(term)`, `platform(id): Promise<PlatformDetails | null>`.

- [ ] **Step 1: Write the failing tests:**
  - `rankPlatforms('ps5', hits)` puts PlayStation 5 (abbreviation PS5) first ahead of "PS5 something"; `rankPlatforms('xsx', …)` finds Xbox Series X|S by alternative name; `rankPlatforms('playstation', …)` orders PS5 (gen 9) before PS4 (gen 8) within the same tier.
  - `rankCharacters` counts only listed games and drops a character whose only games are DLC.
  - `rankEngines('unreal', …)` → "Unreal Engine 4" before "The Unreal Thing" (starts-with tier).
  - `toPlatformDetails` builds `line` "Console · 9th generation · PlayStation" (7 → "7th", 8 → "8th", 1 → "1st", 2 → "2nd", 3 → "3rd"), maps regions to labels, keeps only hardware fields that exist.
  - `europeanRelease`: Europe beats an earlier North America date; falls back to Worldwide; null without either.
  - Query builders escape quotes (`'a"b'` → `a\"b`) as the existing ones do.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/igdb.spec.ts` — Expected: FAIL (not exported).
- [ ] **Step 3: Implement** the above; add `'characters'` and `'game_engines'` to `api/igdb.ts`'s enum (restart the scratch dev server so it reloads).
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npx ng test --watch=false` — Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "IGDB: search platforms, characters and engines; platform details"`

### Task 4: Search: three more kinds

**Files:**
- Modify: `src/app/pages/search/search-state.ts` (+ spec), `search.ts`, `search.html`

**Interfaces:**
- Consumes: Task 3's search methods and summaries.
- Produces: `SearchKind` adds `'platforms' | 'characters' | 'engines'`; `MORE_KINDS` = Series, Platforms, Characters, Engines (placeholders "Series", "Platforms", "Characters", "Engines"); `ListKind` adds the three (30 a page).

- [ ] **Step 1: Write the failing test** in `search-state.spec.ts`: `MORE_KINDS.map((k) => k.kind)` equals `['series', 'platforms', 'characters', 'engines']`; `showMore('platforms')` then `shown('platforms')` is 60 and `shown('engines')` stays 30; changing the words resets both.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/search/search-state.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the state, then in `search.ts`: one `injectQuery` per kind (keys `igdb-platform-search`, `igdb-character-search`, `igdb-engine-search`; enabled only when that kind is picked; `SEARCH_CACHE`, `keepPreviousData`), `single()` cases (none: "No platforms found.", "No characters found.", "No engines found."). In `search.html`: the pill icon `@switch` adds `lucideGamepad2`, `lucideUserRound`, `lucideCog`; before-typing lines "Search consoles and other platforms by name.", "Search characters by name.", "Search game engines by name."; one results section per kind, rows like the franchise rows (40px tile, 5px corners, Raised Grey): platform logo contained (`object-contain`, `logoUrl`), character mug shot cropped, engine logo contained, else the kind's muted icon; second line: platform `line`, character "N games", engine companies joined by ", " (left out when none); rows link to `/platform/:id`, `/character/:id`, `/engine/:id`; Show 30 more as the other lists.
- [ ] **Step 4: Run** `npx ng test --watch=false` — Expected: all pass. Chrome on 4400 at 360px: More → Platforms, type "ps5": PlayStation 5 first; "xsx" finds Xbox Series X|S; Characters "cloud" lists Cloud Strife with a count; Engines "unreal" lists Unreal Engine 4 and 5; the pill shows each kind's icon and name; no sideways scroll; console clean. Ledger the result.
- [ ] **Step 5: Commit** `git commit -m "Search: Platforms, Characters and Engines under More"`

### Task 5: The platform page

**Files:**
- Create: `src/app/pages/platform/platform.ts`, `platform-view.ts`, `platform-view.spec.ts`, `price-chart.ts`, `price-chart.spec.ts`
- Modify: `src/app/app.routes.ts` (`platform/:id`, data `{ back: true }`)

**Interfaces:**
- Consumes: `platform(id)`, `europeanRelease` (Task 3); `pricesFor`, `priceLines`, `priceSummaries`, `priceRows`, `formatEuro` (Task 1).
- Produces:
  - `platformView(details: PlatformDetails, prices: ConsolePrices | null): { releaseLine: string | null; regions: { version: string; dates: { region: string; text: string }[] }[]; showPrices: boolean; versions: PlatformVersion[] }` — `releaseLine` "Out in Europe 19 Nov 2020" (date as "d MMM yyyy", UTC), regions with Europe first then IGDB's order, only versions that have dates.
  - `chartGeometry(lines: PriceLine[], width: number, height: number): { paths: { key: string; d: string }[]; yTicks: { y: number; label: string }[]; xTicks: { x: number; label: string }[] }` — time on x from the first launch to `today`, euros on y from 0 to the highest price rounded up to the next €100; step paths (horizontal then vertical); x ticks per year with room for at most 6 labels.
  - `PriceChart` component (`app-price-chart`, input `lines: PriceLine[]`): an SVG at the container's width × 180px, a line per model in a colour from the dataviz skill's palette, a legend under it (model names with their colour).

- [ ] **Step 1: Write the failing tests:**
  - `platformView` for a platform with no versions, no prices: `releaseLine` null, `regions` [], `showPrices` false, `versions` [] (Review Focus 1).
  - `platformView` with Europe 19 Nov 2020 and NA 12 Nov 2020: `releaseLine` "Out in Europe 19 Nov 2020"; regions list Europe first.
  - `chartGeometry` for the Task 1 fixture at 300×180: three paths; the digital path ends at the x of 2025-04-14 (gap); y ticks top label "€800"; x tick labels are years, at most 6.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/platform/*.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Read the dataviz skill (`Skill dataviz`) before drawing the chart. Page layout per spec: header (80px logo tile, `object-contain`; title; `line`; release line with "Other regions ›" opening a sheet listing `regions`, as the app's raised sheet: version name as a muted 13px heading, rows "Europe · 19 Nov 2020"); **PRICE IN EUROPE** group (chart, summary rows "Disc €499.99 → €549.99" or one price, change rows newest first with "Source ›" opening in a new tab, muted footnote "Official recommended prices in the eurozone. Shops often sell for less."); **VERSIONS** group (picture contained, name, date, summary clamped to 2 lines; tap toggles full summary and hardware rows). Missing sections are left out. "There’s no such platform." for invalid or unknown ids; "Couldn’t load this platform. Check your connection and try again." on error. Page title via `PageTitle` as the collection page does.
- [ ] **Step 4: Run** `npx ng test --watch=false` — Expected: all pass. Chrome on 4400 at 360px: `/platform/167` shows the chart, three models, changes with sources, Out in Europe 19 Nov 2020, Other regions sheet, two versions expanding to hardware; `/platform/6` (PC) shows only its header; `/platform/abc` the no-such message; no sideways scroll; console clean. Screenshot the chart and look at it.
- [ ] **Step 5: Commit** `git commit -m "Platform page: prices in Europe, release dates and versions"`

### Task 6: Character and engine pages

**Files:**
- Modify: `src/app/core/igdb.ts` (+ spec), `src/app/pages/collection/collection.ts`, `collection-cards.ts` (+ spec), `src/app/shared/card-grid.ts` (+ spec), `src/app/app.routes.ts`

**Interfaces:**
- Consumes: `CollectionGame`, `collectionInOrder`, `COLLECTION_ORDERS`, the grid's projected tools (step 2).
- Produces:
  - `type ListPageKind = CollectionKind | 'character' | 'engine'`.
  - `interface ListPage { name: string; imageId?: string; image: 'logo' | 'mug' | null; description?: string; makers: string[]; games: CollectionGame[]; total: number; complete: boolean }`.
  - Service: `character(id): Promise<ListPage | null>` (character with `name, description, mug_shot.image_id, games`, then the listed games among `games` by the rule, ≤500); `engine(id): Promise<ListPage | null>` (multiquery: engine `name, description, logo.image_id, companies.name` + `query games/count "count" { where game_engines = (id) & <rule>; };`; when count ≤ 500, the games too (`limit 500`), `complete: true`; otherwise `games: []`, `complete: false`); `engineGames(id, order: 'newest' | 'oldest', offset: number): Promise<CollectionGame[]>` (core doesn't import from pages; `CollectionOrder` is the same union) (`limit 100`, `sort first_release_date desc|asc`). `collection(kind, id)` returns a `ListPage` too (`image: null`, `makers: []`, `total = games.length`, `complete: true`).
  - `engineMode(page: ListPage): 'all' | 'paged'` → `complete ? 'all' : 'paged'`.
  - `listSummary(kind, page, games, library)`: "Character · 3 games · 1 played", "Engine · 17 games · 3 played", "Engine · 4,213 games" when paged (no played; `toLocaleString('en-GB')`). Replaces `collectionSummary` (keep its tests, add these).
  - CardGrid: inputs `hasMore = input(false)`, `loadingMore = input(false)`, output `needMore = output<void>()`: when every loaded card is shown and `hasMore`, the Show more button reads "Show more" and emits `needMore` ("Loading…" while `loadingMore`).
  - Routes `character/:id` and `engine/:id` → `CollectionPage` with `data: { back: true, kind }`.

- [ ] **Step 1: Write the failing tests:**
  - `listSummary` strings above, including the paged engine with 4213 → "Engine · 4,213 games".
  - `engineMode` all vs paged.
  - CardGrid: with 10 cards, `initial` 10, `hasMore` true → a "Show more" button that emits `needMore`; with `loadingMore` it reads "Loading…".
  - Page copy by kind (pure helper `listPageCopy(kind)`): missing "There’s no such character." / "…engine.", empty "IGDB lists no games for this character." (Review Focus 5).
  - The engine games query key includes the order: `engineGamesKey(id, 'oldest')` → `['igdb-engine-games', id, 'oldest']` (Review Focus 3).
- [ ] **Step 2: Run** the specs — Expected: FAIL.
- [ ] **Step 3: Implement.** `CollectionPage` takes `kind: ListPageKind`: the header shows the mug shot (80px, cropped, 14px corners) or logo (contained) when there is one, else the series/franchise icon (`UserRound` for characters, `Cog` for engines); a description clamped to 3 lines with a "More" text button; engines show "Engine · Epic Games" via `makers`. Paged engines use an `injectInfiniteQuery` (key `engineGamesKey`, 100 a page, next offset while the last page was full), feeding the grid with `hasMore`/`loadingMore`/`needMore`; the order pill switches the key (so pages reset). Everything else as the series page.
- [ ] **Step 4: Run** `npx ng test --watch=false` — Expected: all pass. Chrome on 4400 at 360px: a character (Cloud Strife) with picture, description and games; Unreal Engine 5 (≤500) with played; Unity (paged): "Engine · N games", 100 then Show more loads 100 more, Oldest first refetches from 1990s; unknown ids show their messages; console clean.
- [ ] **Step 5: Commit** `git commit -m "Character and engine pages; engines over 500 games load 100 at a time"`

### Task 7: Engine links on the game page, docs and What's new

**Files:**
- Modify: `src/app/pages/game/game.ts`, `game.html` (+ a spec for the pure helper), `DESIGN.md`, `PLAN.md`, `api/_lib/changelog.ts`

- [ ] **Step 1: Write the failing test:** `engineLinks(details)` → `[{ name: 'Unreal Engine 5', link: ['/engine', 982] }]` from `game_engines` (`buildDetailsQuery` must ask for `game_engines.id`).
- [ ] **Step 2: Run** it — Expected: FAIL.
- [ ] **Step 3: Implement:** the Details section's Engine row shows each engine as a Tint Blue link to its page (comma separated); other rows unchanged.
- [ ] **Step 4:** DESIGN.md: More's kinds, the three row styles, the Platform page (prices, chart, sheet, versions), the character and engine pages, paged engines, the Engine link. PLAN.md Log: step 3 entry (spec, plan, consoles covered, gaps found, checks, not on iPhone, not merged). Changelog `2026-12-03-search-kinds`: add "Platforms: see what a console cost in Europe and how its price changed, when it came out and its versions." and "Characters and engines: find one and see its games."
- [ ] **Step 5: Run** `npx ng test --watch=false` — Expected: all pass. Commit `git commit -m "Engine links on the game page; design notes, plan log, What's new"`. No push, no merge.
