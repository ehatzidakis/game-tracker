# IGDB awards: wins on a game's page, nominees and winners on an event's page

## Why

IGDB records video game awards: shows (`award_series`), each year's ceremony
(`award_ceremonies`, linked to the hosting IGDB event), its categories
(`award_categories`) and the nominated games (`award_entries`, with a `winner`
flag). The app shows none of this. This is a first step: a game's wins, and an
awards show's full results.

## Goals

- **Game page:** the awards the game won, first under the "IGDB data" title
  (above DLC and expansions).
- **Event page:** when the event hosts an award ceremony, "Games shown" becomes
  one of two tabs. The other, "Awards", lists every category with its nominees,
  and the winner is marked.

## Non-goals

- Nominations that didn't win, on the game page.
- Award shows as pages or lists of their own, search, filters or library
  badges.
- Storing awards in the library copy of a game (they're read from IGDB with the
  page).

## Constraints

- How much award data IGDB has is unknown: it couldn't be checked (no IGDB key
  in the build container). Everything must disappear cleanly when there's none:
  no awards block, no tabs, the event page as it is today.
- The app reaches IGDB only through `/api/igdb`, whose endpoint list doesn't
  include the award endpoints.

## Approaches

1. **Linked fields on the queries the pages already make (picked).** The game
   query asks for `award_entries.*` through to the show's name and the ceremony's
   event; the event query asks for `award_ceremony.award_categories.*` through
   to each nominee's name and cover. No server change, no extra request.
2. **Separate queries on the award endpoints.** Cleaner shapes, but adds the
   endpoints to the proxy and a request per page. Kept as the fallback: if IGDB
   won't expand fields that deep, the same data comes through a `multiquery`
   (already allowed) on `award_entries` / `award_categories`.
3. **Sync awards into the library server-side.** Only helps games you own, and
   nothing here needs them offline. Overkill.

## Design

### Game page

```
IGDB data
AWARDS · 2
🏆 Game of the Year          ›
   The Game Awards 2023
🏆 Best Narrative            ›
   The Game Awards 2023
DLC AND EXPANSIONS · 3 …
```

- Only entries with `winner = true`. Newest ceremony first (by its event's start
  time; ones without a date last), then by category name.
- A row reads: the category's name, then the show and year ("The Game Awards
  2023"). The year comes from the ceremony's event start time. Without one, the
  show's name alone.
- A row opens that event's page on the Awards tab, when the ceremony links to an
  event; otherwise it isn't a link.
- Counts toward the "IGDB data" title showing.
- Styled like the page's other grouped rows; the trophy icon is the one the card
  grid already uses (Lucide `Trophy`).

### Event page

```
[ Games shown | Awards ]
GAME OF THE YEAR
🏆 Baldur's Gate 3     Winner
   Alan Wake 2
   …
```

- The tabs only show when the event has a ceremony with at least one category
  with nominees; otherwise "Games shown" is as today.
- With tabs, the page opens on Awards. Tabs use the existing `segmented` control
  (as the Library's status filter does). The choice is kept in the URL
  (`?tab=awards` / `?tab=games`) so Back and the game page's links land on the
  right tab.
- Each category: its name as a section header, then its nominees as rows with a
  small cover and the name, the winner first with a trophy and "Winner".
  Categories follow IGDB's order (by id, as returned). Nominees after the
  winner A–Z. Each row opens the game, and swiping through games from there
  works like the other lists (the category's nominees, in the order shown).
- A category whose entries have no game is left out.

## Left to the builder

- Exact field lists, and the switch to the multiquery fallback if the deep
  expansion doesn't come back.
- Where the parsing lives (pure helpers next to the queries in `core/igdb.ts`,
  tested like the others).

## Calls made while writing this up (not discussed)

- The tab is kept in the URL, so Back and the game page's award rows land on
  the right tab.
- On the Awards tab, swiping from a game goes through that category's nominees.
