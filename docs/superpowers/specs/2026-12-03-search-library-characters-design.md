# Search: your library's characters on the Characters tab

2026-12-03. A small change after step 4 of the search filters
(2026-12-03-search-games-first-genres-themes-keywords-design.md), on branch `library-characters`.

## Why

The user asked for a few characters from the games in their library on the Characters tab before
typing, like the other tabs' "Your …" lists. Step 4 left Characters as the one tab with only a
muted line, because IGDB can't list a library's characters cheaply.

## What the recon found

- IGDB's `characters` can be filtered by `games = (ids)`. A library of 150 popular games has
  about 3,200 characters, mostly bit parts ("Voice Actor", "Soldier", "Pirate", "Additional
  Cast"), and about 90% have no picture. Ranked by your games, those bit parts come first.
- Only characters **with a mug shot** (`mug_shot != null`) are the main ones (Kratos, Ezio, Nathan
  Drake, Geralt, Master Chief, GLaDOS): 150–190 for 150–400 popular games, within one request.
- About half of popular games have a pictured character and less known games rarely do, so a
  library of niche games may show few or none.

## Approaches

1. **Pictured characters, ranked by your games, sent with the library request** (picked). One
   more part in each batch's request, as a multiquery, so the tab adds no request and is kept like
   the other lists.
2. Every character, ranked by your games. Rejected: bit parts with no picture fill the list.
3. A separate request only when Characters is open. Rejected: the shared request already runs
   when any library tab opens and is kept for the day; one more part costs nothing extra.

## What it does

- Characters tab, before typing: group header **"Your characters"**, up to 20 rows, ranked by how
  many of your library's games each is in, then A–Z. Each row is the character's mug shot cropped to
  the 40px tile with "3 of your games" under the name, and it opens the character's page. The muted
  footer reads "From the games in your library."
- Only characters with a picture on IGDB.
- While the lists load: the three skeleton rows. An empty library, no pictured characters, or a
  failed lookup: the muted line, as now ("Search characters by name.").

## Left to the builder

- Each library batch becomes one multiquery (games and characters parts). A character found in
  two batches is counted once, against the whole library.
- DESIGN.md, the PLAN.md log. A What's new entry only if the user asks when it ships; its
  notification behaviour (silent or not) is the user's call at push time.
