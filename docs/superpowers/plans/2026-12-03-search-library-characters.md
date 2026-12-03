# Your library's characters on Search's Characters tab: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Before typing, the Characters tab lists up to 20 pictured characters from your library's games, ranked by how many of your games each is in.

**Architecture:** Each library batch's request becomes a multiquery: the existing games part plus a
characters part (`games = (ids) & mug_shot != null`). `libraryLists` ranks the characters against
the library games it got back. Search treats `characters` as one more library kind.

**Tech Stack:** Angular 22, TanStack angular-query, vitest.

**Spec:** docs/superpowers/specs/2026-12-03-search-library-characters-design.md

## Global Constraints

- Header "Your characters"; row line "3 of your games"; footer "From the games in your library."
- Up to 20 rows; most of your games first, then A–Z; only characters with a mug shot.
- Empty library, none found or a failed lookup: "Search characters by name." (unchanged).
- No extra IGDB request: the characters part rides in each batch's request (multiquery, 2 parts).

## Review Focus

1. A character in games from two batches: counted once, by all of its library games.
2. A character whose games include ones outside your library: only your games count.
3. A character IGDB returns without a mug shot: left out.
4. The row opens /character/:id and shows the mug shot cropped (fit 'mug'), not a logo.

---

### Task 1: Library characters in igdb.ts

**Files:** Modify `src/app/core/igdb.ts`, test `src/app/core/igdb.spec.ts`

**Interfaces:**
- Produces: `LibraryLists.characters: LibraryItem[]` (a character's mug shot in `logoId`);
  `IgdbLibraryCharacter { id; name; mug_shot?: {image_id}; games?: number[] }`;
  `libraryLists(games, characters: readonly IgdbLibraryCharacter[] = [])`;
  `buildLibraryQuery(ids): string` (the 2-part multiquery: `games` and `characters`).

- [ ] Tests (RED): empty lists include `characters: []`; Review Focus 1–3; the query has both parts,
  `mug_shot != null` and the ids.
- [ ] Implement; the service's `libraryLists(ids)` sends `buildLibraryQuery(batch)` to multiquery per
  batch and flattens both parts.
- [ ] GREEN, full suite, commit.

### Task 2: Search shows them

**Files:** Modify `src/app/pages/search/search-rows.ts`, `search.ts`, `search.html` (no change
expected: the start list template already handles library kinds), test `search-rows.spec.ts`;
DESIGN.md, PLAN.md log.

- [ ] Test (RED): `libraryRow('characters', …)` → line "3 of your games", image fit 'mug' via
  `coverUrl(id, 'cover_small')`, link `['/character', id]` (Review Focus 4).
- [ ] `LibraryKind` gains 'characters'; `LIBRARY_TITLES.characters = 'Your characters'`.
- [ ] GREEN, suite, check in the browser at 360px, docs, commit.
