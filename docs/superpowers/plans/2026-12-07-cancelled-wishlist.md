# Cancelled Wishlist Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Games their makers cancelled leave the Wishlist's normal groups for a "N cancelled" group at the bottom, leave the Calendar and the calendar feed, and the person is notified once.

**Architecture:** IGDB's `game_status` (6 = cancelled) joins the fields copied onto every library game (`api/_lib/igdb-sync.ts`), stored as `TrackedGame.cancelled`. The daily refresh writes it when it changes and pushes a notice when a Wishlist game turns cancelled. The Library, Calendar, feed, release alerts and the game page read the mark.

**Tech Stack:** Angular 22, Firebase (Firestore, web-push from Vercel functions), IGDB, Vitest via `ng test`.

**Spec:** `docs/superpowers/specs/2026-12-07-cancelled-wishlist-design.md`

## Global Constraints

- Cancelled = IGDB `game_status === 6`. Field: `cancelled?: boolean` on `TrackedGame` (missing = not cancelled).
- Copy, exactly: group title `${n} cancelled`; card and game-page date text `Cancelled`; push title `${name} was cancelled`, body `It’s moved to the bottom of your Wishlist, under Cancelled.`, url `/game/${igdbId}`, tag `cancelled-${igdbId}`.
- A push only when a **Wishlist** game goes from not cancelled to cancelled in the daily refresh; none when it clears, none on adding a game.
- Mobile only; no sideways scroll. Dev server on 4300 (never 4200). Test account `claude-ui-test@example.com` stays.
- `npx prettier --write` on touched files; `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.api.json --noEmit` clean.

## Review Focus

1. **The next release gets cancelled:** the blue countdown moves to the next real release. Pinned by Task 3's `nextReleaseIds` test.
2. **Wishlist sorted by something other than Release, with cancelled games:** they still sit in a "N cancelled" group at the bottom; the rest stay ungrouped above with no header; no empty group when every game is cancelled. Pinned by Task 4's tests.
3. **A game IGDB un-cancels:** the mark clears and is written, with no push. Pinned by Task 1's `syncChanged` / `newlyCancelled` tests.
4. **A Backlog or Shelved game IGDB marks cancelled:** marked, no push. Pinned by Task 1's `newlyCancelled` test.
5. **A cancelled game with the release bell on and an exact date:** no release alert (`runNotify` skips it). No unit test (the job needs Firestore); the final reviewer checks the line.

---

### Task 1: The mark, and when it changed

**Files:**
- Modify: `api/_lib/models.ts` (`TrackedGame`): add `cancelled?: boolean` with the doc comment "IGDB says its makers cancelled it (game_status 6). Copied like the release date."
- Modify: `api/_lib/igdb-sync.ts`
- Modify: `src/app/core/library.service.ts:213-219` (`refresh`)
- Test: `src/app/core/igdb-sync.spec.ts`

**Interfaces (produces, all in `api/_lib/igdb-sync.ts`):**
- `SYNC_FIELDS` gains `'game_status'`. `IgdbSyncGame.game_status?: number`. `SyncedFields` gains `'cancelled'`, and `syncedFields()` sets `cancelled: game.game_status === 6`.
- `syncChanged(game: Pick<TrackedGame, 'name' | 'coverId' | 'releaseDate' | 'releaseLabel' | 'cancelled'>, synced: SyncedFields): boolean`: name, cover, date (`releaseMoved`) or `!!game.cancelled !== synced.cancelled`.
- `newlyCancelled(game: Pick<TrackedGame, 'status' | 'cancelled'>, synced: Pick<SyncedFields, 'cancelled'>): boolean`: `game.status === 'wishlist' && !game.cancelled && synced.cancelled`.
- `cancelledNotice(game: Pick<TrackedGame, 'igdbId' | 'name'>): { title: string; body: string; url: string; tag: string }`, with the copy from Global Constraints.

