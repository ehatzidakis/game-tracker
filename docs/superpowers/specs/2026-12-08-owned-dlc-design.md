# Owned DLC as its own game, and completion dates from trophies: design, 2026-12-08

Status: reviewed by a builder check; the owner answered its two open questions.

## Why

The owner bought Cronos: Lazarus (DLC for Cronos: The New Dawn), switched it from Wishlist to Owned, and it vanished from the Library: owned DLC lives only on its main game's page today. They want DLC they own to be a game of its own: its own card in Backlog, Shelved and Completed, played, rated and dated on its own.

At the same time, completion dates should come from trophies. A base game is finished when its last trophy was earned, and a DLC when the last of its own trophies was earned. PlayStation already splits a game's trophy list into groups (the base game, then one per add-on, as on Doom: The Dark Ages' Trophies page with its "Revelations" group).

## What

### Owned DLC is a Library game

- DLC you own shows in the Library tabs like any game: Backlog (Playing too), Shelved, Completed. `shownInLibrary` no longer hides it. DLC on the Wishlist stays as it is.
- Its card carries a small "DLC" tag in every tab, as the Wishlist's DLC cards do today. It still lists on its main game's page too, under DLC and expansions.
- It counts in a tab's total like any game, and counts towards the 3 games you can have Playing.
- Its page works like a game's page: "My data" with Edit my data (status, rating, how far you got, hours, the Completed date, purchase details), Playing, Pre-order before release. This replaces the DLC page's three switches (On wishlist, Owned, Completed) and its own price row.
- **How far you got** for DLC: Main and Main + sides only, with no Platinum option (DLC trophy groups have no Platinum).
- Finishing a DLC's trophy group never marks it Completed by itself (only a Platinum moves a game today). You mark it; the dates then stay right.
- Games and DLC you already have keep their status: owned DLC (status Backlog or Completed with a main game) simply appears in those tabs.
- DLC already Completed through the old switch has no "how far you got"; it stays empty until you pick one. (Builder check; my call.)

### Playtime

- PlayStation gives a game's time played with its DLC included and can't split it. A DLC shows its main game's PlayStation time, on its card, its page, and when it's Playing.
- That time counts once. In Completed's year totals ("4 in 2026 · 120 h"), a DLC's hours aren't added when its main game is in Completed: they count in the main game's year. When the main game isn't in Completed, the DLC's hours count in the DLC's year, so the time isn't lost from every total. The same "count once" rule applies anywhere else hours are added up.
- Hours you type in for a DLC (one PlayStation doesn't know) are its own and count normally.
- When several Completed DLC share a main game that isn't in Completed, the time counts once, with the one completed first (in its year); the others add nothing. (Builder check; my call.)

### Which trophies are whose

- A trophy group belongs to a DLC only when:
  - its name matches a DLC you track that has this game as its main game (by name, forgivingly: "DOOM: The Dark Ages | Revelations" matches the DLC "Revelations" or "DOOM: The Dark Ages – Revelations"); or
  - you picked it on the DLC's page: a Trophies row listing the main game's groups by name ("None" too), shown while the DLC is owned and its main game has a trophy list. Your pick always wins over the name match.
- Every other group belongs to the base game: the base group, free updates (New Game+ and other added trophies), and paid DLC you don't track. PlayStation doesn't say which groups are paid, so a group never becomes a DLC on its own.
- A DLC's page shows its group's progress (earned of defined, by grade) where a game shows its trophies; tapping it opens the main game's Trophies page.

### Completion dates, kept in step

- **Which list:** a game with more than one trophy list (PS4 and PS5) is dated by the list the app shows today (`pickTrophyList`: the one for your platform, else the furthest along), and a DLC's Trophies row offers that list's groups. A game upgraded to PS5 whose PS5 list unlocked old trophies on the upgrade day takes that day; you fix it by setting the date yourself. (The owner's call.)
- A Completed base game's date is the latest "last earned" date of its groups that belong to it (base group plus every group not tied to a DLC). Trophies earned after an update move it later; that is wanted.
- A Completed DLC's date is its own group's "last earned" date.
- The PlayStation sync keeps these in step on every run, for games already Completed before this ships too, including ones a Platinum dated: the Platinum date is replaced when later trophies in the game's groups were earned.
- **A date you set yourself is kept.** Edit my data gets a Completed date field for Completed games (it has none today; only that date is added, not the other dates). Changing it marks it as yours, and the sync never moves it after that. Under the date in Edit my data, a muted line says where it came from ("From your PlayStation trophies" or "Set by you"); while it's yours, a Tint Blue "Use PlayStation's date" puts it back in step.
- A game with no trophies earned in its groups (or no trophy list) keeps today's rule, applied once, when it's marked Completed (last played on PlayStation, else when its last trophy was earned, else the day it was marked). The sync doesn't re-date it afterwards: replaying a finished game must not move its date. Only a date that comes from trophies is kept in step. (Builder check; my call.)
- Only Completed games are re-dated. Shelved dates and the other dates are left alone.

- **DLC whose main game isn't in your Library, or isn't linked to PlayStation,** gets no PlayStation data: no time, no trophy group, no trophy date. Its page says to add its main game to your Library to get its PlayStation time and trophies; until then its hours are what you type in. The sync finds no PlayStation title through the DLC itself. (The owner's call.)

### PlayStation requests

- For each trophy list that has changed since the sync last read it (its "last updated" moved, or never read) and that belongs to a Completed game or to the main game of a DLC you track, the sync asks PlayStation for the list's per-group earnings (one request: each group's earned trophies, progress and "last updated").
- Group names are asked once per list (one request) and kept; asked again only when the list's trophy count changes (an update added a group).
- A sync with no new trophies costs no extra requests. The first run reads every qualifying list once.

## Approaches considered

1. **DLC becomes a full Library game; the sync dates trophy groups (chosen).** One place decides dates for every game, in step without opening anything; extra requests only for lists with new trophies.
2. Work the dates out when a game's Trophies page is opened: no extra sync requests, but only opened games would be re-dated, which breaks "keep it in step".
3. DLC as an expandable stack under its main game's card: cheaper, but DLC couldn't sort, count or sit in a year group on its own, and the ask was for them to be independent.

## Goals, non-goals, anti-goals

- Goals: owned DLC visible and independent in the Library; completion dates from trophies for base games and DLC, kept in step; playtime counted once.
- Non-goals: splitting playtime between a game and its DLC (PlayStation can't); marking DLC Completed automatically; telling paid DLC from free updates without a tracked DLC to match.
- Anti-goals: a free update's group turning into a DLC; the sync overwriting a date the person set; a normal sync getting noticeably slower or costlier with PlayStation.

## Constraints

- Mobile only, phone layouts, no sideways scroll, iPhone safe areas.
- PlayStation's per-group "last updated" is the date used as the group's "last earned" (it moves when a trophy in the group is earned).
- What's new: decided when shipping.

## Builder's calls

- The stored shape: the DLC's chosen group and how it was chosen, the "date set by you" mark, where group names and each list's last-read time are kept.
- The forgiving name match's exact rules (reuse psn-match's name comparison), with tests from real names (Doom: The Dark Ages | Revelations; Cronos: Lazarus).
- Whether Search's add button for DLC keeps going straight to the Wishlist or opens the same "Add to…" sheet as games (my lean: the same sheet, now that owned DLC is a full game).
- Labels elsewhere that say "Owned" for DLC (card grids, Search strips) switch to the status names games use.
- Test coverage for each place that reads the new rules.
