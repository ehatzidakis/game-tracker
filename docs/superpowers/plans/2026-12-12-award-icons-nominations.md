# Award Icons and Nominations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** List a game's nominations with its wins under "Awards", and show IGDB's award category icons on the game page and on an event's Awards tab.

**Architecture:** The award requests in `src/app/core/igdb.ts` (`buildGameAwardsQuery`, `buildEventAwardEntriesQuery`, `buildEventAwardsQuery`) also ask for the category's icon and its type's icon. `gameAwards` keeps non-winning entries and marks each row won or nominated; `eventAwards` carries an icon id per category. The pages render the icon with a Lucide fallback on the game page only.

**Tech Stack:** Angular 22, TanStack Query, Tailwind, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-12-award-icons-nominations-design.md`

## Global Constraints

- No server change (`api/igdb.ts` untouched).
- Icon rule: `award_category_icon.image_id`, else `award_category_type.award_category_type_icon.image_id`, else none.
- Game page fallback icons: Lucide `Trophy` for wins, Lucide `Award` for nominations. Event headers: no fallback.
- Game page order: wins first, then nominations; within each, newest show first (undated last), then category name.
- Header copy: "Awards · 2 won · 3 nominated"; a zero part is left out.
- Row second line: "<show> · Won" / "<show> · Nominated"; "Won" / "Nominated" alone without a show.

## Review Focus

- A game entered twice in one category at one show, one entry winning: one row, as a win.
- A category with only a type icon: the type's icon is used.
- An icon image that fails to load on the phone: the row still reads fine (fixed-size box, no broken-image glyph shown large).
- A game with nominations but no wins: header "Awards · 3 nominated", award icons as fallback.
- An event category with no icon: header unchanged from today.

---

### Task 1: Icons and nominations in the award data

**Files:**

- Modify: `src/app/core/igdb.ts` (`GameDetails.award_entries`, `EventDetails.award_ceremony`, `AwardEntryHit`, `GameAward`, `gameAwards`, `AwardCategory`, `eventAwards`, `ceremonyOfEntries`, the three award queries; new `awardIconId`, `awardIconUrl` next to `logoUrl`)
- Test: `src/app/core/igdb.spec.ts`

**Interfaces:**

- Produces:
  - `interface AwardIcons { award_category_icon?: { image_id: string }; award_category_type?: { award_category_type_icon?: { image_id: string } } }`, intersected into every award-category shape above.
  - `awardIconId(category: AwardIcons): string | null`
  - `awardIconUrl(imageId: string): string` → `https://images.igdb.com/igdb/image/upload/t_thumb/${imageId}.png`
  - `GameAward` gains `won: boolean` and `iconId: string | null`.
  - `AwardCategory` gains `iconId: string | null`.

- [ ] **Step 1: Write the failing tests** (in the existing `describe('awards', …)` and `describe('an event’s awards, found from its award entries', …)`):

```ts
it('asks for each category’s icon and its type’s icon', () => {
  for (const [q, prefix] of [
    [buildGameAwardsQuery(1), 'award_entries.award_category.'],
    [buildEventAwardEntriesQuery(1), 'award_category.'],
    [buildEventAwardsQuery(1), 'award_ceremony.award_categories.'],
  ] as const) {
    expect(q).toContain(`${prefix}award_category_icon.image_id`);
    expect(q).toContain(`${prefix}award_category_type.award_category_type_icon.image_id`);
  }
});

it('picks the category’s icon, else its type’s', () => {
  expect(
    awardIconId({
      award_category_icon: { image_id: 'c1' },
      award_category_type: { award_category_type_icon: { image_id: 't1' } },
    }),
  ).toBe('c1');
  expect(
    awardIconId({ award_category_type: { award_category_type_icon: { image_id: 't1' } } }),
  ).toBe('t1');
  expect(awardIconId({})).toBeNull();
  expect(awardIconUrl('c1')).toBe('https://images.igdb.com/igdb/image/upload/t_thumb/c1.png');
});

it('lists wins first, then nominations, each newest show first, with icons', () => {
  const at = (name: string, year: number, extra = {}) => ({
    name,
    award_ceremony: tga(year, year),
    ...extra,
  });
  expect(
    gameAwards({
      award_entries: [
        { award_category: at('Best Score', 2023, { award_category_icon: { image_id: 'i1' } }) },
        { winner: true, award_category: at('Best RPG', 2022) },
        { award_category: at('Best Art', 2024) },
        { winner: true, award_category: at('Game of the Year', 2023) },
      ],
    }).map((a) => [a.category, a.won, a.iconId]),
  ).toEqual([
    ['Game of the Year', true, null],
    ['Best RPG', true, null],
    ['Best Art', false, null],
    ['Best Score', false, 'i1'],
  ]);
});

it('keeps a game entered twice in one category once, as a win', () => {
  const category = { name: 'Best Indie', award_ceremony: tga(2023, 6) };
  expect(
    gameAwards({
      award_entries: [{ award_category: category }, { winner: true, award_category: category }],
    }),
  ).toEqual([
    { category: 'Best Indie', show: 'The Game Awards 2023', eventId: 6, won: true, iconId: null },
  ]);
});

it('carries each category’s icon onto the event’s awards, from either lookup', () => {
  const icon = { award_category_icon: { image_id: 'c1' } };
  const viaEntries = ceremonyOfEntries([
    { winner: true, game: { id: 1, name: 'A' }, award_category: { id: 2, name: 'GOTY', ...icon } },
  ]);
  expect(eventAwards(viaEntries)[0].iconId).toBe('c1');
  expect(
    eventAwards({
      award_ceremony: {
        award_categories: [
          {
            id: 2,
            name: 'GOTY',
            ...icon,
            award_entries: [{ winner: true, game: { id: 1, name: 'A' } }],
          },
        ],
      },
    })[0].iconId,
  ).toBe('c1');
});
```

