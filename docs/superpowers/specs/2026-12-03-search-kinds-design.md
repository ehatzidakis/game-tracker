# Search: pick what you're searching for, and page through results

2026-12-03. Step 1 of 4 of the search filters work. Approved approach: A (segmented control, All as
a short overview).

## Why

Looking for a company or an event meant scrolling past up to 30 games first: Search lists every
kind in one fixed order, games first. Seeing more than the first results wasn't possible either.

## The whole plan (steps after this one get their own design)

1. **This step:** the picker and paging for games, events and companies.
2. Franchises (a main filter) and Series (under More), each with its own page.
3. Characters and Engines, with their pages.
4. Platforms, Genres, Themes and Keywords: each a paged list of games.

Main filters, always visible: All, Games, Companies, Events, Franchises. The rest sit behind a
last **More** segment (step 3). "All" searches only the main kinds: every kind is its own IGDB
request, and IGDB allows about 4 a second.

## What it does

### The picker

A segmented control under the search field, as the Library's status filter:

```
Search
[ Q  zelda                         x ]
[ All | Games | Events | Companies ]
```

- Pinned with the title and the search field, sliding away and back with them.
- **Remembered on this phone** (`remembered()` in core/remembered.ts), All by default.
- The search field's placeholder follows it: "Games, events and companies", "Games", "Events",
  "Companies".
- Changing it keeps what you typed and starts that kind's list from its first 30.

### All: a short overview

```
Games                          See all >
  5 rows
Events                         See all >
  4 rows
Companies                      See all >
  4 rows
```

- Each kind that found something gets a section: its header, its first rows (Games 5, Events 4,
  Companies 4), and **See all** at the header's end, only when it found more than that. The
  "Show N more" footers of today's Events and Companies sections are gone here.
- See all switches the picker to that kind (and remembers it) and scrolls to the top.
- A kind that found nothing has no section. Nothing at all: "Nothing found."
- Rows look and work exactly as now (+ Add, In Calendar, status of a game you have).

### One kind: 30 at a time

- Only that kind is searched (its requests alone go to IGDB).
- 30 rows, then a **Show 30 more** footer (the accent footer button, as "Show N more" today),
  shown only while there are more. Each tap adds the next 30 under the ones already shown; the
  rows already shown never move.
- No section header when only one kind is listed.
- Nothing found: "No games found." / "No events found." / "No companies found."
- While the next 30 load the footer says "Loading…"; if they fail it says so with Try again.

### Before you type

- All: as now (the three game strips, then Upcoming events).
- Games: the three game strips.
- Events: the Upcoming events strip.
- Companies: a muted footer line, "Search developers and publishers by name."
- The footer "Search: newest games come first." shows on All and Games only.

### Coming back

Today Search forgets what you typed when you open a result and come back. With paging that would
throw away every page you loaded, so: **what you typed, the kind, and the pages loaded are kept
for as long as the app is open** (like the Library's search), and come back without asking IGDB
again while they're fresh (5 minutes, as now).

### The Calendar's "Search all games for '…'"

Opens Search on **Games** with the words typed (it says "games"), which then stays picked like
any choice.

## How paging works (per kind)

- **Games.** Today: IGDB's text search and a name search (50 each), merged and ranked in the app
  (core/igdb.ts `rankSearchResults`), first 30 shown. Paging: each further page asks both searches
  for their next 50 (offset), ranks the games not yet shown together with the ones left over from
  before, and adds the top 30. Rows already shown keep their place, so a well-known game found on
  a later page goes to the top of the new rows, not above the old ones. There are more while games
  are left over or either search returned a full 50.
- **Events.** IGDB's own order (newest first), 30 per request with an offset. More while a page
  comes back full.
- **Companies.** IGDB doesn't order them and the ranking (`rankCompanies`) needs them together, so
  one request asks for up to 500 (IGDB's most), ranks and de-duplicates them, and Show 30 more
  reveals the next 30 of those with no further request. More than 500 matches is a word too short
  to be useful; the 500 best-ranked are plenty.
- **All** uses each kind's first page (games: the two searches; events: 30; companies: the 500),
  so it still makes the same 4 requests as today, and See all shows the kind straight from what's
  already loaded.

## Goals, non-goals, anti-goals

- **Goals:** companies and events reachable without scrolling past games; any result reachable by
  paging, 30 at a time; no more IGDB requests than today on All, fewer with one kind.
- **Non-goals:** the new kinds (steps 2–4); filters inside a kind (platform, year); counts on the
  segments (IGDB doesn't give totals cheaply); changing the rows' look or the strips.
- **Anti-goals:** a button that loads everything at once; rows jumping around when more load; more
  than 4 requests per pause in typing.

## Approaches

- **A. Segmented control, All as a short overview (chosen).** Fixes the scrolling both ways: in All
  companies and events are a few rows down, and one tap shows them alone. The segmented control is
  what DESIGN.md uses for a one-of-few choice; five segments (step 2) fit as the Library's do.
- **B. Segmented control, All unchanged.** Less work, but All still scrolls past 30 games.
- **C. A pill with a menu.** Less height, but the choice isn't visible and switching is two taps.

## My calls (correct any)

- Preview sizes in All: Games 5, Events 4, Companies 4.
- The kind is remembered per phone; All by default.
- What you typed, the kind and loaded pages are kept while the app is open (new: today the words
  are lost on coming back).
- The Calendar's link opens on Games.
- Companies before typing: one muted line rather than an empty screen.
- Built with TanStack's infinite queries, keeping the same cache times as now.

## Left to the builder

- The query-building and ranking changes in core/igdb.ts (offsets, page sizes), with unit tests
  for the games merge across pages (no duplicates, shown rows stable) and the "more" rules.
- Where the kept state lives (a module-level value as the Library does, or a small service).
- Scroll position on coming back: match whatever the Library does.
- DESIGN.md (Search) and PLAN.md updated; a What's new entry worded for players, shown to the
  user before it's committed (pushing it notifies everyone).