- [ ] **Step 1: Write the failing tests** in `igdb-sync.spec.ts`, in a new `describe('cancelled games', …)`:
  - `syncedFields({ id: 1, name: 'Mudang', game_status: 6 }, 'ps5').cancelled` is `true`; without `game_status`, `false`; with `game_status: 0`, `false`.
  - `syncChanged`: same name, cover and date with `cancelled` unchanged gives `false`; `game.cancelled` undefined and `synced.cancelled: true` gives `true`; `game.cancelled: true` and `synced.cancelled: false` gives `true` (un-cancelled).
  - `newlyCancelled`: `{ status: 'wishlist' }` with `{ cancelled: true }` gives `true`; `{ status: 'wishlist', cancelled: true }` with `{ cancelled: true }` gives `false`; `{ status: 'backlog' }` with `{ cancelled: true }` gives `false`; `{ status: 'wishlist', cancelled: true }` with `{ cancelled: false }` gives `false`.
  - `cancelledNotice({ igdbId: 7, name: 'Mudang' })` equals `{ title: 'Mudang was cancelled', body: 'It’s moved to the bottom of your Wishlist, under Cancelled.', url: '/game/7', tag: 'cancelled-7' }`.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/igdb-sync.spec.ts`. Expected: FAIL (no exports `syncChanged`, `newlyCancelled`, `cancelledNotice`).
- [ ] **Step 3: Implement** the Interfaces. In `LibraryService.refresh`, replace the `changed` expression with `syncChanged(game, fresh)`.
- [ ] **Step 4: Run** the same command. Expected: all pass. Run both `tsc` checks: clean.
- [ ] **Step 5: Commit**: `git commit -am "Library games keep IGDB's cancelled mark"` (add the spec if new).

### Task 2: The daily refresh writes the mark and notifies

**Files:**
- Modify: `api/_lib/jobs.ts` (`runDailyRefresh`, about lines 229-253; `runNotify`, about line 131)

**Interfaces:**
- Consumes: `syncChanged`, `newlyCancelled`, `cancelledNotice` (Task 1).

- [ ] **Step 1:** In `runDailyRefresh`, skip a game only when `!syncChanged(game, synced)`; keep `dateMoved` for the date push. After the date push, `if (newlyCancelled(game, synced)) await sendToUser(userRef, { ...cancelledNotice(game), icon })`, with `icon` built as in `runNotify` (the cover's `t_cover_small` URL, or undefined). Update the doc comment to name the cancellation push.
- [ ] **Step 2:** In `runNotify`, `if (game.cancelled) continue;` before the date checks, with a comment ("A cancelled game never comes out.").
- [ ] **Step 3: Verify:** `npx tsc -p tsconfig.api.json --noEmit` is clean, and `npx ng test --watch=false` passes in full.
- [ ] **Step 4: Commit**: `git commit -am "Daily refresh: notify when a Wishlist game is cancelled; no release alert for it"`.

### Task 3: Calendar, the calendar feed and the blue countdown

**Files:**
- Modify: `src/app/pages/calendar/calendar-groups.ts` (`nextReleaseIds` about line 67, `calendarGroups` `relevant` about line 103)
- Modify: `api/_lib/ics.ts` (`buildCalendar` `dated` filter, about line 65)
- Test: `src/app/pages/calendar/calendar-groups.spec.ts`, `src/app/core/ics.spec.ts`

- [ ] **Step 1: Write the failing tests:**
  - calendar-groups: `'leaves cancelled games out'`: two wishlist games with exact dates, one `cancelled: true`. Only the other appears in `calendarGroups(...)` items.
  - calendar-groups: `'skips a cancelled game for the next release'`: game A (`2027-01-10`, cancelled) and game B (`2027-01-20`). `nextReleaseIds` is `{B}`.
  - ics: `'leaves cancelled games out of the feed'`: the feed has no `SUMMARY` line for the cancelled game, and has one for the other.

  Use each spec's existing game factory.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/calendar/calendar-groups.spec.ts --include src/app/core/ics.spec.ts`. Expected: the 3 new tests FAIL.
- [ ] **Step 3: Implement:** filter out `g.cancelled` in all three places.
- [ ] **Step 4: Run** the same command. Expected: all pass.
- [ ] **Step 5: Commit**: `git commit -am "Calendar and calendar feed leave cancelled games out"`.

### Task 4: The Wishlist's Cancelled group and greyed cards

**Files:**
- Modify: `src/app/pages/library/library-sort.ts` (`groupByYear`, line 149)
- Modify: `src/app/pages/library/card-meta.ts` (`CardMeta`, `cardMeta`)
- Modify: `src/app/pages/library/library.html` (year-group header about line 313; `<app-cover>` in `#grid` about line 374)
- Test: `src/app/pages/library/library-sort.spec.ts`, `src/app/pages/library/card-meta.spec.ts`