Update the existing `gameAwards` tests: their expected objects gain `won: true, iconId: null`; the 2026-12-11 test that drops a non-winning "Best Score" now expects it as `won: false` after the wins.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: FAIL (missing exports / fields).

- [ ] **Step 3: Implement.** Add the two icon field paths to each award query. `gameAwards` keeps every entry with a category; dedupes by `category name + show + eventId`, a win beating a nomination; sorts by `won` (wins first), then start desc (undated last), then category name. `ceremonyOfEntries` spreads the category's icon fields along. `eventAwards` sets `iconId: awardIconId(c)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx ng test --watch=false --include src/app/core/igdb.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/core/igdb.ts src/app/core/igdb.spec.ts
git commit -m "Ask IGDB for award icons, and keep a game's nominations"
```

### Task 2: Wins and nominations on a game's page

**Files:**

- Modify: `src/app/pages/game/game.html` (the Awards section), `src/app/pages/game/game.ts` (header counts, `awardIconUrl`, `LucideAward` import)
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**

- Consumes: `GameAward.won`, `GameAward.iconId`, `awardIconUrl` (Task 1).

- [ ] **Step 1: Write the failing tests.** Update "lists the awards it won first under IGDB data…": with the existing fixture (two wins and the non-winning "Best Score" without a show), expect the header "Awards · 2 won · 1 nominated", and rows `['Game of the Year The Game Awards 2023 · Won', 'Best Art BAFTA · Won', 'Best Score Nominated']`. Rename "has no awards section without wins" to:

```ts
it('lists nominations alone when it won nothing', async () => {
  const { el } = await render(tracked({}), {
    ...details,
    award_entries: [{ winner: false, award_category: { name: 'Best Score' } }],
  });
  const section = el.querySelector('section[aria-label="Awards"]')!;
  expect(section.textContent).toContain('Awards · 1 nominated');
  expect(section.textContent).not.toContain('won');
});

it('shows a category’s icon, else a trophy for a win and an award for a nomination', async () => {
  const { el } = await render(tracked({}), {
    ...details,
    award_entries: [
      { winner: true, award_category: { name: 'GOTY', award_category_icon: { image_id: 'c1' } } },
      { winner: true, award_category: { name: 'Best Art' } },
      { award_category: { name: 'Best Score' } },
    ],
  });
  const rows = [...el.querySelectorAll('section[aria-label="Awards"] .row')];
  expect(rows[0].querySelector('img')!.getAttribute('src')).toBe(
    'https://images.igdb.com/igdb/image/upload/t_thumb/c1.png',
  );
  expect(rows[1].querySelector('img')).toBeNull();
  expect(rows[1].querySelector('svg.lucide-trophy, svg[lucidetrophy]')).not.toBeNull();
  expect(rows[2].querySelector('svg.lucide-award, svg[lucideaward]')).not.toBeNull();
});
```

(Use whichever selector the existing specs use to find a Lucide icon; check `card-grid.spec.ts`.)

- [ ] **Step 2: Run them to verify they fail**

Run: `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement.** Header: `awardsHeading = computed(() => …)` producing "Awards · 2 won · 3 nominated". Row icon: a `size-6 shrink-0` box holding `<img [src]="awardIconUrl(id)" alt="" class="size-6 object-contain" loading="lazy">` when `iconId`, else `lucideTrophy` (won) / `lucideAward` (nominated), both `text-accent`. Second line: show + " · Won"/" · Nominated", or the word alone.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/game
git commit -m "A game's nominations with its wins, with award icons"
```

### Task 3: Category icons on an event's Awards tab

**Files:**

- Modify: `src/app/pages/event/event.ts` (category header)
- Test: `src/app/pages/event/event.spec.ts`

**Interfaces:**

- Consumes: `AwardCategory.iconId`, `awardIconUrl` (Task 1).

- [ ] **Step 1: Write the failing test**

```ts
it('shows a category’s icon by its title, and none when it has none', async () => {
  const { el } = await render({
    ...awardsShow,
    award_ceremony: {
      award_categories: [
        {
          id: 2,
          name: 'Game of the Year',
          award_category_icon: { image_id: 'c1' },
          award_entries: [{ winner: true, game: game(4, 'B') }],
        },
        { id: 3, name: 'Best Score', award_entries: [{ winner: true, game: game(5, 'C') }] },
      ],
    },
  });
  const header = (name: string) => el.querySelector(`section[aria-label="${name}"] h2`)!;
  expect(header('Game of the Year').querySelector('img')!.getAttribute('src')).toBe(
    'https://images.igdb.com/igdb/image/upload/t_thumb/c1.png',
  );
  expect(header('Best Score').querySelector('img')).toBeNull();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx ng test --watch=false --include src/app/pages/event/event.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement.** In the header (both the toggle button and the plain title), a `size-5 shrink-0 object-contain` `<img alt="">` before the name when `c.iconId`; the name in a flex row with `gap-2`.

- [ ] **Step 4: Run everything, build, commit**

Run: `npx ng test --watch=false && npx ng build`
Expected: all pass; build prints `Output location`.

```bash
git add src/app/pages/event
git commit -m "Award category icons on an event's Awards tab"
```
