# IGDB Awards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a game's won awards first under "IGDB data" on its page, and give an awards show's event page an "Awards" tab with every category's nominees and winner.

**Architecture:** The existing game and event queries (`buildDetailsQuery`, `buildEventQuery` in `src/app/core/igdb.ts`) ask IGDB for the award data through linked fields. Two pure helpers turn the raw shape into what the pages show. The game page renders a grouped list; the event page wraps "Games shown" and the new list in the existing `segmented` tab control, with the tab kept in the `?tab=` query param.

**Tech Stack:** Angular 22 (signals, standalone components, `withComponentInputBinding`), TanStack Query, Tailwind, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-11-igdb-awards-design.md`

## Global Constraints

- No server change: `/api/igdb`'s endpoint list stays as is. If IGDB won't expand the deep fields, fall back to a `multiquery` (already allowed) on `award_entries` / `award_categories`.
- Everything disappears cleanly with no award data: no awards block, no tabs, the event page as today.
- Game page: only entries with `winner = true`.
- Row copy: category name, then "<show> <year>" ("The Game Awards 2023"); the year is the UTC year of the ceremony's event `start_time`; without a date, the show's name alone.
- Event page: tabs only when at least one category has nominees; it opens on Awards; `?tab=games` / `?tab=awards`. Winner first, marked with the Lucide `Trophy` icon and the word "Winner"; the other nominees A–Z. Categories by id.
- Code comments and test names follow the repo's plain-English style (see existing specs).

## Review Focus

- A category with two winners (a tie): both come first, both marked.
- The same game entered twice in one category: shown once.
- An entry with no game, or a category with no entries: left out; a ceremony whose categories are all empty shows no tabs.
- A ceremony without an event or without a date: the game page row shows the show name alone and isn't a link; undated rows sort last.
- `?tab=awards` on an event with no awards (stale link): the page shows "Games shown" without tabs, not an empty tab.

---

### Task 1: Award data from IGDB

**Files:**

- Modify: `src/app/core/igdb.ts` (`GameDetails`, `EventDetails`, `buildDetailsQuery` ~line 1501, `buildEventQuery` ~line 451; new helpers next to `remakeOf`)
- Test: `src/app/core/igdb.spec.ts`

**Interfaces:**

- Produces:
  - `GameDetails.award_entries?: { winner?: boolean; award_category?: { name: string; award_ceremony?: { award_series?: { name: string }; event?: { id: number; start_time?: number } } } }[]`
  - `EventDetails.award_ceremony?: { award_categories?: { id: number; name: string; award_entries?: { winner?: boolean; game?: GameSummary }[] }[] }`
  - `interface GameAward { category: string; show: string | null; eventId: number | null }`
  - `gameAwards(details: Pick<GameDetails, 'award_entries'>): GameAward[]`
  - `interface AwardCategory { id: number; name: string; nominees: { game: GameSummary; winner: boolean }[] }`
  - `eventAwards(details: Pick<EventDetails, 'award_ceremony'>): AwardCategory[]`

- [ ] **Step 1: Write the failing tests** in a new `describe('awards', …)`:

```ts
it('asks for a game’s award entries through to the show and its event', () => {
  const q = buildDetailsQuery(1);
  expect(q).toContain('award_entries.winner');
  expect(q).toContain('award_entries.award_category.name');
  expect(q).toContain('award_entries.award_category.award_ceremony.award_series.name');
  expect(q).toContain('award_entries.award_category.award_ceremony.event.start_time');
});

it('asks for an event’s categories with each nominee’s name and cover', () => {
  const q = buildEventQuery(1);
  expect(q).toContain('award_ceremony.award_categories.name');
  expect(q).toContain('award_ceremony.award_categories.award_entries.winner');
  expect(q).toContain('award_ceremony.award_categories.award_entries.game.name');
  expect(q).toContain('award_ceremony.award_categories.award_entries.game.cover.image_id');
});

const tga = (year: number, id: number) => ({
  award_series: { name: 'The Game Awards' },
  event: { id, start_time: Date.UTC(year, 11, 8) / 1000 },
});

