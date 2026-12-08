# DLC polish, two trophy lists, card artwork, cover labels: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DLC shown as a copy kind with its own icon; a DLC's Edit my data without fields that can't differ; full trophies on a DLC's page; games with PS4 and PS5 trophy lists show both, each DLC taking its group from its best list; a card artwork picker; Sold and the Calendar countdown in fixed spots.

**Architecture:** Mostly pure functions in `api/_lib` (models, psn-groups, psn-sync, psn-trophies) with tests, read by the Library, Calendar, game page, details sheet and Trophies page. The sync stores a game's other trophy lists (`PlaystationData.otherLists`) next to the one shown, with their groups when it has owned DLC. The artwork pick is a stored IGDB image id (`TrackedGame.artworkId`) that the sync never touches.

**Tech Stack:** Angular 22 (signals), Vitest via `npx ng test`, Firestore, psn-api, IGDB.

**Spec:** docs/superpowers/specs/2026-12-08-dlc-polish-design.md (follows docs/superpowers/specs/2026-12-08-owned-dlc-design.md; same branch `owned-dlc`)

## Global Constraints

- Mobile only, phone layouts, no zoom (inputs 16px+), no sideways scroll, iPhone safe areas.
- PlayStation requests stay bounded: groups only for lists with new trophies, at most `MAX_GROUP_READS` (40) lists a sync.
- Dev server: app on 4300, API on 3001; never touch port 4200.
- Test account claude-ui-test@example.com is kept; re-seed rather than delete.
- Never compact DESIGN.md; add to it.
- What's new: the owned-DLC entry, worded as approved (Task 9 adds it, normal, not silent).
- Tests: `npx ng test --watch=false --include <spec>`; whole suite `npx ng test --watch=false`; type-checks `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.api.json --noEmit`. Format only the files you touch with `npx prettier --write <files>`.

## Review Focus

1. **A game with one trophy list:** `otherLists` is left out, not written empty, so a normal sync writes nothing new for it. Test in Task 3 (a guard test).
2. **A DLC whose group has the same progress on both lists (0 and 0, or both done):** it takes the list shown, so its date and progress don't flip between syncs. Test in Task 3.
3. **A DLC saved before this with a copy (Physical) or a store typed in:** it still shows DLC and PlayStation Store, and saving Edit my data keeps its price and date. Test in Task 2.
4. **An artwork pick, then IGDB changes the game's cover:** the pick stays; picking the IGDB cover again clears the pick (null), so later cover changes show. Test in Task 6.
5. **A DLC's Trophies page before its group is matched (no listId or groupId):** the lists show in their usual order, no error. Test in Task 4.

---

### Task 1: DLC is a copy kind

**Files:**
- Modify: `api/_lib/models.ts` (CopyType, copyOf, new copyLabel)
- Modify: `src/app/pages/library/library-sort.ts` (CopyFilter, matchesCopy)
- Modify: `src/app/pages/library/card-meta.ts` (drop the "DLC · " text)
- Modify: `src/app/pages/library/library.ts`, `library.html` (filter option + icon, cover icon, remove Wishlist DLC badge)
- Modify: `src/app/pages/game/game.ts` (Copy stat label via copyLabel)
- Test: `src/app/core/models.spec.ts`, `src/app/pages/library/library-sort.spec.ts`, `src/app/pages/library/card-meta.spec.ts`, `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Produces: `type CopyType = 'physical' | 'digital' | 'subscription' | 'rent' | 'dlc'`; `copyOf(game: { copy?: CopyType | null; physical?: boolean; parentId?: number | null }): CopyType | null` (returns `'dlc'` whenever `parentId != null`, whatever is stored); `copyLabel(copy: CopyType): string` ('DLC' for dlc, else COPY_TYPES' label). `COPY_TYPES` (the picker's choices) stays the four kinds. `CopyFilter` gains `'dlc'`.

- [ ] **Step 1: Write the failing tests**

models.spec: `it('makes every DLC the DLC kind, whatever was saved')`: `copyOf({ parentId: 1 })` → 'dlc'; `copyOf({ parentId: 1, copy: 'physical' })` → 'dlc'; `copyOf({ copy: 'digital' })` → 'digital'; `copyLabel('dlc')` → 'DLC'; `copyLabel('rent')` → 'Rent'; `COPY_TYPES.map(c => c.key)` has no 'dlc'.

library-sort.spec: `it('filters DLC by its own kind, apart from Digital')`: a DLC (parentId set, no copy) matches 'dlc' and not 'digital'; a game with no copy still matches 'digital' and not 'dlc'.

card-meta.spec: replace the owned-DLC caption test with `it('says nothing about DLC in the caption: its copy icon does')`: an owned Backlog DLC playing → text 'Playing'; an owned Completed DLC → null meta.

game.spec: `it('shows a DLC’s copy as DLC')`: an owned DLC with `pricePaid: 9.99` → the purchase card shows 'DLC / Copy'.

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --watch=false --include src/app/core/models.spec.ts --include src/app/pages/library/library-sort.spec.ts --include src/app/pages/library/card-meta.spec.ts --include src/app/pages/game/game.spec.ts`
Expected: the four new tests FAIL (copyLabel missing will fail compile: add a stub `copyLabel` returning '' first so the failures are assertions).

