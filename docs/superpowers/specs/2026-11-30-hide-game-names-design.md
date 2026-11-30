# Hide game names

2026-11-30. Approved approach: the foot (option 1).

## Why

The covers already say which game it is. Hiding the names lets the grids be mostly art. (The reason
is inferred; the request was for the setting itself.)

## What it does

- **Settings → Game names**, a switch, on by default, kept on this phone.
- Off, every grid of cards loses the name under the cover. What was under the name moves onto the
  cover's foot: full-width text over a dark fade, with the bottom badges just above it.
  - Library: Sold, countdown or release date, Playing, or the list's name while searching;
    events: the date or company.
  - Calendar cards: date, and DLC / Owned / Playing; events: day, then time.
  - Search's strips and "See all": release date; events: when.
  - Grids on game, company and event pages (CardGrid): year and your status.
- **Your rating (changed while building, at your request):** on cards only while Completed is sorted
  by Rating, names on or off, in a badge right under the OpenCritic score. (It first moved to the
  foot, hidden while HowLongToBeat's times were on.)
- A cover with nothing to say has no foot (no empty fade), and its badges stay at the bottom.

## Goals, non-goals, anti-goals

- **Goal:** nothing that was readable before is lost, apart from the names (and the rating outside
  its sort).
- **Non-goals:** list rows (Calendar list, search results, PlayStation, Now playing) and first-time
  setup keep names.
- **Anti-goals:** text that can't be read over a bright cover (4.5:1 over pure white); a game or an
  event you can't identify; any change while names are on, other
  than the rating's.

## Approaches

1. **Foot (chosen).** Full-width text over a fade, badges above it. Room for two lines at four a
   row; covers more of the art's bottom edge.
2. **Extra badge** above the time played. Covers less art, but longer text is cut off at four or
   five a row.

## My calls

- Covers IGDB has no art for keep the name on the tile; events with no logo keep their name, as the
  first line of the foot.
- A game without an OpenCritic score has the rating in the ring's place. While searching, which
  isn't sorted, no rating shows.
- A released Wishlist game can have both HowLongToBeat times and a release date. Both show.
- Screen readers still hear the name.
