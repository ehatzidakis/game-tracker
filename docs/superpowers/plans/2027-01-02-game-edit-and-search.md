# Game Edit Button and Search Opening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Edit a game from three dots in the top bar, pick its art from closed rows, and have Search's kinds appear only once you search.

**Architecture:** A small `PageAction` service carries the game page's edit action to the shell's top bar, as `PageTitle` does its title. The sheet's art tabs become `artOpen`. `SearchState` gains `active`, which drives two `.reveal` rows of equal height swapping places.

**Tech Stack:** Angular 22 signals, Tailwind, Vitest through `ng test`.

**Spec:** docs/superpowers/specs/2027-01-02-game-edit-and-search-design.md

## Global Constraints

- Motion: 250 ms, the `.reveal` easing; none with Reduce Motion.
- Hidden parts are `inert`. Buttons are 44px to tap.
- The button's accessible name stays "Edit my data".

## Review Focus

- Cancel while on another kind with words typed: no flash of, or request for, a Games search of those words.
- Back from a result under Keywords: the picked kind is in view in the row.
- A game with one picture: the box is as tall as with fifty.
- The ticked picture is far down the list: the box opens on it.
- A swipe's preview page coming and going: the dots still edit the game on screen.

### Task 1: The top bar

**Files:** create `src/app/core/page-action.ts`; modify `game.ts`, `game.html`, `shell.ts`, `shell.html`; test `game.spec.ts`.

**Produces:** `PageAction.action: WritableSignal<{ label: string; run: () => void } | null>`

- [x] Failing tests: a library game sets the action and it opens the sheet; a game not in the library and a preview set none; leaving clears it.
- [x] The code; the place under Back, faded with `titleShown`.

### Task 2: The art rows

**Files:** `details-sheet.ts`, `details-sheet.spec.ts`.

**Produces:** `artOpen: Signal<'artwork' | 'background' | null>`, null on each opening; `.art-box` with the fixed height.

- [x] Failing tests: closed at first; Edit opens one and closes the other; Edit again closes; one picture still gets the box; picks made, then closed, still save.
- [x] The code; opening scrolls the box to the ticked picture.

### Task 3: Search

**Files:** `search-state.ts`, `search.ts`, `search.html`, `styles.css`; tests `search-state.spec.ts`, new `search.spec.ts`.

**Produces:** `SearchState.active`, `begin()`, `cancel()`; `SEARCH_KINDS` holds all 11, `MORE_KINDS` is gone.

- [x] Failing tests: state rules; focus shows the kinds and Cancel; a kind keeps the words; Cancel resets at once.
- [x] The code.

### Task 4: Look at it, then docs

- [x] Chromium at 360 and 390px: both headers, the sheet, the search at rest, mid-slide and open, Reduce Motion.
- [x] DESIGN.md, PLAN.md, the What's new entry (`silent: true`).
