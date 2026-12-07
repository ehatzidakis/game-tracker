# Library Tab Order Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each person orders the Library's five tabs in Settings by dragging, and their Library opens on the first one.

**Architecture:** A small pure module (`library-tabs.ts`) owns the tab type, the default order, repairing a saved order, moving a tab and the tab remembered while the app is open. The order is saved in the account (`UserSettings.libraryTabs`, Firestore `users/{uid}`) through `LibraryService.saveSettings`. The Library reads it to order its segmented control and to pick the opening tab; a new screen `/settings/library-tabs` edits it with drag handles written in-app (pointer events, no library).

**Tech Stack:** Angular 22 (signals, standalone components), Tailwind 4, Firebase Firestore, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-07-library-tab-order-design.md`

## Global Constraints

- Mobile only: phone layout, iPhone safe areas, no sideways scroll, no pinch zoom.
- Every change saves instantly; no Save buttons.
- Saved to the account (`UserSettings.libraryTabs`), not the phone. Default and fallback: `completed, wishlist, backlog, shelved, events`.
- Copy, exactly: Settings section title "Library", row "Tab order"; screen title "Tab order"; first row's note "Opens first"; footer "The Library opens on the first tab."
- No new dependencies.
- Dev server on port 4300, never 4200 (shared with another project). Test account `claude-ui-test@example.com` stays.
- Run `npx prettier --write` on touched files; `npx tsc -p tsconfig.app.json --noEmit` clean.

## Review Focus

1. **Settings arrive after the Library renders** (Firestore's cache answers a moment after open): the Library must show the saved first tab once it arrives, not stay on Completed. Pinned by Task 2's `openingTab` test (no remembered tab → order's first, recomputed from the order signal).
2. **A damaged saved order** (unknown key, duplicate, missing tab, not an array): every tab still shows, once. Pinned by Task 1's `tabOrder` tests.
3. **A drag released past either end of the list** lands first or last, never out of range. Pinned by Task 1's `dropIndex` tests.
4. **A tap on a handle, or a drag released where it started**, saves nothing. Pinned by Task 3's "no save" test.
5. **Order changed while a tab is remembered** (you were on Wishlist, then reordered): the next Library visit opens on the new first tab. Pinned by Task 3's test that saving calls `forgetLibraryTab()`.

---

### Task 1: Tab order model

**Files:**
- Create: `src/app/pages/library/library-tabs.ts`
- Create: `src/app/pages/library/library-tabs.spec.ts`
- Modify: `api/_lib/models.ts` (`UserSettings`, around line 315)

**Interfaces:**
- Produces (all exported from `library-tabs.ts`):
  - `type LibraryTab = Status | 'events'`
  - `const DEFAULT_TAB_ORDER: readonly LibraryTab[]` = `['completed', 'wishlist', 'backlog', 'shelved', 'events']`
  - `tabOrder(saved: unknown): LibraryTab[]`: the saved order repaired
  - `moveTab(order: readonly LibraryTab[], from: number, to: number): LibraryTab[]`: a new array
  - `dropIndex(from: number, dy: number, rowHeight: number, count: number): number`
  - `tabLabel(tab: LibraryTab): string`: `statusLabel(tab)` for a status, `'Events'` for events
  - `rememberLibraryTab(tab: LibraryTab): void`, `rememberedLibraryTab(): LibraryTab | null`, `forgetLibraryTab(): void`: the tab kept while the app is open (a module-level variable, starts `null`)
  - `openingTab(remembered: LibraryTab | null, order: readonly LibraryTab[]): LibraryTab`: `remembered ?? order[0]`
- `UserSettings.libraryTabs?: (Status | 'events')[]` with a doc comment: "The Library's tabs in your order; it opens on the first. Today's order when unset."

- [ ] **Step 1: Write the failing tests** in `library-tabs.spec.ts` (`import { describe, expect, it } from 'vitest'`):

```ts
it('keeps a saved order', () => {
  expect(tabOrder(['backlog', 'events', 'completed', 'wishlist', 'shelved']))
    .toEqual(['backlog', 'events', 'completed', 'wishlist', 'shelved']);
});
it('uses the default order without a saved one', () => {
  expect(tabOrder(undefined)).toEqual(DEFAULT_TAB_ORDER);
  expect(tabOrder('backlog')).toEqual(DEFAULT_TAB_ORDER);
});
it('drops unknown and repeated tabs, and puts missing ones back in their default place', () => {
  // shelved missing: it follows backlog, as in the default order.
  expect(tabOrder(['backlog', 'friends', 'completed', 'backlog', 'wishlist', 'events']))
    .toEqual(['backlog', 'shelved', 'completed', 'wishlist', 'events']);
  // completed missing and nothing comes before it by default: it goes first.
  expect(tabOrder(['events', 'wishlist', 'backlog', 'shelved']))
    .toEqual(['completed', 'events', 'wishlist', 'backlog', 'shelved']);
});
it('moves a tab', () => {
  expect(moveTab(DEFAULT_TAB_ORDER, 4, 0)).toEqual(['events', 'completed', 'wishlist', 'backlog', 'shelved']);
  expect(moveTab(DEFAULT_TAB_ORDER, 0, 2)).toEqual(['wishlist', 'backlog', 'completed', 'shelved', 'events']);
});
it('finds where a dragged row lands, never past either end', () => {
  expect(dropIndex(1, 0, 44, 5)).toBe(1);
  expect(dropIndex(1, 21, 44, 5)).toBe(1);
  expect(dropIndex(1, 23, 44, 5)).toBe(2);
  expect(dropIndex(1, -50, 44, 5)).toBe(0);
  expect(dropIndex(1, -500, 44, 5)).toBe(0);
  expect(dropIndex(3, 500, 44, 5)).toBe(4);
});
it('opens on the remembered tab, else the first in the order', () => {
  expect(openingTab(null, ['backlog', 'completed'])).toBe('backlog');
  expect(openingTab('wishlist', ['backlog', 'completed'])).toBe('wishlist');
});
it('remembers the tab while the app is open, until forgotten', () => {
  rememberLibraryTab('shelved');
  expect(rememberedLibraryTab()).toBe('shelved');
  forgetLibraryTab();
  expect(rememberedLibraryTab()).toBeNull();
});
it('names the tabs', () => {
  expect(DEFAULT_TAB_ORDER.map(tabLabel)).toEqual(['Completed', 'Wishlist', 'Backlog', 'Shelved', 'Events']);
});
```

- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/library/library-tabs.spec.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `library-tabs.ts` and add `libraryTabs` to `UserSettings`. `tabOrder`: if `saved` isn't an array, return a copy of the default. Otherwise keep known tabs in saved order, first occurrence only. Then, for each missing tab in default order, insert it right after the nearest tab that precedes it in `DEFAULT_TAB_ORDER` and is already in the result, or at index 0 if there's none. `dropIndex`: `clamp(from + Math.round(dy / rowHeight), 0, count - 1)`.

- [ ] **Step 4: Run** the same command. Expected: 8 passed.

- [ ] **Step 5: Commit**: `git add src/app/pages/library/library-tabs.ts src/app/pages/library/library-tabs.spec.ts api/_lib/models.ts` and `git commit -m "Library tabs: order model, repair, move, drop index"`.

### Task 2: The Library follows the order

**Files:**
- Modify: `src/app/pages/library/library.ts` (lines 125–141 `Tab`/`currentTab`, 206–210 `tabs`/`tab`, 534–537 `setFilter`)

**Interfaces:**
- Consumes: `LibraryTab`, `tabOrder`, `tabLabel`, `openingTab`, `rememberLibraryTab`, `rememberedLibraryTab` from Task 1; `LibraryService.settings()` (already injected as `this.library`).

- [ ] **Step 1: Replace the local `Tab` type and `currentTab`** with `LibraryTab` and the Task 1 functions. Remove `let currentTab` and its comment.
- [ ] **Step 2: Make the tabs and the open tab follow the order:**
  - `tabs = computed(() => tabOrder(this.library.settings().libraryTabs).map((key) => ({ key, label: tabLabel(key) })))`
  - `private readonly chosenTab = signal<LibraryTab | null>(rememberedLibraryTab())`
  - `tab = computed(() => openingTab(this.chosenTab(), this.tabs().map((t) => t.key)))`
  - `setFilter(tab)` sets `chosenTab` and calls `rememberLibraryTab(tab)`.
  - In `library.html:24`, iterate `tabs()` instead of `tabs`.
  - Nothing else writes `this.tab`; check with a search for `tab.set`.
- [ ] **Step 3: Verify:** `npx tsc -p tsconfig.app.json --noEmit` is clean, and `npx ng test --watch=false` passes (all suites).
- [ ] **Step 4: Commit**: `git commit -am "Library: tabs in your order, opening on the first"`.

### Task 3: Tab order screen

**Files:**
- Create: `src/app/pages/library-tabs/library-tabs.ts` (component `LibraryTabsPage`, selector `app-library-tabs`, inline template like `pages/theme/theme.ts`)
- Create: `src/app/pages/library-tabs/library-tabs.spec.ts`
- Modify: `src/app/app.routes.ts` (next to `settings/art`, around line 160)

**Interfaces:**
- Consumes: `tabOrder`, `moveTab`, `dropIndex`, `tabLabel`, `forgetLibraryTab` (Task 1); `LibraryService.settings()` and `LibraryService.saveSettings(patch)`.
- Produces: route `settings/library-tabs`, with `title: 'Tab order · Questloggd'` and `data: { title: 'Tab order', back: true }`.

Screen: `<h1 class="large-title">Tab order</h1>`, a `.grouped` list of five rows (`.row`), each with the tab's name, "Opens first" in `.row-value` on the first row only, and a handle button at the right (`LucideGripVertical` or `LucideEqual`, 44×44 hit area, `aria-label="Move {label}"`, style `touch-action: none`). Footer `<p class="group-footer">The Library opens on the first tab.</p>`.

Behaviour:
- `order = computed(() => tabOrder(this.library.settings().libraryTabs))`.
- **Drag:** `pointerdown` on a handle calls `setPointerCapture`, records the row index, start Y and the row's height. `pointermove` sets the dragged row's `translateY(dy)` (lifted look: raised background and shadow from DESIGN.md tokens), and moves the rows it passes by one row height (transition 150ms, none under `prefers-reduced-motion`). `pointerup` and `pointercancel` reset the transforms. On `pointerup` only, if `dropIndex(...) !== from`, it calls `save(moveTab(order, from, to))`.
- **Without dragging:** visually hidden (`sr-only`) buttons in each row, "Move {label} up" (not on the first row) and "Move {label} down" (not on the last). Also ArrowUp and ArrowDown on a focused handle. Both call `save` with a move of one place, then put focus back on the moved row's handle.
- `save(order)` calls `this.library.saveSettings({ libraryTabs: order })`, then `forgetLibraryTab()`.

- [ ] **Step 1: Write the failing tests** in `library-tabs.spec.ts`. Use TestBed with `provideRouter([])` and a `LibraryService` stub `{ settings: signal({ ...DEFAULT_SETTINGS, libraryTabs: [...] }), saveSettings: (p) => saved.push(p) }`, where `saveSettings` also updates the stub's `settings` signal:
  - `'lists the tabs in your order, the first marked Opens first'`: rows read `['Backlog', 'Completed', 'Wishlist', 'Shelved', 'Events']` for a saved `['backlog', 'completed', 'wishlist', 'shelved', 'events']`. "Opens first" appears once, in the first row.
  - `'moves a tab with its Move up button and saves at once'`: start from the default order (no saved `libraryTabs`), then click "Move Events up". `saved` equals `[{ libraryTabs: ['completed', 'wishlist', 'backlog', 'events', 'shelved'] }]` and `rememberedLibraryTab()` is `null` (after `rememberLibraryTab('wishlist')` in the test's setup).
  - `'saves a drag where it is dropped'`: dispatch `pointerdown` (clientY 100), `pointermove` (clientY 100 + 2.6 × rowHeight), `pointerup` on the first handle. In jsdom, stub the row height through the component's measurement (for example, `getBoundingClientRect` returning `height: 44`), so 2.6 rows means index 0 → 3: `libraryTabs` is `['wishlist', 'backlog', 'shelved', 'completed', 'events']`.
  - `'saves nothing for a tap on a handle or a drag back to where it started'`: down/up at the same Y, and down / move +60 / move 0 / up. `saved` is `[]`.
  - `'saves nothing when the drag is cancelled'`: down, move +100, `pointercancel`. `saved` is `[]`.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/library-tabs/library-tabs.spec.ts`. Expected: FAIL (component not found).
