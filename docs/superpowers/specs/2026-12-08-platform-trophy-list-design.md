# My platform picks the trophy list — design (short)

Approved by the owner on 2026-12-08 ("That matches, let's roll with it").

## Why

Resident Evil Village has a PS4 list (26/57) and a PS5 list (13/57). The owner played it on PS4 and
wants its PS4 trophies to be the ones shown, by setting My platform to PS4. Today My platform only
takes effect at the next PlayStation sync, up to 8 hours later. A DLC's hand-picked trophy group
also applies by its id on every list, so a pick made on one list can land on the wrong group of
another.

## Goals

1. **My platform picks the list now.** Changing a game's My platform reorders its stored lists at
   once. The list for that platform is shown: on the Trophies card, first on the Trophies page,
   and its groups are the game's. The rule is the sync's own (`rankTrophyLists`): the list for
   your platform first, then the furthest along, then the latest. With no list for that platform
   (Xbox, say), the furthest along is shown. The next sync keeps the same order, so nothing churns.
2. **A hand-picked DLC group remembers its list.** Picking a DLC's group stores the list it was
   picked on (`trophyGroupList`). The pick gives the DLC that group on that list only. On the
   game's other lists, the DLC is matched by name as if unpicked, so the base game's date there
   still leaves its group out. "None" stays None on every list. Picks made before this have no
   list and keep today's rule (by id on every list).
3. **The picker offers every list.** The DLC's Trophies picker lists the add-on groups of every
   list of its main game that has groups: the list shown first, each under its platform ("PS5",
   "PS4") when there's more than one. The current pick is ticked.

## Non-goals

- The Trophies page keeps both lists (the owner's choice); it doesn't hide the other one.
- No change to how the sync chooses a DLC's group without a pick (furthest along).
- A main game's Completed date by trophies follows the newly shown list at the next sync, not at once.

## Approaches

- **Reorder the stored lists on the platform change (chosen).** One pure function on
  `PlaystationData`, called by `LibraryService.setPlatform`. Instant, no network, same rule as the sync.
- *Ask the API for a sync of that one game.* Slow (PlayStation requests), and needs a new endpoint.
- *Order the lists only when shown (Trophies page, card).* Leaves `playstation.trophies` and `groups`
  disagreeing with My platform until the next sync; every reader must re-sort.

## Builder's calls

- The picker's choice key is `<listId>/<groupId>`; "None" stays `none`.
- The row shows the group's name only (as today), with its progress when the DLC's synced group is that one.
- A What's new entry is drafted; it goes out only when the owner pushes.
