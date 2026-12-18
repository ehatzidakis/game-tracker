# Trophies page: cover card and rarity sort — design (short)

Approved by the owner on 2026-12-18, from their wireframe on a phone screenshot ("the cover card
should replace the title and the game's name. what you said sounds right go ahead").

## Why

The owner wants the Trophies page (game/:id/trophies) to read like their wireframe: the game's
cover beside its progress at the top, and a way to sort the trophies by how rare they are.

## Goals

1. **Cover card instead of the title.** The large "Trophies" title and the game's name under it go.
   In their place, one card: the game's cover on the left (88px wide, as on the game's page), and
   on its right the count (19/55), the progress bar with the percentage (28%), and under it the
   grade counts (platinum, gold, silver, bronze, each earned/of). The top bar still shows "Trophies"
   once you scroll, as on other back screens.
2. **Sort button.** The All / Earned / Not earned control gets a little narrower; at its right end
   a round button (the control's height, up-down arrow) opens a picker: **Rarest first** (default),
   **Most common first**, **PlayStation's order**.
3. **Sorting is by rarity alone.** Rarest first sorts by the share of players, lowest first;
   Most common first, highest first; trophies without a rarity last in both; ties in PlayStation's
   order. Earned and not earned mix (today's "not earned first" goes). PlayStation's order is the
   list's own order. Still sorted within each part of the game (the game, then each add-on).
4. **Remembered on this phone**, like the Library sorts.

## Non-goals

- The trophy rows themselves are unchanged.
- No reverse button: Most common first is the reverse.

## Approaches

- **Reuse the Library's picker (chosen):** a round button with an invisible `<select sheetPicker>`
  over it, as the Library's sort pill does: iPhone's own picker, the app's sheet elsewhere. The
  sort is a pure `sortTrophies(trophies, sort)` in trophies.ts, tested; the key is kept with
  `remembered`/`remember`.
- **A custom popover menu:** a new component for one menu; the app has no popover, and the picker
  above already matches the Library. Not chosen.
- **A toggle (tap to flip rarest/most common):** simpler, but no PlayStation's order, and the
  current order isn't visible. Not chosen.

## Left to the builder

- The card's exact spacing and the cover component (`app-cover`, from the library copy's cover).
  With no library copy (no cover), the card shows the progress alone.
- The page's title for the top bar comes from the route, as today.
- DESIGN.md's Trophies page section and a PLAN.md log line.