- [ ] **Step 3: Implement**

models: the type, copyOf, copyLabel as in Interfaces; `notBought('dlc')` stays false. library-sort: `'dlc'` in CopyFilter; matchesCopy compares `copyOf(game) === copy` for it (digital keeps "or not said"). card-meta: remove the owned-DLC block and fix its doc comment. library.ts: `COPY_OPTIONS` gains `{ key: 'dlc', label: 'DLC only' }` last (labelled like the others); `LucidePuzzle` goes in the component's `imports`; empty text 'No DLC here'; the hint lists "(Physical, Digital, Subscription or Rent)" unchanged (DLC isn't picked); `copyLabel` method uses models' copyLabel. library.html: the filter button shows it when `copy() === 'dlc'`; the cover's top-right copy icon shows for `game.status !== 'wishlist' || game.preordered || isDlc(game)` with `@case ('dlc')` → puzzle (dense 13, else 16, stroke 2); delete the Wishlist `isDlc(game) && game.status === 'wishlist'` bottom-left badge branch, so a pre-ordered DLC falls to the Pre-ordered branch like a game; update the comments above both. game.ts: the Copy stat uses `copyLabel(type)`.

- [ ] **Step 4: Run the tests again**

Same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/_lib/models.ts src/app/core/models.spec.ts src/app/pages/library src/app/pages/game/game.ts src/app/pages/game/game.spec.ts
git commit -m "DLC is a copy kind: its own icon, filter and label"
```

### Task 2: A DLC's Edit my data and pre-order sheet

**Files:**
- Modify: `api/_lib/models.ts` (storeOf)
- Modify: `src/app/shared/details-sheet.ts` (dlc on the request; hide hours, copy, store, Sold; save rules)
- Modify: `src/app/pages/game/game.ts` (editableFields hours off for DLC; Store stat via storeOf; askPurchase with dlc)
- Modify: `src/app/core/library.service.ts` (`stores` suggestions map `storeOf(g)`)
- Test: `src/app/core/models.spec.ts`, `src/app/shared/details-sheet.spec.ts`, `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Consumes: Task 1's `copyOf`/`copyLabel`.
- Produces: `storeOf(game: Pick<TrackedGame, 'parentId' | 'boughtFrom'>): string | null` ('PlayStation Store' for a DLC, else `boughtFrom ?? null`); `DetailsSheet.askPurchase(kind, name, today, stores, dlc = false)`; `SheetRequest.dlc?: boolean` (askPurchase) alongside `StatusEdit.dlc` (edit).

- [ ] **Step 1: Write the failing tests**

models.spec: `storeOf({ parentId: 1, boughtFrom: 'Amazon' })` → 'PlayStation Store'; `storeOf({ boughtFrom: 'Amazon' })` → 'Amazon'; `storeOf({})` → null.

details-sheet.spec: first extend its `open()` helper to `open(initial, edit, extras?)` so a test can set the StatusEdit and extras (its defaults `status: 'completed'`, `hoursFromPsn: true` already hide hours). `describe('a DLC')`, opened with `{ status: 'backlog', released: true, hoursFromPsn: false, preordered: false, dlc: true }`:
- `it('asks no hours, copy or store, and keeps price and date')`: `edit(dlcGame{ status: 'backlog', pricePaid: 4.99, orderedOn: '2026-11-01', copy: 'physical', boughtFrom: 'Amazon' }, { purchase: true, hours: true, completed: false }, …, { …, dlc: true })` → no `input[name=hours]`, no `[aria-labelledby=sheet-copy-label]`, no `input[name=store]` and none of its store-suggestion buttons, no Sold switch; Save → result has `pricePaid: 4.99`, `orderedOn: '2026-11-01'` and no `copy`, `physical`, `boughtFrom`, `hoursPlayed`, `sold`, `soldFor` keys (Review Focus 3). The same game opened without `dlc` shows the hours input (so the test fails for the right reason).
- `it('pre-orders a DLC without copy or store')`: `askPurchase('preorder', 'Lazarus', today, stores, true)` → no copy segmented control, no store input.

