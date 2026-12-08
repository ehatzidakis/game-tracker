# My platform picks the trophy list — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** My platform reorders a game's trophy lists at once, and a hand-picked DLC group is tied to the list it was picked on, with a picker over every list.

**Architecture:** One pure reorder on `PlaystationData` (same rule as the sync's `rankTrophyLists`), called from `LibraryService.setPlatform`. A new `trophyGroupList` field scopes manual picks in `groupOwners` / `dlcGroupIn`. The game page's picker lists every list's add-on groups, grouped by platform.

**Tech Stack:** Angular 22 signals, Firestore, Vitest via `npx ng test`.

**Spec:** docs/superpowers/specs/2026-12-08-platform-trophy-list-design.md

## Global Constraints

- Mobile-only UI; no sideways scroll.
- Copy is plain and short; platform headings use `platform.split(',')[0]` ("PS5", "PS4"), as on the Trophies page.
- Tests: `npx ng test --watch=false`; type-checks `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.api.json --noEmit`; Prettier on touched files only.
- Restart `npm start` after api/ changes (the dev API never reloads).

## Review Focus

- A game with one list, or no trophies: the platform change writes no `playstation` at all.
- A pick whose list later disappears (list gone from the main game): the DLC falls back to today's rule, never crashes or shows a blank row.
- Legacy picks (no `trophyGroupList`) behave exactly as before.
- Two lists whose groups share ids ("001" on PS4 and PS5) but differ in meaning: a pick lands only on its own list.
- Changing platform away and back gives the original order (no drift), and the next sync computes the same order (no write churn).

---

### Task 1: My platform reorders the stored lists

**Files:**
- Modify: `api/_lib/psn-sync.ts` (new export beside `rankTrophyLists`)
- Modify: `src/app/core/library.service.ts` (`setPlatform` and a pure `platformEdits`)
- Test: `src/app/core/psn-sync.spec.ts`, `src/app/core/library.service.spec.ts` (new)

**Interfaces:**
- Produces: `listsForPlatform(data: PlaystationData | null | undefined, myPlatform: string): PlaystationData | null`. Null when there's one list or less, or the order doesn't change. Otherwise the same data with `trophies`/`groups`/`groupsReadFor` from the new first list and `otherLists` the rest in rank order (each with its own groups and groupsReadFor). Ranking: list for the platform (whole names of `platform.split(',')`), then `progress` desc, then `lastEarnedAt` desc (null last).
- Produces: `platformEdits(game: TrackedGame, details: IgdbSyncGame, myPlatform: PlatformKey, now: number): Partial<TrackedGame>`. Today's fields, plus `playstation` when `listsForPlatform` returns one.

- [ ] Step 1: Tests in psn-sync.spec.ts, `describe('listsForPlatform')`. Fixture: Village with PS5 shown (13/57, groups g5, groupsReadFor 'r5') and PS4 in otherLists (26/57, groups g4, 'r4').
  - 'shows the PS4 list when My platform is PS4': result.trophies.listId 'P4', groups g4, groupsReadFor 'r4', otherLists `[{ trophies: P5, groups: g5, groupsReadFor: 'r5' }]`, playSeconds and syncedAt unchanged.
  - 'leaves the order alone when it already fits': `listsForPlatform(village, 'ps5')` is null.
  - 'shows the furthest along when no list is for that platform': with PS5 shown, `'xbox'` gives P4 first.
  - 'does nothing for one list': data without otherLists → null; null/undefined → null.
  - 'gives the order back when switched back': ps4 then ps5 equals the original (toEqual).
- [ ] Step 2: Run, watch them fail (not exported).
- [ ] Step 3: Implement. Reuse the platform test from `rankTrophyLists` (factor a shared `forPlatform(platform, myPlatform)`).
- [ ] Step 4: Test library.service.spec.ts `platformEdits`: Village data + PS4 → `edits.playstation.trophies.listId === 'P4'` and `edits.myPlatform === 'ps4'`; a game with one list → no `playstation` key. Watch fail; implement; `setPlatform` writes `platformEdits(...)`.
- [ ] Step 5: Full suite + both tsc; commit "My platform picks the trophy list shown, at once".

### Task 2: A hand-picked group belongs to its list

**Files:**
- Modify: `api/_lib/models.ts` (`trophyGroupList?: string | null` beside `trophyGroupId`, doc comment)
- Modify: `api/_lib/psn-groups.ts` (`groupOwners`, `dlcGroupIn`, `trophyDateOf`)
- Modify: `api/_lib/psn-sync.ts` (pass the shown list's id to `groupOwners`)
- Modify: `src/app/core/library.service.ts` (`GameEdits` gets `'trophyGroupList'`)
- Test: `src/app/core/psn-groups.spec.ts`

**Interfaces:**
- Produces: `groupOwners(groups, dlcs, listId?: string)`. A manual pick with `trophyGroupList` set and different from `listId` is skipped there, and that DLC is name-matched like an unpicked one. A pick without a list, or a None pick, works as today.
- Produces: `dlcGroupIn(main, dlcId, dlcs)`: when the DLC's manual pick has a list that is among main's lists and its group is there, that group on that list; otherwise today's furthest-along loop, each list's owners computed with its own listId.
- Claimant type adds `'trophyGroupList'`.

- [ ] Step 1: Tests in psn-groups.spec.ts (use the existing `village()` fixture with P4 shown and P5 in otherLists):
  - 'keeps a pick on the list it was picked on': DLC manual `trophyGroupId '001', trophyGroupList 'P4'` gets the P4 group even when P5's '001' has more earned.
  - 'name-matches a DLC on its other lists': groupOwners(P5 groups, [pick on P4], 'P5') gives the name-matched group to the DLC.
  - 'falls back when the picked list is gone': trophyGroupList 'GONE' → same result as unpicked furthest-along... (pick by id not applied anywhere; name match).
  - 'keeps a pick with no list on every list' (legacy): existing test at line ~214 still passes unchanged.
- [ ] Step 2: Watch fail; implement; pass `shown.npCommunicationId` in psnUpdates and `own list id` in trophyDateOf.
- [ ] Step 3: Full suite + both tsc; commit "A hand-picked trophy group sticks to its list".

### Task 3: The picker offers every list

**Files:**
- Modify: `src/app/pages/game/game.ts` (`dlcGroups`, `dlcGroupName`, `pickTrophyGroup`), `game.html` if the call changes
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Consumes: `trophyGroupList` (Task 2).
- `dlcGroups` returns `{ listId: string; platform: string; id: string; name: string }[]` or null: add-on groups of the shown list then each other list with groups.
- Choice keys `<listId>/<groupId>`, `group` set to the platform only when more than one list has add-on groups; `current` is the DLC's group now. Picking edits `{ trophyGroupId, trophyGroupList, trophyGroupBy: 'manual' }`; None edits `{ trophyGroupId: null, trophyGroupList: null, trophyGroupBy: 'manual' }`.

- [ ] Step 1: Update the existing picker test (one list): keys `L1/001`, `L1/002`, `none`, no group headings; finishing `L1/002` edits `{ trophyGroupId: '002', trophyGroupList: 'L1', trophyGroupBy: 'manual' }`.
- [ ] Step 2: New test 'offers every list’s groups under their platforms': main with PS4 shown (L1) and PS5 in otherLists (P5): choices `[L1/001 group PS4, L1/002 PS4, P5/001 PS5, P5/002 PS5, none]`; a DLC picked `P5/001` names "Shadows of Rose" and `current` is `P5/001`.
- [ ] Step 3: Watch fail; implement; existing 'names a DLC’s group from the list it’s on' still passes.
- [ ] Step 4: Full suite + tsc; commit "The DLC trophy picker offers every list".

### Task 4: Notes

- [ ] DESIGN.md: in place, the Trophies paragraph says My platform picks the list shown at once, and the DLC picker shows every list under its platform.
- [ ] PLAN.md: data model line for `trophyGroupList`; log entry.
- [ ] api/_lib/changelog.ts: draft entry `2026-12-08-platform-trophies` (owner approves wording before a push).
- [ ] Restart the dev server; check RE Village on the test account in the browser at 390px.
- [ ] Commit "Platform trophy lists: notes, plan log, What's new".
