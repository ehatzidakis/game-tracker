# Hide game names Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Settings switch that hides names in every grid of cards and moves what was under them onto the cover's foot.

**Architecture:** `NamesService` holds the per-device switch. Card grids wrap their bottom badges in `.cover-bottom > .cover-badges` (a zero-height row, so badges sit on whatever is under them) followed by `.cover-foot` when there is something to say; no heights are hard-coded. What a Library card says under its name becomes a pure function, so an empty foot is never drawn.

**Tech Stack:** Angular 22 signals, Tailwind 4, vitest.

**Spec:** docs/superpowers/specs/2026-11-30-hide-game-names-design.md

## Global Constraints

- Names on (the default): no visible change, except that the rating shows only while sorted by Rating.
- Foot text 4.5:1 or more over pure white art, accent text included (so `accent-raised`, on 82% black).
- Phone only; nothing scrolls sideways. Works at 3, 4 and 5 a row.
- List rows, first-time setup, Now playing and the Game art picker keep names.

## Review Focus

- A completed game, rated or not: no foot, badges at the bottom (Task 1 test).
- The rating: only sorted by Rating, under the score, or in its place without one (Task 1 test, Chrome).
- Searching the Library: the list's name, never a rating (Task 1 test).
- An event without a logo: its name is readable, up to two lines (Task 2 test, CardGrid).
- Storage blocked or an unknown saved value: names are shown (Task 1 test).

### Task 1: The switch and what a Library card says

**Files:** Create `src/app/core/names.ts`, `names.spec.ts`; `src/app/pages/library/card-meta.ts`, `card-meta.spec.ts`. Modify `settings.html`, `settings.ts`.

**Interfaces (produces):**
- `NamesService { readonly shown: Signal<boolean>; set(shown: boolean): void }`, key `game-names` ('1' | '0').
- `cardMeta(game: TrackedGame, o: { searching: boolean; nextId: number | null; today?: string }): { sold: boolean; text: string | null; accent: boolean } | null` (null: nothing to say).
- `cardRating(game: TrackedGame, o: { searching: boolean; sort: string }): number | null`.

- [x] Tests first, then both files; a "Covers" section in Settings with the "Game names" switch.

### Task 2: The foot, on every grid

**Files:** Modify `styles.css`, `library.html/.ts`, `calendar.html/.ts`, `search.html/.ts`, `discover.ts`, `card-grid.ts`, `card-grid.spec.ts`.

- [x] CardGrid test: names hidden, the line and status are inside `.cover-foot`; an event with no logo has its name there, one with a logo doesn't; names shown, there is no `.cover-foot`.
- [x] Wrap bottom badges; add feet; tighten the row gap to the column gap while names are hidden; keep names for screen readers.

### Task 3: Check and document

- [x] Chrome at phone size: each grid at 3 / 4 / 5 a row, names on and off, sorted by Rating and not, sideways overflow, measured foot contrast over white art.
- [x] DESIGN.md, PLAN.md. What's new wording goes to the user before any commit.
