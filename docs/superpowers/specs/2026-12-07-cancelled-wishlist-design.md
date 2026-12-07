# Cancelled games on the Wishlist: design, 2026-12-07

## Why

A game on the Wishlist that its makers cancelled (IGDB's game status "cancelled") still shows as a normal upcoming game: "2026" on its card, in its year group, in the Calendar and in the iPhone calendar feed. The user found one by chance (Mudang, EVR Studio). The library should tell the truth, and the person should hear about it.

## What

- **A saved mark.** Each library game gets `cancelled?: boolean` (missing = not cancelled), copied from IGDB's `game_status` (6 = cancelled) like the name, cover and dates: when a game is added (Search, PlayStation import) and by the daily refresh, which already re-reads every Wishlist game. If IGDB reverses it, the mark clears and the game goes back to normal.
- **Wishlist:** cancelled games leave their year group and sit in their own group at the very bottom, "1 cancelled", folding like the others. In every sort: with Release (the only grouped sort today) it's the last group; with the other sorts the other games stay ungrouped above it. Their cards are greyed with "Cancelled" where the date was, as on the company and series pages. They still count in the tab's total.
- **Calendar and the iPhone calendar feed:** cancelled games leave both. They also never get the blue "next release" countdown or a release-day alert.
- **Game page:** the date under the title reads "Cancelled".
- **Notification:** when the daily refresh first sees a Wishlist game cancelled, everyone with it on their Wishlist gets one push, like "New date for X" today: title "Mudang was cancelled", body "It's moved to the bottom of your Wishlist, under Cancelled.", opening the game's page. Once per game per person, at the moment the mark goes on; none when it clears. Games already cancelled when this ships are notified once on the first run (the person didn't know).

## Approaches considered

1. **A saved mark on each library game (chosen).** The notification and the calendar feed run on the server without the app open, so the mark has to be stored anyway; the Wishlist, Calendar and feed all read the same one.
2. Ask IGDB from the app when the Library opens (like OpenCritic scores): the server would still need the mark for the feed and the notification, so two sources of truth.
3. A sixth status, "Cancelled": touches every status picker, tab, count and sort, and needs moving back if IGDB reverses it; the ask was a group inside the Wishlist.

## Constraints

- Mobile only, phone layouts, no sideways scroll.
- The daily refresh keeps its IGDB cost: `game_status` joins the fields it already asks for.
- No What's new decision here: that's made when shipping.

## Builder's calls

- Where the "Cancelled" group's fold state is kept (like the year groups).
- Test coverage for each place that reads the mark.
