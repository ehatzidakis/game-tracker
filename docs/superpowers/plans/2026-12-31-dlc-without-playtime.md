# DLC Without Playtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** DLC shows and sorts without a playtime, and a main game's time says when it includes DLC.

**Architecture:** Two pure helpers in `core/playtime.ts` decide whose time shows and which DLC it includes; the Library, a game's page and Now playing read them. Nothing saved changes.

**Tech Stack:** Angular 22 signals, Tailwind, Vitest through `ng test`.

**Spec:** docs/superpowers/specs/2026-12-31-dlc-without-playtime-design.md

## Global Constraints

- Marker: Lucide puzzle, 10px (9px at four a row), stroke 2.5; a number only from two DLCs up.
- Counts: Completed, Shelved, or Backlog and Playing.
- Page caption, exactly: `Playtime, incl. DLC`.
- The sync and stored data are untouched.

## Review Focus

- A Platinum, a three-digit time and two DLCs on a 360px phone: the badge stays inside the cover.
- Hours typed in for a DLC before 2026-12-08: hidden like any other DLC time.
- A main game with played DLC but no time of its own: no marker.
- HowLongToBeat on, compact, with the marker over each completion column: nothing overlaps.
- A DLC whose main game isn't in the library: nothing breaks, and its page doesn't promise a time.

### Task 1: The rules

**Files:** `src/app/core/playtime.ts`, `src/app/pages/library/library-sort.ts` and their specs.

**Produces:**
- `playedHours(game): number | null`, null for DLC and for no time
- `playedDlc(games): Map<number, number>`, main game id to how many played DLC
- `countedHours(group): number`, the sum of `playedHours`
- `coverHltb(game, today, dlc = 0)`, whose result gains `dlc: number` (0 without a time); `hltbFit` makes room for the marker

- [x] Failing tests for each rule above, then the code, then `ng test` green.

### Task 2: Where it shows

**Files:** `library.ts`, `library.html`, `game.ts`, `game.html`, `now-playing.ts` and specs.

- [x] Failing tests: a DLC's page has no Playtime; a main game's caption by the rule; `psnPlaytime` of a DLC is empty.
- [x] The cover badges and their screen reader labels.
- [x] Look at it in Chromium at 360 and 390px, three and four a row, HowLongToBeat on and off.

### Task 3: Docs

- [x] DESIGN.md and PLAN.md. No What's new entry (the owner's call).