it('lists a game’s wins, newest show first, then by category, with the show and year', () => {
  expect(
    gameAwards({
      award_entries: [
        { winner: true, award_category: { name: 'Best RPG', award_ceremony: tga(2022, 5) } },
        { winner: false, award_category: { name: 'Best Score', award_ceremony: tga(2023, 6) } },
        {
          winner: true,
          award_category: { name: 'Game of the Year', award_ceremony: tga(2023, 6) },
        },
        { winner: true, award_category: { name: 'Best Narrative', award_ceremony: tga(2023, 6) } },
      ],
    }),
  ).toEqual([
    { category: 'Best Narrative', show: 'The Game Awards 2023', eventId: 6 },
    { category: 'Game of the Year', show: 'The Game Awards 2023', eventId: 6 },
    { category: 'Best RPG', show: 'The Game Awards 2022', eventId: 5 },
  ]);
});

it('names the show alone without a date, and puts undated wins last', () => {
  expect(
    gameAwards({
      award_entries: [
        {
          winner: true,
          award_category: { name: 'Best Art', award_ceremony: { award_series: { name: 'BAFTA' } } },
        },
        { winner: true, award_category: { name: 'Best RPG', award_ceremony: tga(2020, 5) } },
        { winner: true, award_category: { name: 'Best Indie' } },
      ],
    }),
  ).toEqual([
    { category: 'Best RPG', show: 'The Game Awards 2020', eventId: 5 },
    { category: 'Best Art', show: 'BAFTA', eventId: null },
    { category: 'Best Indie', show: null, eventId: null },
  ]);
});

it('has no wins without award entries', () => {
  expect(gameAwards({})).toEqual([]);
});

const game = (id: number, name: string) => ({ id, name });

it('lists an event’s categories by id, winners first then A–Z, each game once', () => {
  expect(
    eventAwards({
      award_ceremony: {
        award_categories: [
          {
            id: 9,
            name: 'Best Score',
            award_entries: [{ winner: true, game: game(3, 'Celeste') }],
          },
          {
            id: 2,
            name: 'Game of the Year',
            award_entries: [
              { game: game(2, 'Zelda') },
              { game: game(1, 'Alan Wake 2') },
              { winner: true, game: game(4, 'Baldur’s Gate 3') },
              { game: game(1, 'Alan Wake 2') },
              { winner: true, game: game(5, 'Tied Game') },
            ],
          },
        ],
      },
    }).map((c) => [c.name, c.nominees.map((n) => `${n.game.name}${n.winner ? ' 🏆' : ''}`)]),
  ).toEqual([
    ['Game of the Year', ['Baldur’s Gate 3 🏆', 'Tied Game 🏆', 'Alan Wake 2', 'Zelda']],
    ['Best Score', ['Celeste 🏆']],
  ]);
});

