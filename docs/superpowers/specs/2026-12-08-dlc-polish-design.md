# DLC polish, two trophy lists, card artwork, cover labels: design, 2026-12-08

Status: owner's answers in; awaiting approval. Follows the owned-DLC work (2026-12-08-owned-dlc-design.md), on the same branch.

## Why

The owner went through the owned-DLC branch on their phone (localhost) and found:
- The "DLC" caption should be a kind of copy, like Physical or Digital.
- A DLC's page shows no full trophy list.
- Edit my data asks a DLC for things that can't differ.
- They'd like to pick a game card's artwork.
- Resident Evil Village (base game on PS4, DLC on PS5) shows no DLC trophies.
- A few cover labels move around from card to card. They want each label always in the same spot.

## What

### DLC is a kind of copy
- A fifth copy kind, **DLC**, with its own icon (a puzzle piece), shown in the cover's top-right corner where the Physical, Digital, Subscription and Rent icons sit.
- Every DLC is this kind, worked out from its being DLC. It isn't picked or stored. Games can't pick it.
- It replaces the "DLC" text in the caption and on the cover's foot (owned DLC), and the bottom-left "DLC" badge (Wishlist DLC). A DLC shows its puzzle icon on the Wishlist too. A pre-ordered Wishlist DLC shows "Pre-ordered" bottom-left, like a game. (My call: one place for "DLC" everywhere.)
- The Library's Copies filter gets a DLC option, with the puzzle icon on the button while it's chosen.

### A DLC's Edit my data
- No hours, copy or "bought from" for a DLC. Its time is its main game's, its copy is DLC, and every DLC counts as bought from the PlayStation Store wherever the store shows (the game page's Store, the store suggestions). Its price paid and date stay.
- The same goes for the pre-order sheet when a DLC is pre-ordered: no copy or store asked.

### Trophies on a DLC's page
- A DLC's Trophies card shows its main game's full trophies (base game and every DLC), as the main game's card does. Its own group's progress moves to the Trophies row under it ("Lazarus · 3/10").
- Tapping the card opens the Trophies page at `/game/{dlc}/trophies`. That page shows the main game's trophies with the DLC's own group first, then the rest.

### A game with two trophy lists (PS4 and PS5)
- **The owner's choice: show both lists.** The Trophies page shows each of the game's lists one after the other, each headed by its platform and progress (as on Exophase). The list shown today comes first.
- A DLC takes its trophy group from whichever list has that group furthest along. For Resident Evil Village, that's PS5 for the DLC while the base game stays on PS4. Its progress, its date and the Trophies row follow that list.
- The base game keeps today's rule: dated and summed by the list for your platform, else the one furthest along.
- The sync reads the groups of every list of a main game with owned DLC, still only when a list has new trophies, within the 40-lists-a-sync cap.
- On a DLC's Trophies page, the list holding its group comes first, its group first in it.

### Card artwork
- IGDB gives one portrait cover per game (what cards use today) and a set of "artworks" (mostly wide key art).
- Edit my data gets an **Artwork** row: the IGDB cover first, then each artwork, each shown cropped as it will look on the card, the current one ticked.
- The pick replaces the cover wherever this game shows for you (Library, Calendar, Now playing, its page, Collection). IGDB refreshes never undo it, and picking the cover again goes back to IGDB's.
- Artworks are loaded at a size that stays sharp once cropped, not the small cover size stretched.

### Labels in one spot
- **Library covers: Sold sits right above the playtime badge.** Playtime (or HowLongToBeat's times) stays in its bottom-left spot on every card. Sold is a small badge stacked above it, on the cover whether names are shown or not, and it leaves the caption and the dark foot.
- **Calendar covers: "x days" in the top-right corner.** The owner chose the release-alert bell just left of it. The plan review found that doesn't fit: at 360px a card is about 76–101px wide, too narrow for the pre-order icon, the bell and "12 days" on one line. So the bell sits right under the days, in the same spot on every card (builder's ruling, flagged to the owner). A game with no countdown has its bell in the corner. The pre-order icon stays top-left.

### What's new
- The owned-DLC entry's wording stays as approved. These changes ship with it, on the same branch.

## Approaches

1. Merge each group from the list where it's furthest along (one combined Trophies page). Not chosen.
2. **Show both lists, with a DLC's group taken from its best list (chosen by the owner).** It matches Exophase, and nothing is hidden.
3. Artwork from screenshots too (not chosen: many near-identical shots).

## Constraints

- Mobile only, phone layouts, no sideways scroll, iPhone safe areas.
- PlayStation requests stay bounded: groups only for lists with new trophies, at most 40 lists a sync.

## Left to the builder

- The stored shape of the other lists' groups and the artwork pick.
- How Edit my data shows the artwork choices on a phone: a wrapping grid of card-shaped thumbnails (no sideways scrolling).
- Test coverage for each place that reads the new rules.
