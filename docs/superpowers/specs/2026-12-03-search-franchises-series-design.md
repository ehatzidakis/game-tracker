# Search: Franchises and Series, each with a page

2026-12-03. Step 2 of 4 of the search filters (step 1: docs/superpowers/specs/2026-12-03-search-kinds-design.md).
Approved approach for the picker: A (a More button beside the search field). Everything stays on
branch `search-kinds`; nothing is merged or pushed until all four steps are done.

## Why

Opening a series or a franchise is for two things: **seeing which of its games you haven't played,
and the order they came out in.** Played means **Completed or Shelved**; Playing, Backlog and
Wishlist games count as not played yet.

## What it does

### The picker

```
[ Q  final fantasy          x ] (≡)    ← More
[ All | Games | Events | Companies | Franchises ]
```

- **Franchises** is a fifth segment (labels measured: five fit at 360px, 12.5px as the Library's).
- **More** is a round 36px button at the end of the search field's row (the field shortens). It
  opens the native picker (DESIGN.md: a `<select>` inside the button; iOS's own menu on iPhone, the
  sheet picker on Android) listing the kinds that aren't segments: for now **Series** only (steps 3
  and 4 add the rest).
- With a More kind picked: the button turns Tint Blue (filled, as the Library's toolbar buttons
  that are on), no segment is selected, the placeholder names it ("Series"). Tapping a segment
  goes back to it. The kind is remembered on this phone like the others.
- All searches the five main kinds (adds Franchises, preview 4 rows); More kinds are searched only
  when picked.

### Franchise and Series results

```
 [▦]  Final Fantasy                         ›
      Series · 16 games
```

- A row per match: a muted icon tile (IGDB has no art for either; Lucide `Layers` for a series,
  `Library` for a franchise), the name, then "Series · 16 games" / "Franchise · 214 games", a
  chevron. Tap opens its page.
- Ranked as companies are: names starting with what you typed, then a word starting with it, then
  the rest; within each, the most games first. One request for up to 500, shown 30 at a time with
  Show 30 more (as Companies in step 1). A name IGDB has twice is listed once (the bigger).
- The count is the games the page will list (below), so the two always agree.

### The pages

```
‹                                    Final Fantasy
                                     Series · 16 games · 7 played
 GAMES · 16                                  [ All ▾ ]
 ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐
 │    │ │    │ │    │ │    │ │    │      ← oldest first
 └────┘ └────┘ └────┘ └────┘ └────┘
 1987   1988   1990   1991   1992
 Completed       Shelved
```

- Routes `series/:id` and `franchise/:id`: back screens with the large title (the name) and a muted
  line under it: "Series · 16 games · 7 played" ("Franchise · …").
- The shared card grid (shared/card-grid.ts), as on company pages: five a row, year and your
  status under each cover, Platinum trophy, cancelled games greyed, Show N more.
- **Oldest first**; games without a date last; cancelled ones after those.
- **Filters** in the grid's pill (only ones that would leave something out): **Not played** (not
  Completed or Shelved, including games not in your Library), Main games, Remakes and remasters,
  In my library.
- Which games: the series' or franchise's games on IGDB of the types Search's strips use (main
  games, standalone expansions, remakes, remasters, expanded games, ports: `game_type =
  (0,4,8,9,10,11)`), without editions of another game (`version_parent = null`). So no DLC,
  expansions, episodes, mods or bundles (IGDB lists fan "episodes" under some series).
- One request (up to 500 games, oldest first); Star Wars-sized franchises page through the grid's
  Show N more.
- Not found: "There's no such series." / "…franchise."; failed: the usual message with Try again.

### The game page

- Its series section lists **oldest first** too (today newest first), so both read the same way.
- The section's title row links to the Series page (a chevron after "Final Fantasy series").
- Franchises don't appear on the game page (not asked for).

### IGDB requests

- The proxy (api/igdb.ts) also allows `collections` (IGDB's name for series), `franchises` and
  `multiquery`.
- **All stays within IGDB's 4 a second:** the games' two searches, plus one `multiquery` for
  events, companies and franchises (name matches; IGDB's multiquery fails only for its `search`
  text search, which these don't use). 3 requests per pause in typing, down from 4. **Checked
  against live IGDB on 2026-12-03:** one multiquery returned events (2), companies (22),
  franchises ("Final Fantasy", 366 games) and series (19) for "final"/"final fantasy".
- One kind alone: only its own request(s), as in step 1.

### What's new

The 2026-12-03-search-kinds entry (not pushed yet, so no second notification) gains a line:
"Franchises and series: find one, see its games oldest first and which ones you haven't played."

## Goals, non-goals, anti-goals

- **Goals:** from Search or a game's page, see a series' or franchise's games in release order
  and which you haven't played; More holds the extra kinds without crowding the segments.
- **Non-goals:** franchise links on the game page; series or franchise art; Characters, Engines,
  Platforms, Genres, Themes, Keywords (steps 3 and 4).
- **Anti-goals:** a sixth segment that doesn't fit at 360px; counts on rows that disagree with the
  page; more than 4 IGDB requests per pause in typing.

## Approaches (picker)

- **A. More button beside the field (chosen):** five main segments, no extra height.
- **B. More as the fifth segment, Franchises inside it:** tidier, but Franchises stops being a main
  kind until picked once.
- **C. Sideways-scrolling pills:** fits any number, but drops the native segmented control
  (DESIGN.md) and hides the last pills at 360px.

## My calls (correct any)

- More's icon: Lucide `Ellipsis` in the round button; blue fill while a More kind is picked.
- Icons for rows without art: `Layers` (series), `Library` (franchise).
- All's preview for franchises: 4 rows.
- The page's count and "played" leave out DLC and editions (like the grid), so they match.
- One multiquery for events, companies and franchises on All (if IGDB allows).

## Left to the builder

- Query builders and ranking in core/igdb.ts with unit tests (franchise/series search ranking and
  counts, page query, played count and Not played filter).
- Whether a single page component serves both routes (likely: the same layout, a kind input).
- DESIGN.md (Search, the new pages), PLAN.md log, the What's new line.