- [ ] **Step 3: Implement** `LibraryTabsPage` and add the route.
- [ ] **Step 4: Run** the same command. Expected: 5 passed. Then run `npx ng test --watch=false`: all pass.
- [ ] **Step 5: Commit**: `git add src/app/pages/library-tabs src/app/app.routes.ts` and `git commit -m "Settings: Tab order screen, drag to reorder the Library's tabs"`.

### Task 4: Settings row, docs, and a check in the browser

**Files:**
- Modify: `src/app/pages/settings/settings.html` (a new section after Covers, ending at line 219)
- Modify: `src/app/pages/settings/settings.ts` (a summary computed; import `LucideLibrary`)
- Modify: `DESIGN.md` (a short note on the reorder list: handle, lifted row, Opens first), `PLAN.md` (Log entry)

**Interfaces:**
- Consumes: `tabOrder`, `tabLabel` (Task 1).

- [ ] **Step 1: Add the section**, built like Covers: `<section aria-labelledby="library-title">`, an `h2.section-title` with `LucideLibrary` and the text "Library", then `.grouped` with `<a routerLink="/settings/library-tabs" class="row">` containing "Tab order", a `.row-value` with the order joined by ", " (truncated with `min-w-0 truncate`), and the chevron as in the Theme row. Add `tabSummary = computed(() => tabOrder(this.library.settings().libraryTabs).map(tabLabel).join(', '))` to `settings.ts`.
- [ ] **Step 2: Verify** that `npx tsc -p tsconfig.app.json --noEmit` is clean and `npx ng test --watch=false` passes.
- [ ] **Step 3: Check in Chrome at 360 and 390px** on `npx ng serve --port 4300`, signed in as the test account:
  - Drag Backlog to the top: it saves, the Settings row reads "Backlog, Completed…", and the Library opens on Backlog with its tabs in that order.
  - Reload the app: it opens on Backlog again.
  - Drag a row past the bottom: it lands last. The page doesn't scroll while you drag.
  - VoiceOver-style buttons are present (check the accessibility tree).
  - No sideways scroll, and the console is clean.
- [ ] **Step 4: Docs.** Add a DESIGN.md note under its components (keep DESIGN.md full, never compact it). Add a PLAN.md Log entry dated 2026-12-07 with what shipped, the test count and what was checked.
- [ ] **Step 5: Commit**: `git commit -am "Settings: Library → Tab order row; design notes and plan log"`. Leave the What's new entry and pushing to the user.