it('leaves out entries without a game and categories without nominees', () => {
  expect(
    eventAwards({
      award_ceremony: {
        award_categories: [
          { id: 1, name: 'Empty' },
          { id: 2, name: 'No games', award_entries: [{ winner: true }] },
        ],
      },
    }),
  ).toEqual([]);
  expect(eventAwards({})).toEqual([]);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: FAIL (`gameAwards` / `eventAwards` not exported, query assertions fail).

- [ ] **Step 3: Implement.** Add the four field paths to `buildDetailsQuery` (plus `award_entries.award_category.award_ceremony.event` is implied by `.event.start_time`, which returns the event's id) and the four to `buildEventQuery`. Add the types and the two helpers. Winners sort by name A–Z among themselves (`localeCompare`); dedupe nominees by game id, keeping a winning entry over a non-winning one. The year uses `getUTCFullYear()`, like `yearOf` in `card-grid.ts`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/core/igdb.ts src/app/core/igdb.spec.ts
git commit -m "Ask IGDB for award wins and nominees"
```

### Task 2: Won awards on a game's page

**Files:**

- Modify: `src/app/pages/game/game.ts` (an `awards` computed near `shownAt`), `src/app/pages/game/game.html` (~line 408–423, before the DLC outlet)
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**

- Consumes: `gameAwards`, `GameAward` (Task 1)
- Produces: the event link `['/event', 'igdb-' + eventId]` with `queryParams: { tab: 'awards' }`, which Task 3 honours.

- [ ] **Step 1: Write the failing tests** (use the existing `render(game, igdb)` helper):

```ts
it('lists the awards it won first under IGDB data, each opening the show’s Awards tab', async () => {
  const { el } = await render(tracked({}), {
    ...details,
    award_entries: [
      {
        winner: true,
        award_category: {
          name: 'Game of the Year',
          award_ceremony: {
            award_series: { name: 'The Game Awards' },
            event: { id: 753, start_time: Date.UTC(2023, 11, 8) / 1000 },
          },
        },
      },
      {
        winner: true,
        award_category: { name: 'Best Art', award_ceremony: { award_series: { name: 'BAFTA' } } },
      },
      { winner: false, award_category: { name: 'Best Score' } },
    ],
  });
  const section = el.querySelector('section[aria-label="Awards"]')!;
  expect(section.textContent).toContain('Awards · 2');
  const rows = [...section.querySelectorAll('.row')].map((r) =>
    r.textContent!.replace(/\s+/g, ' ').trim(),
  );
  expect(rows).toEqual(['Game of the Year The Game Awards 2023', 'Best Art BAFTA']);
  const link = section.querySelector('a')!;
  expect(link.getAttribute('href')).toBe('/event/igdb-753?tab=awards');
  expect(section.querySelectorAll('a').length).toBe(1);
  // First under the title.
  const title = [...el.querySelectorAll('h2')].find((h) => h.textContent!.trim() === 'IGDB data')!;
  expect(title.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(title.nextElementSibling).toBe(section);
});

it('has no awards section without wins', async () => {
  const { el } = await render(tracked({}), {
    ...details,
    award_entries: [{ winner: false, award_category: { name: 'Best Score' } }],
  });
  expect(el.querySelector('section[aria-label="Awards"]')).toBeNull();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`
Expected: FAIL (no Awards section).

- [ ] **Step 3: Implement.** `protected readonly awards = computed(() => gameAwards(this.details.data() ?? {}))`. Add `awards().length` to the "IGDB data" title condition. Right after the `<h2>IGDB data</h2>` (before the DLC outlet): `<section aria-label="Awards">` with a header styled like the card grid's title (`mt-6 num text-[13px] leading-4.5 text-muted uppercase`, text "Awards · N"), then a `.grouped mt-3` list. Each row: a `.row` that is an `<a [routerLink] [queryParams]="{ tab: 'awards' }">` when `eventId` is set, otherwise a `<div class="row">`; inside, `lucideTrophy` (size 18) then a two-line block: the category (15px) and the show (`text-[13px] text-muted`, omitted when null). Keep a chevron on linked rows like the page's other link rows.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/game/game.ts src/app/pages/game/game.html src/app/pages/game/game.spec.ts
git commit -m "Show a game's won awards first under IGDB data"
```

### Task 3: Awards tab on an event's page

**Files:**

- Modify: `src/app/pages/event/event.ts`
- Create: `src/app/pages/event/event.spec.ts`

**Interfaces:**

- Consumes: `eventAwards`, `AwardCategory` (Task 1); `BrowseService.start(ids, id, fromUrl)` (`src/app/core/browse.ts`); the `?tab=` link from Task 2.
- Produces: `EventPage.tab = input<string | undefined>()` (bound from the query param by `withComponentInputBinding`).

- [ ] **Step 1: Write the failing tests.** Render helper: `provideRouter([{ path: '**', component: Blank }])`, `provideTanStackQuery(new QueryClient())`, `IgdbService` → `{ event: async () => details }`, `EventsService` → `{ byId: signal(new Map()), refreshFromIgdb() {}, addFromIgdb() {}, remove() {} }`, `LibraryService` → `{ byId: signal(new Map()) }`, `EventSheet` → `{ edit: async () => {} }`; set inputs `id: 'igdb-753'` and optionally `tab`; wait as `game.spec.ts` does. Details: `{ id: 753, name: 'The Game Awards 2023', start_time: …, games: [two games], award_ceremony: { award_categories: [GOTY with a winner and two nominees] } }`.

```ts
it('opens on Awards, with each category’s nominees, the winner first and marked', async () => {
  const { el } = await render(awardsShow);
  const tabs = [...el.querySelectorAll('[role="tab"]')];
  expect(tabs.map((t) => t.textContent!.trim())).toEqual(['Games shown', 'Awards']);
  expect(tabs[1].getAttribute('aria-selected')).toBe('true');
  const section = el.querySelector('section[aria-label="Game of the Year"]')!;
  const rows = [...section.querySelectorAll('a')];
  expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
    'Baldur’s Gate 3, Winner',
    'Alan Wake 2',
    'Zelda',
  ]);
  expect(rows[0].getAttribute('href')).toBe('/game/4');
  expect(el.querySelector('section[aria-label="Games shown"]')).toBeNull();
});

it('switches to Games shown, keeping the tab in the address', async () => {
  const { el, fixture } = await render(awardsShow);
  (el.querySelectorAll('[role="tab"]')[0] as HTMLButtonElement).click();
  await fixture.whenStable();
  expect(TestBed.inject(Router).url).toContain('tab=games');
});

it('opens on Games shown when the address says so', async () => {
  const { el } = await render(awardsShow, 'games');
  expect(el.querySelector('section[aria-label="Games shown"]')).not.toBeNull();
});

it('has no tabs for an event without awards, whatever the address says', async () => {
  const { el } = await render({ ...awardsShow, award_ceremony: undefined }, 'awards');
  expect(el.querySelector('[role="tab"]')).toBeNull();
  expect(el.querySelector('section[aria-label="Games shown"]')).not.toBeNull();
});

it('swipes through the category’s nominees from a game opened there', async () => {
  const { el } = await render(awardsShow);
  (el.querySelector('section[aria-label="Game of the Year"] a') as HTMLAnchorElement).click();
  expect(TestBed.inject(BrowseService).neighbours(4)).toEqual({ prev: null, next: 1 });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/pages/event/event.spec.ts`
Expected: FAIL (no tabs).

- [ ] **Step 3: Implement.** `awards = computed(() => eventAwards(this.details.data() ?? {}))`; `shownTab = computed(() => !this.awards().length ? 'games' : this.tab() === 'games' ? 'games' : 'awards')`. Tabs render only when `awards().length && games().length` would leave two tabs; if there are awards but no games shown, render the Awards list alone without tabs. Switching: `router.navigate([], { queryParams: { tab }, replaceUrl: true })`. Tab bar: `<div class="segmented mt-6" role="tablist" aria-label="Show">` with `role="tab"` buttons and `aria-selected`, as in `library.html:23`. Awards list: per category `<section [attr.aria-label]="c.name">` with an `h2.group-header` and a `.grouped` list; each nominee an `<a class="row" [routerLink]="['/game', n.game.id]" [attr.data-browse-id]="n.game.id" (click)="browseFrom(c, n.game.id)">` with a small `app-cover` (`w-10`), the name, and for the winner `lucideTrophy` plus "Winner" in `text-accent`; aria-label "<name>, Winner" or "<name>". `browseFrom` calls `browse.start(c.nominees.map(n => n.game.id), id, router.url)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx ng test --watch=false --include src/app/pages/event/event.spec.ts`
Expected: PASS

- [ ] **Step 5: Run everything, build, commit**

Run: `npx ng test --watch=false && npx ng build`
Expected: all tests pass; build prints `Output location`.

```bash
git add src/app/pages/event/event.ts src/app/pages/event/event.spec.ts
git commit -m "Awards tab on an awards show's page: nominees per category, winner marked"
```

### Task 4: Check against real IGDB data

- [ ] **Step 1:** In the running app (or a deployed preview), open The Game Awards 2023's event page and Baldur's Gate 3's game page. If the award fields come back empty while IGDB's site shows results, switch the affected query to the `multiquery` fallback (Global Constraints) and add a test for the new query. If IGDB simply has no data, note it for the user. This step needs the user's IGDB access: this container has no key.