game.spec: `it('says a DLC was bought on the PlayStation Store')`: owned DLC with `boughtFrom: 'Amazon', pricePaid: 9.99` → purchase card has 'PlayStation Store / Store'.

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --watch=false --include src/app/core/models.spec.ts --include src/app/shared/details-sheet.spec.ts --include src/app/pages/game/game.spec.ts`
Expected: the new tests FAIL on assertions (add a `storeOf` stub returning null first).

- [ ] **Step 3: Implement**

details-sheet: a `dlc` computed = `!!(req.dlc || req.statusEdit?.dlc)`; `shownFields().hours` false when dlc (and `fields.hours` from the request ignored for dlc); the template's Copy control, store row and Sold switch hidden when dlc; `save` doesn't set `copy`, `physical`, `boughtFrom`, `sold`, `soldFor` for dlc. askPurchase passes `dlc`. game.ts: `editableFields().hours` false for `t.parentId != null`; Store stat `storeOf(t)` when purchase stats show; the pre-order flow passes `t.parentId != null` to askPurchase. library.service: `stores` maps `storeOf(g)`.

- [ ] **Step 4: Run the tests again**

Same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/_lib/models.ts src/app/core/models.spec.ts src/app/core/library.service.ts src/app/shared/details-sheet.ts src/app/shared/details-sheet.spec.ts src/app/pages/game
git commit -m "A DLC's Edit my data: no hours, copy or store; bought on the PlayStation Store"
```

### Task 3: A game's other trophy lists, and a DLC's best list