**Interfaces:**
- `groupByYear(tab, sort, games, today)`, unchanged signature. For `tab === 'wishlist'`, cancelled games are split out (order kept) and returned last as `{ key: 'cancelled', title: \`${n} cancelled\`, games }`. The rest are grouped as today under the Release sort. Under other sorts, the rest go in one group `{ key: 'all', title: '', games }`, left out when empty. With no cancelled games the result is unchanged (`null` for ungrouped sorts).
- `CardMeta.dim: boolean` (true for a cancelled Wishlist game, else false). `cardMeta` gives a cancelled Wishlist game `text: 'Cancelled'` and `accent: false` (not while searching, which keeps the list name).

- [ ] **Step 1: Write the failing tests:**
  - library-sort, `'puts cancelled Wishlist games in a group at the bottom'`: Release sort, games 2026, 2027, cancelled 2026. Expect keys `['2026', '2027', 'cancelled']` and the last title `'1 cancelled'`.
  - library-sort, `'groups cancelled games at the bottom in any Wishlist sort'`: `name` sort with one cancelled. Expect `[{ key: 'all', title: '' }, { key: 'cancelled', title: '1 cancelled' }]` (match on key and title), with the cancelled game only in the last group.
  - library-sort, `'leaves out the empty group when every game is cancelled'`: `name` sort, all cancelled. Expect keys `['cancelled']`.
  - library-sort, `'keeps other sorts ungrouped without cancelled games'`: `name` sort, none cancelled. Expect `null`.
  - card-meta, `'says Cancelled, greyed, for a cancelled Wishlist game'`: expect `{ text: 'Cancelled', accent: false, dim: true }`, even when its id is in `nextIds`. A normal game gives `dim: false`.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/library/library-sort.spec.ts --include src/app/pages/library/card-meta.spec.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the Interfaces. In `library.html`, wrap the group's `<h2>` in `@if (group.title)` (an untitled group shows its games only). On the `#grid` `<app-cover>`, add `[class.grayscale]="meta?.dim"` and `[class.opacity-45]="meta?.dim"` (the same look as the card grid's `.dimmed`).
- [ ] **Step 4: Run** the same command. Expected: all pass. Then `npx ng test --watch=false` passes in full, and `tsc` for the app is clean.
- [ ] **Step 5: Commit**: `git commit -am "Wishlist: cancelled games in their own group at the bottom, greyed"`.

### Task 5: The game page says Cancelled

**Files:**
- Modify: `src/app/pages/game/game.ts` (`release` and `countdown`, lines 220-231)
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**
- `cancelled = computed(() => this.tracked()?.cancelled ?? this.details.data()?.game_status === 6)`. While it's true, `release().label` is `'Cancelled'` and `countdown()` is `null`. The IGDB details already include `game_status`, because `igdb.game()` asks for `SYNC_FIELDS`, which Task 1 extended.

- [ ] **Step 1: Write the failing test** `'says Cancelled instead of the date for a cancelled game'`. Use the spec's `render()` with a tracked wishlist game `{ releaseDate: '2027-03-14', releasePrecision: 'day', releaseLabel: '14 Mar 2027', cancelled: true }`. The header shows `Cancelled`, and neither `14 Mar 2027` nor `in ` (no countdown).
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`. Expected: the new test FAILS.
- [ ] **Step 3: Implement** the Interfaces.
- [ ] **Step 4: Run** the same command, then the full suite. Expected: all pass.
- [ ] **Step 5: Commit**: `git commit -am "Game page: Cancelled instead of the release date"`.

### Task 6: Check in the browser, docs

**Files:**
- Modify: `DESIGN.md` (where the Library's year groups and the card grid's greyed cards are described), `PLAN.md` (data model: `cancelled` under `users/{uid}/games/{igdbId}`; Log entry dated 2026-12-07)

- [ ] **Step 1: Check in headless Chrome** at 360 and 390px, with the scratchpad CDP script pattern from the tab-order work, on 4300 with the test account. Restart `npm start` first if `api/` changed (the API loads its code when it starts).
  - Add Mudang (search "Mudang", the EVR Studio game) to the Wishlist. The card is greyed with "Cancelled", in "1 cancelled" at the bottom under the Release sort and under the Name sort.
  - The Calendar doesn't list it.
  - Its page says "Cancelled".
  - No sideways scroll, and the console is clean.
  - Remove Mudang from the test account afterwards.
- [ ] **Step 2: Docs.** Update DESIGN.md (keep it full, never compact it) and PLAN.md (data model line and Log entry: what shipped, tests, what was checked; the push is only covered by unit tests).
- [ ] **Step 3: Commit**: `git commit -am "Cancelled Wishlist games: design notes, data model, plan log"`. Leave What's new and pushing to the user.
