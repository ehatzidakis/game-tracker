# Search: Games first, Genres, Themes and Keywords, and a start for every tab

2026-12-03. Step 4 of 4 of the search filters (step 1: 2026-12-03-search-kinds-design.md, step 2:
2026-12-03-search-franchises-series-design.md, step 3:
2026-12-03-search-platforms-characters-engines-design.md). Steps 1–3 are on master (pushed at the
user's request); this step continues on branch `search-kinds` and is pushed only when the user asks.

## Why

- **Genres, Themes and Keywords** finish the kinds Search can find. The user opens one to **find
  something to play next**, so their pages list games **best rated first**.
- **All goes; Games is where Search starts.** With a start list on every tab, All's start screen
  would be a long scroll led by game lists, which reads as "this only searches games". Most searches
  are for a game anyway.
- **Every tab shows something before you type**, so picking a tab tells you at once what its results
  will be about, instead of an empty page under the field.
- **"Also found in"** keeps what All was good at: typing a name without knowing its kind ("Final
  Fantasy", "Nintendo") still tells you where it is. The user especially liked this.

## Approaches (picked by me; the user handed over the how)

1. **"Also found in" counts:** on the Games tab, each pause in typing sends one extra multiquery of
   counts only (events, companies, franchises, series, platforms, characters, engines, keywords);
   genres and themes are counted in the app from their short lists. 3 IGDB requests per pause, as
   All had. Rejected: checking other kinds only when no game is found (cheaper, but misses "Final
   Fantasy", which finds games *and* a franchise).
2. **Start lists for Companies, Franchises, Series, Engines and Keywords come from your library:**
   one IGDB request for your library's games' companies, franchises, series, engines and keywords,
   kept for a day. Rejected: IGDB-wide "popular" lists; IGDB has no popularity for these kinds.
3. **Best rated, sorted by IGDB** on its side, 100 at a time (the engine paging from step 3), only
   games with at least 10 ratings. Rejected: sorting in the app; a genre has tens of thousands of
   games.

## What it does

### The tabs

- Segments above the field: **Games | Events | Companies | Franchises** (All removed). More (•••
  right of the field) lists **Series, Platforms, Characters, Engines, Genres, Themes, Keywords**, in
  that order. Icons for the More pill (my call): Lucide `Shapes` (Genres), `Palette` (Themes),
  `Hash` (Keywords). Placeholders: "Games", …, "Genres", "Themes", "Keywords".
- Search opens on **Games** the first time. The tab you pick is still remembered on this device
  (the user's step 1 choice); a device that remembered All opens on Games. The Calendar's "Search
  all games" still opens on Games.
- Everything else from steps 1–3 stays: 30 rows and Show 30 more, rows never moving, what you typed
  and the loaded pages kept while the app is open.

### Before you type (every tab has a start)

```
Games       Most anticipated, Coming soon, Recently released (the three strips, as now)
Events      Upcoming events (as now)
Companies   YOUR COMPANIES      [logo] Nintendo          8 of your games ›
Franchises  YOUR FRANCHISES     [icon] The Legend of Zelda  5 of your games ›
Series      YOUR SERIES         (as franchises)
Platforms   PRICES IN EUROPE    [logo] PlayStation 5  Console · PlayStation ›   (the 10 consoles with prices)
Characters  the muted line, as now (IGDB can't list a library's characters cheaply)
Engines     YOUR ENGINES        [logo] Unreal Engine 4   6 of your games ›
Genres      GENRES              [icon] Adventure ›  … (all of IGDB's genres, A–Z)
Themes      THEMES              [icon] Horror ›  … (all of IGDB's themes, A–Z)
Keywords    IN YOUR LIBRARY     [icon] open world   12 of your games ›
```

- Keywords leave out IGDB's bookkeeping keywords ("achievements", "playstation trophies",
  "digital distribution" and the like) by a short list in the code, checked against a real
  library while building (my call, from the builder check: they'd fill the top of a library's list).
- "Your …" lists rank by how many of your library's games have it, then by name; up to 20 rows
  (my call), with the same row styles as the kind's search results. Under the group a muted footer:
  "From the games in your library." An empty library (or nothing found): the kind's muted line from
  step 3 ("Search developers and publishers by name.").
- The library lookup is one IGDB request (`games` where id = your library's IGDB ids, fields for
  involved companies, franchises, collections, engines and keywords), in batches if the id list
  would pass IGDB's 4000-character query cap, kept for a day and shared by the five lists. It runs
  only when one of those tabs is open.
- Genres and themes: IGDB's lists (about 23 and 22), fetched once and kept for a day.

### Typing

- Games, Events, Companies, Franchises, Series, Platforms, Characters, Engines: as now.
- **Genres and Themes:** typing filters their list in the app (name contains the text, no request);
  "No genres found." / "No themes found.".
- **Keywords:** IGDB's keywords whose name has the text, up to 500, ranked by name like the other
  kinds (exact, starts with, contains, then A–Z), 30 at a time; a row is the keyword and the Hash
  icon (no game count: IGDB's keywords don't carry one). "No keywords found."

### "Also found in" (Games tab, after typing)

- Under the game results (and under "No games found." when there are none), one muted 15px line:
  **Also found in** then each other kind with matches, in tab order, as Tint Blue links with their
  count: "Also found in Companies 2 · Franchises 1 · Characters 3". Tapping one switches to that
  kind with the same text (from the top).
- A kind is listed only with a count above 0. **The count must match what that tab lists** for the
  text: where a tab leaves matches out (characters with no listed games, franchises and series
  ranked by listed games), the count query uses the same rule, or the link shows the kind's name
  without a number.
- Not shown while the counts load or if their request fails (the game results don't wait for it).

### Genre, Theme and Keyword pages (genre/:id, theme/:id, keyword/:id)

- The list page from steps 2–3 (pages/collection): the kind's icon in the 80px tile, the name as
  the title, "Genre · 41,203 games" (IGDB's count by the game rule; no played count, as paged
  engines), no description (IGDB has none for these).
- Always paged: 100 at a time from IGDB, the grid's Show more fetching the next 100.
- The order pill has three choices: **Best rated** (the default on these pages), Newest first,
  Oldest first; kept on this device separately from the series pages' order (my call: a genre page
  should open best rated even if you keep series oldest first).
- **Best rated:** `sort total_rating desc`, only games with at least 10 ratings (IGDB
  `total_rating_count >= 10`), and a muted line above the grid: "Games with at least 10 ratings".
  Each card's line shows the rating after the year: "2017 · 94" (my call). Newest and Oldest list
  every game by the rule, like engines.
- The filters (Not played, Main games, Remakes and remasters, In my library) apply to the games
  loaded so far.
- Unknown ids: "There's no such genre." / theme / keyword.

### On a game's page

- Details' Genres and Themes rows link each name to its page (Tint Blue), as Engine does. Keywords
  aren't shown on the game page (unchanged).

## Non-goals

- Combining filters (a genre on one platform), recommendations, any IGDB-wide "popular" list for
  non-game kinds, keywords on the game page.

## Anti-goals

- An "Also found in" number that disagrees with the tab it opens.
- A Best rated list topped by games with a handful of ratings.
- Something findable today (with All) that can't be found without guessing its tab.
- A tab that's an empty page before you type, except Characters (one muted line).

## Left to the builder

- Search state changes from step 1 (the kind union and the remembered key's default; See all and
  All's previews go away), and how the count multiquery is built and cached.
- IGDB field names for the library lookup; batching; the Shapes/Palette/Hash icons in rows and
  tiles.
- DESIGN.md, the PLAN.md log, and a **new** What's new entry for this step (step 1–3's entry is
  already out; pushing a new entry notifies every user within the hour).