**Files:**
- Modify: `api/_lib/models.ts` (OtherTrophyList, PlaystationData.otherLists)
- Modify: `api/_lib/psn-groups.ts` (dlcGroupIn, listsToRead over other lists, trophyDateOf via dlcGroupIn, storedGroups)
- Modify: `api/_lib/psn-sync.ts` (psnUpdates writes otherLists; the DLC pass uses dlcGroupIn)
- Modify: `api/_lib/psn.ts` (readTrophyGroups takes a list's stored names from `storedGroups`)
- Test: `src/app/core/psn-groups.spec.ts`, `src/app/core/psn-sync.spec.ts`

**Interfaces:**
- Produces:
  - `interface OtherTrophyList { trophies: TrophyProgress; groups?: TrophyGroupData[]; groupsReadFor?: string }`; `PlaystationData.otherLists?: OtherTrophyList[]`: the game's lists besides `trophies`, in pickTrophyList's order after it; left out when there are none.
  - `dlcGroupIn(main: PlaystationData, dlcId: number, dlcs: readonly Claimant[]): { group: TrophyGroupData; list: TrophyProgress } | null`: of `[{trophies, groups}, ...otherLists]`, the list where the group `groupOwners` gives this DLC has the most earned (ties: the earlier one, the list shown first).
  - `storedGroups(data: PlaystationData | undefined, listId: string): { groups?: TrophyGroupData[]; readFor?: string }`: the groups stored for that list, whether it's the shown one (`trophies.listId`) or one of `otherLists`; empty when none.
  - `rankTrophyLists(lists, myPlatform): TrophyListData[]` in psn-sync.ts: pickTrophyList's whole order; `pickTrophyList` becomes `rankTrophyLists(...)[0] ?? null`.
  - A manual pick (`trophyGroupId`) is matched by id in each list (`groupOwners` per list, as now).
  - `listsToRead` also returns reads for a main game of an owned DLC's other lists (each compared to its own stored `groupsReadFor`, names by its own stored defined total); same cap and order.

- [ ] **Step 1: Write the failing tests**

psn-groups.spec:
- `it('takes a DLC’s group from the list where it got furthest')`: main data with trophies PS4 (listId 'P4') groups [default 26 earned, '001' 'Shadows of Rose' 0 earned], otherLists [{ trophies PS5 ('P5'), groups [default 0, '001' 13 earned at 900] }], DLC `{ igdbId: 10, name: 'Shadows of Rose', parentId: 1 }` → `dlcGroupIn(...)` gives group earned 13 and list.listId 'P5'.
- `it('keeps a DLC on the list shown when both are as far along')` (Review Focus 2): '001' 0 earned on both → list.listId 'P4'; 10 of 10 on both → 'P4'.
- `trophyDateOf` for that DLC (Completed, in a library with the main game) → 900.
- `it('applies a DLC’s own pick on every list')`: the DLC with `trophyGroupId: '001', trophyGroupBy: 'manual'` and a name that matches nothing → `dlcGroupIn` gives P5's '001'.
- `storedGroups(data, 'P5')` gives the otherLists entry's groups and readFor; `storedGroups(data, 'P4')` the shown list's; `storedGroups(data, 'X')` → `{}`.
- `it('reads the other lists of a main game of owned DLC, each when it moved')`: two lists L1 (PS4, shown for myPlatform 'ps4') and L2 (PS5) for game 1 with an owned DLC → reads for L1 and L2; with `otherLists: [{ trophies: {listId: 'L2'…}, groupsReadFor: <L2's lastUpdated> }]` and L1 read too → no reads; a Completed game with no owned DLC → only L1.

psn-sync.spec, in "trophy groups and dates":
- `it('keeps a game’s other trophy list, and dates its DLC by it')`: library [RE Village (ps4, Completed), its DLC (Completed, completedAt 1)], lists P4/P5 by game, groupsByList for both → the main game's update has `playstation.otherLists[0].trophies.listId === 'P5'` with its groups; the DLC's update has `trophies.listId === 'P5'`, `trophies.earned` = 13 bronze-equivalent, `completedAt` = P5 group's lastEarnedAt.
- `it('stores the groups of the list shown, not the last list’s, when the list shown changes')`: stored data for list L1 with groups and readFor, the sync now shows L2 (no groups read for it) → `playstation.groups` is undefined (not L1's) and `otherLists[0]` carries L1's stored groups and readFor.
- Guard test (passes before the change, keeps it that way) `it('writes nothing new for a game with one list')` (Review Focus 1): a game with one list and stored data equal to what the sync computes → no update; and `'otherLists' in update.playstation` is false for a first sync of a one-list game.

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --watch=false --include src/app/core/psn-groups.spec.ts --include src/app/core/psn-sync.spec.ts`
Expected: FAIL on assertions (stub `dlcGroupIn` returning null and `storedGroups` returning {} first).

- [ ] **Step 3: Implement**

psnUpdates: the shown list's groups/readFor come from `groupsByList` when fresh, else `storedGroups(game.playstation, shown.npCommunicationId)` (not whatever `groups` was stored); `otherLists` = the game's lists except the shown one, in `rankTrophyLists` order, each `{ trophies: trophiesOf(l), groups, groupsReadFor }` with groups/readFor from `groupsByList` when fresh else `storedGroups(game.playstation, listId)`; spread only when non-empty. The DLC pass: `dlcGroupIn(main, game.igdbId, dlcOf(game.parentId!))` → `trophies = dlcTrophies(group, list)`, date `groupFinishedAt(group)`. trophyDateOf's DLC branch uses dlcGroupIn on the main game's stored data. listsToRead: for a main game of an owned DLC, every list of the game (shown and others), each checked against `storedGroups(ps, listId)`; Completed games without owned DLC only the shown one (as now). psn.ts readTrophyGroups: names when `read.names` false come from `storedGroups(game.playstation, read.listId).groups`. Update the file header comment of psn-groups.ts (other lists).

- [ ] **Step 4: Run the tests again**

Same command. Expected: PASS. Then `npx tsc -p tsconfig.api.json --noEmit`: clean.

- [ ] **Step 5: Commit**

```bash
git add api/_lib/models.ts api/_lib/psn-groups.ts api/_lib/psn-sync.ts api/_lib/psn.ts src/app/core/psn-groups.spec.ts src/app/core/psn-sync.spec.ts
git commit -m "PlayStation sync: a game's other trophy lists; a DLC takes its best list"
```

### Task 4: The Trophies page shows every list, a DLC's first

**Files:**
- Modify: `api/_lib/psn-trophies.ts` (orderTrophyLists)
- Modify: `api/_lib/psn-groups.ts` (trophiesFromMain)
- Modify: `api/psn-trophies.ts` (answers `TrophyListView[]` for the shown list then `otherLists`; a DLC id reads its main game)
- Modify: `src/app/core/psn.service.ts` (`trophies(igdbId): Promise<TrophyListView[]>`)
- Modify: `src/app/pages/trophies/trophies.ts` (lists; sections per list; DLC route)
- Create: `src/app/pages/trophies/trophies.spec.ts`
- Test: `src/app/core/psn-trophies.spec.ts`, `src/app/core/psn-groups.spec.ts`, `src/app/pages/trophies/trophies.spec.ts`

**Interfaces:**
- Consumes: Task 3's `otherLists`; a DLC's `playstation.trophies.listId` / `.groupId` (from dlcTrophies).
- Produces:
  - `orderTrophyLists(lists: readonly TrophyListView[], first: { listId?: string | null; groupId?: string | null }): TrophyListView[]`: the list with `listId` first, and in that list only the group `groupId` first (ids can mean different add-ons on another list); others keep their order; unknown or missing ids change nothing.
  - `trophiesFromMain(game: Pick<TrackedGame, 'parentId' | 'playstation'>): boolean` in `api/_lib/psn-groups.ts`: a DLC whose trophies are its main game's (no trophies yet, or a group of the main game's list: `trophies.groupId` set); false for games and for a DLC PlayStation knows on its own. Used by the API, the Trophies page and (Task 5) the game page.

- [ ] **Step 1: Write the failing tests**

psn-trophies.spec, `describe('orderTrophyLists')`:
- `it('puts a DLC’s list first and its group first in each list')`: lists [P4 (default, 001, 002), P5 (default, 001, 002)], first { listId: 'P5', groupId: '001' } → ids `['P5','P4']`; P5's group ids `['001','default','002']`, P4's unchanged `['default','001','002']`.
- `it('leaves the order alone before the DLC’s group is known')` (Review Focus 5): `{}`, `{ listId: null, groupId: null }` and `{ listId: 'X', groupId: '009' }` → unchanged.

trophies.spec (new; TestBed with a mocked `PsnService.trophies` returning two TrophyListViews P4/P5 with the same group and trophy ids, and a mocked LibraryService `games`):
- `it('shows each list under its platform')`: two headings 'PS4 · …' and 'PS5 · …', each list's groups under it.
- `it('opens a DLC with its list and group first')`: route id of an owned DLC with trophies `{ listId: 'P5', groupId: '001' }` → the first section is P5's '001'.
- `it('reveals a hidden trophy in one list only')`: the same hidden trophy id in both lists; tapping "Show what it is" in P4 leaves P5's hidden.

psn-groups.spec: `it('knows when a DLC’s trophies are its main game’s')`: `{ parentId: 1 }` → true; `{ parentId: 1, playstation: { trophies: { …, groupId: '001' } } }` → true; `{ parentId: 1, playstation: { trophies: { … no groupId } } }` → false; `{ parentId: undefined }` → false.

- [ ] **Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --include src/app/core/psn-trophies.spec.ts --include src/app/core/psn-groups.spec.ts --include src/app/pages/trophies/trophies.spec.ts`
Expected: FAIL (stubs: `orderTrophyLists` returning `[...lists]`, `trophiesFromMain` returning false).

- [ ] **Step 3: Implement**

API: resolve the doc for `game`; when `trophiesFromMain(doc)`, read the main game's doc instead. Lists = `[trophies, ...(otherLists ?? []).map(o => o.trophies)]`; each read as today (three requests), all lists in parallel, the shown one first in the answer; an other list that fails is left out (logged), the shown one failing is the error as now. The old-data fallback (no `listId`) updates the document it read the trophies from (the main game's for a DLC). Answer the array. psn.service: the array type. Trophies page: `lists` signal; it calls `psn.trophies(route id)` and lets the API resolve a DLC; `game()` is the tracked game of the route; when `trophiesFromMain(game)`, show `orderTrophyLists(lists, { listId, groupId })` from the DLC's trophies; the summary card shows the main game's `trophies` for such a DLC; filter counts over all lists; sections per list's groups, headed by the group's name, and with more than one list a platform heading per list ("PS4 · 26/57") above its groups; sections tracked and hidden-trophy reveals keyed by `listId + '/' + id` (ids repeat across lists); the filter counts add both lists' copies of a trophy (each list is its own set on PlayStation too); the doc comment says so.

- [ ] **Step 4: Run the test again**

Same command. Expected: PASS. `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.api.json --noEmit`: clean.

- [ ] **Step 5: Commit**

```bash
git add api/_lib/psn-groups.ts src/app/core/psn-groups.spec.ts api/_lib/psn-trophies.ts api/psn-trophies.ts src/app/core/psn.service.ts src/app/core/psn-trophies.spec.ts src/app/pages/trophies
git commit -m "Trophies page: every trophy list of the game, a DLC's own first"
```

### Task 5: Trophies on a DLC's page

**Files:**
- Modify: `src/app/pages/game/game.ts`, `game.html` (trophies card source; trophiesLink; Trophies row with progress)
- Test: `src/app/pages/game/game.spec.ts`

**Interfaces:**
- Consumes: Task 3 (a DLC's `playstation.trophies` with `groupId`, the main game's `playstation.trophies`); Task 4's `trophiesFromMain`.

- [ ] **Step 1: Write the failing tests**

game.spec (update the existing DLC trophies test, add one):
- `it('shows a DLC the full trophies of its main game, its own group in the row')`: owned DLC with own trophies {groupId '001', 3 of 10} and the main game with trophies 33 of 40 → the Trophies card reads 33/40 and links to `/game/7/trophies` (the DLC's own id); the "Trophy group" row reads 'Test Game | Lazarus · 3/10'.
- `it('shows the main game’s trophies before a DLC’s group is matched')`: owned DLC without trophies, main game with trophies → the card shows the main game's count.
- `it('names a DLC’s group from the list it’s on')`: main game shown list P4 with groups [default, '001' 'Add-on 1'], otherLists P5 with '001' 'Shadows of Rose'; the DLC's trophies `{ listId: 'P5', groupId: '001' }` → the row reads 'Shadows of Rose · …'.

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --watch=false --include src/app/pages/game/game.spec.ts`
Expected: the two tests FAIL on assertions.

- [ ] **Step 3: Implement**

game.ts: `trophies` reads the main game's `playstation.trophies` when `trophiesFromMain(t)` and the DLC is owned (a Wishlist DLC's page keeps no Trophies card); `dlcGroups` and `dlcGroupName` read `storedGroups(main.playstation, dlc.playstation.trophies.listId)`, falling back to the list shown, so a group only on the PS5 list can be picked and named; `trophiesLink` is `['/game', this.id(), 'trophies']`; `dlcGroupName` appends ` · {earned}/{defined}` from the DLC's own trophies when it has a group. Update the template comments.

- [ ] **Step 4: Run the tests again**

Same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/game
git commit -m "A DLC's page: its main game's trophies, its own group's progress in the row"
```

### Task 6: Card artwork

**Files:**
- Modify: `api/_lib/models.ts` (TrackedGame.artworkId, cardArt)
- Modify: `src/app/core/library.service.ts` (GameEdits + 'artworkId')
- Modify: `src/app/shared/cover.ts` (artwork input)
- Modify: `src/app/shared/details-sheet.ts` (EditExtras.artworks; the Artwork grid; SheetResult.artworkId)
- Modify: `src/app/pages/game/game.ts`, `game.html` (passes artworks; header cover via cardArt)
- Modify: `src/app/pages/library/library.html`, `src/app/pages/calendar/calendar.html`, `src/app/pages/calendar/now-playing.ts`, `src/app/shared/card-grid.ts` (`gameMarks` and the card's cover: every grid built with gameMarks, Collection's, company's, event's and the game page's, shows the pick), `src/app/pages/art/art.ts`, `src/app/pages/playstation/playstation.ts` (show the pick)
- Test: `src/app/core/models.spec.ts`, `src/app/shared/cover.spec.ts`, `src/app/shared/details-sheet.spec.ts`, `src/app/shared/card-grid.spec.ts`

**Interfaces:**
- Produces: `TrackedGame.artworkId?: string | null` (an IGDB artwork image id you picked; null/missing: IGDB's cover; never written by the sync); `cardArt(game: Pick<TrackedGame, 'coverId' | 'artworkId'>): { id: string | null; artwork: boolean }`; `Cover.artwork = input(false)`: an artwork is loaded at `screenshot_big` (`screenshot_med` when `size` is `cover_small`) and cropped by the existing object-cover; `EditExtras.artworks?: { cover: string | null; choices: readonly string[]; current: string | null }`; `SheetResult.artworkId?: string | null`, set only when the pick changed; `GridCard.artwork?: boolean`.

- [ ] **Step 1: Write the failing tests**

models.spec: `cardArt({ coverId: 'c1' })` → `{ id: 'c1', artwork: false }`; `cardArt({ coverId: 'c1', artworkId: 'a9' })` → `{ id: 'a9', artwork: true }`; `cardArt({ coverId: 'c2', artworkId: null })` → `{ id: 'c2', artwork: false }` (Review Focus 4: a later IGDB cover shows).

cover.spec: with `coverId 'a9'` and `artwork true` the img src contains `t_screenshot_big/a9.jpg`; with `size 'cover_small'` → `t_screenshot_med`; without artwork → `t_cover_big`.

details-sheet.spec, `it('picks the card’s artwork: the cover or one of the artworks')`: `edit(game, fields, today, stores, statusEdit, { artworks: { cover: 'c1', choices: ['a1','a2'], current: null } })` → three `button[aria-label^="Artwork"]` with the first pressed; tap the second → Save → result `artworkId: 'a1'`. Opened with `current: 'a1'`, tap the cover → `artworkId: null` (Review Focus 4). Saving without tapping → no `artworkId` key.

card-grid.spec: `gameMarks(mine)` for a library game with `artworkId: 'a9'` → includes `coverId: 'a9', artwork: true`; without a pick → no `coverId` key (the grid keeps IGDB's).

- [ ] **Step 2: Run them to see them fail**

Run: `npx ng test --watch=false --include src/app/core/models.spec.ts --include src/app/shared/cover.spec.ts --include src/app/shared/details-sheet.spec.ts --include src/app/shared/card-grid.spec.ts`
Expected: FAIL on assertions (stubs first: `cardArt` returning `{ id: coverId, artwork: false }`, an `artwork` input that does nothing).

- [ ] **Step 3: Implement**

The sheet's Artwork section (in Edit my data only, when `extras.artworks` has choices): a heading "Artwork", a wrapping 3-column grid of card-shaped buttons (`app-cover`, `artwork` true for artworks), `aria-label` "Artwork: IGDB cover" / "Artwork N", `aria-pressed` on the current one, a tick on it; no sideways scrolling; thumbnails load lazily (app-cover's default), since some games have 20+ artworks. game.ts passes `{ cover: details.cover.image_id ?? t.coverId, choices: details.artworks ids, current: t.artworkId ?? null }` and saves `artworkId` through `library.edit`. Every tracked-cover place above uses `cardArt(game)` (`[coverId]="art.id" [artwork]="art.artwork"`); `gameMarks(mine)` adds `coverId`/`artwork` only when there's a pick, so it overrides the grid card's IGDB cover (spread after it, as collection-cards already does); library.html's hidden-name check reads `cardArt(game).id`.

- [ ] **Step 4: Run the tests again**

Same command. Expected: PASS. App type-check clean.

- [ ] **Step 5: Commit**

```bash
git add api/_lib/models.ts src/app/core src/app/shared src/app/pages/game src/app/pages/library/library.html src/app/pages/calendar src/app/pages/art src/app/pages/playstation
git commit -m "Pick a game card's artwork in Edit my data"
```

### Task 7: Sold right above the playtime

**Files:**
- Modify: `src/app/pages/library/card-meta.ts` (CardMeta loses `sold`)
- Modify: `src/app/pages/library/library.html` (Sold badge stacked over the bottom-left badge; out of the foot and the caption)
- Test: `src/app/pages/library/card-meta.spec.ts`

**Interfaces:**
- Produces: `CardMeta` without `sold`; `cardMeta` returns null when there's no text (a sold game alone has no foot).

- [ ] **Step 1: Write the failing test**

card-meta.spec: the existing tests comparing `toEqual({ sold: … })` drop the `sold` key. New: `it('leaves Sold to the cover, so a sold game alone has no foot')`: a sold Completed game → `cardMeta(...)` is null; a sold Backlog game playing → `{ text: 'Playing', … }` with no `sold` key (`expect('sold' in meta).toBe(false)`).

- [ ] **Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --include src/app/pages/library/card-meta.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

card-meta: drop `sold`. library.html: in `.cover-badges`, the bottom-left spot becomes one absolutely placed column (`flex flex-col items-start gap-1`, at the offsets the badge inside uses today: `bottom-1 left-1` for compact HowLongToBeat, else `bottom-1.5 left-1.5`) holding, top to bottom, a "Sold" badge (`rounded-[5px] bg-badge px-1.5 py-0.75 text-[11px] font-semibold`, when `game.sold`) and the existing HowLongToBeat / playtime / Pre-ordered badge, now in flow instead of absolute. Remove Sold from the foot and the caption. The bottom-left badge stays where it is on every card. Update the long comment above.

- [ ] **Step 4: Run the test again**

Same command. Expected: PASS. Layout is checked in Task 9's browser check.

- [ ] **Step 5: Commit**

```bash
git add src/app/pages/library
git commit -m "Library covers: Sold right above the playtime, which stays in its spot"
```

### Task 8: Calendar countdown in the top-right corner

**Files:**
- Modify: `src/app/pages/calendar/calendar.html`

Template-only (no logic changes): verified in Task 9's browser check, no unit test.

Ruling (plan review): the owner chose the bell beside the days, but a 3-column card at 360px is about 101px wide and a 4-column one about 76px: pre-order icon + bell + "12 days" don't fit on one line. So the bell goes right under the days badge, in the same top-right column on every card (the owner's "same label, same spot"); flagged to the owner.

- [ ] **Step 1: Move the badges**

The game cover's top-right becomes one `absolute top-1.5 right-1.5 flex flex-col items-end gap-1` column: the "x days" badge (when `countdown(game)`, as now, same classes minus the absolute placement) then the bell (when `game.notify`, as now). With no countdown the bell is alone in the corner. The bottom-left countdown is removed. The pre-order icon stays top-left.

- [ ] **Step 2: Type-check and commit**

Run: `npx tsc -p tsconfig.app.json --noEmit` (expected clean) and `npx ng test --watch=false --include src/app/pages/calendar/calendar-groups.spec.ts` (expected PASS).

```bash
git add src/app/pages/calendar/calendar.html
git commit -m "Calendar covers: the countdown top right, the bell beside it"
```

### Task 9: Docs, What's new, browser check

**Files:**
- Modify: `DESIGN.md` (copy kinds with DLC; Trophies page lists; artwork; Sold and Calendar badge spots)
- Modify: `PLAN.md` (data model: `artworkId`, `otherLists`; Log entry)
- Modify: `api/_lib/changelog.ts` (the owned-DLC entry, first in CHANGELOG)
- Test: `src/app/core/whats-new.spec.ts` (runs over CHANGELOG)

- [ ] **Step 1: Add the What's new entry**

First in `CHANGELOG`, not silent. The wording is the one the owner approved in conversation on 2026-12-08 ("The whats new entry wording is fine keep it as it is"); the artwork picker and the other polish get no line of their own (flagged to the owner):

```ts
{
  id: '2026-12-08-owned-dlc',
  date: '2026-12-08',
  title: 'DLC you own is a game of its own',
  summary: 'DLC you own gets its own card in your Library, and Completed dates follow your trophies.',
  items: [
    'DLC you own shows in Backlog, Shelved and Completed, and you play, rate and date it like any game.',
    'A DLC shows its main game’s PlayStation time, counted once in your Completed totals.',
    'Completed dates follow your last trophy: a game’s own trophies, a DLC’s its own. Some dates may move once after the next sync.',
    'Set a Completed date yourself in Edit my data and it stays put; Use PlayStation’s date puts it back.',
    'If a DLC’s trophies aren’t found by name, pick them on its page.',
  ],
},
```

- [ ] **Step 2: Docs**

DESIGN.md: add (never compact) paragraphs for the DLC copy kind and icon, the DLC's Edit my data, the Trophies page with several lists and a DLC's order, the artwork picker, Sold's spot and the Calendar's top-right row. PLAN.md: data model lines for `artworkId` and `playstation.otherLists`; a 2026-12-08 Log entry for this follow-up.

- [ ] **Step 3: Whole suite and type-checks**

Run: `npx ng test --watch=false`, both tsc commands. Expected: all pass, clean.

- [ ] **Step 4: Browser check**

Headless Chrome at 390 and 360px on 4300 with the test account (fresh profile dir): add a DLC to Backlog (puzzle icon top right, no "DLC" text), the Copies filter's DLC option, its Edit my data (no hours, copy, store), the artwork grid (pick one, card shows it, back to cover), a sold game (Sold over playtime), the Calendar (days top right, bell under it) at 3 and 4 columns at 360px, with a pre-ordered game that has an alert and a countdown. The two-list Trophies page can't be checked without PlayStation; trophies.spec covers it. No sideways scroll, clean console. Remove what was added.

- [ ] **Step 5: Commit**

```bash
git add DESIGN.md PLAN.md api/_lib/changelog.ts
git commit -m "DLC polish: design notes, data model, plan log, What's new"
```
