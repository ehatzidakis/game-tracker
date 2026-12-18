# Game editions on the game page — design (short)

Approved by the owner on 2026-12-18 ("Regarding editions, what you mentioned works plan for that").

## Why

The owner wants a game's editions on its page (Deluxe, Collector's, Gold…) and what each one
includes, to see the differences before buying.

## Goals

1. **An "Editions" section** on the game page, between Details and Links, folded at first like
   them; its heading carries the count ("Editions · 6").
2. **Opened, it lists each edition** by its edition name (IGDB's `version_title`, else its name).
   Tapping an edition shows what it includes (its IGDB summary, line breaks kept); an edition
   without a summary is a plain row that doesn't open.
3. **No section** when a game has no editions (most games), or while they load.

## Non-goals

- No edition comparison table: IGDB has no structured differences; each summary lists contents.
- Editions stay out of search, the Library and the card grids (as today).

## Source (found 2026-12-18)

- IGDB's `game_versions` / `game_version_features` (what the owner first named) cover only 192 games
  in all of IGDB, none from 2024 on: a section built on them would almost never show. Not used.
- IGDB lists each edition as its own game with `version_parent` = the main game, a `version_title`
  and a summary of its contents (Elden Ring: 6, GTA V: 6, e.g. "Shadow of the Erdtree Deluxe
  Edition includes: • The base game • The Shadow of the Erdtree expansion • …"). Used.

## Approaches

- **Its own small query, like Awards (chosen):** `igdb.editionsOf(id)` asks
  `games` for `version_title, name, summary, first_release_date` where `version_parent = id`; the
  page has its own TanStack query (and the swipe prefetch warms it like awards), so the main
  details query stays as it is.
- **Folded into the details query:** IGDB has no reverse field from a game to its editions, so it
  would need a multiquery and a change to every details consumer. Not chosen.

## Left to the builder

- Order: by release date, then name (undated last).
- Which edition is open: per visit, like the folded sections (not remembered).
- DESIGN.md (game page sections) and a PLAN.md log line.
