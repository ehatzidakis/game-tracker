# Award icons, and nominations on a game's page

## Why

igdb.com shows an icon beside each award and lists a game's nominations as
well as its wins. The app shows wins only, with a generic trophy. This brings
both in, building on the awards work of 2026-12-11
(`2026-12-11-igdb-awards-design.md`).

## Goals

- **Game page:** the "Awards" section lists wins and nominations together.
- **Icons:** award rows on the game page, and category titles on an event's
  Awards tab, show IGDB's icon for the category.

## Non-goals

- Nominations anywhere else (Library, cards, search).
- New award pages or filters.

## Constraints

- No server change: icons come through linked fields on the award requests
  the pages already make.
- How many categories have an icon on IGDB is unknown: every row needs a
  fallback.

## Approaches

1. **One list, wins first (picked).** Keeps a game's awards history together
   and stays short for most games.
2. **A separate "Nominations" section under "Awards".** Clearer split, but
   two headers for what's usually a handful of rows.

## Design

### Game page

```
AWARDS · 2 WON · 3 NOMINATED
[icon] Game of the Year           ›
       The Game Awards 2023 · Won
[icon] Best Score and Music       ›
       The Game Awards 2023 · Nominated
```

- Wins first, then nominations; within each, newest show first (undated
  last), then by category name.
- The header counts both: "Awards · 2 won · 3 nominated"; a part that's zero
  is left out ("Awards · 2 won").
- The second line is the show as today, then " · Won" or " · Nominated"
  (just "Won" / "Nominated" when there's no show name).
- Rows link to the show's Awards tab as today.
- Icon: the category's icon (`award_category_icon`), else its type's icon
  (`award_category_type.award_category_type_icon`). With neither, wins keep
  the Lucide `Trophy` and nominations get Lucide `Award`.

### Event page (Awards tab)

- The category's icon (same rule, no fallback) sits before its title in the
  category header. Without an icon, the header is as today.

## Calls made while writing this up (not discussed)

- Event category headers get no fallback icon: a trophy on every header
  would be noise.
- A game entered twice in one category (one winning) shows once, as a win.

## Left to the builder

- Icon image size (IGDB's image sizes; small, transparent PNG).
