# Calendar card badges — design (short)

Approved by the owner on 2026-12-09 ("let's go ahead with the other two"; event card shape parked).

## Why

On the owner's phone the nearest item in the Calendar was The Game Awards (an event, 2 days),
and its countdown wasn't blue: the blue only looked at games. The pre-order and alert icons sat
under the countdown, over the top of the art, where most covers show their title.

## Goals

1. **Blue goes to the nearest day, game or event.** Every item on the earliest exact day, today or
   later, among the Calendar's games and events, has a blue countdown: on cards and in rows (an
   event's row countdown included). Worked out over the whole Calendar, not just search matches.
   The Library keeps its own rule (games only: it lists no events).
2. **One icon top left.** A game card shows one icon in its top-left corner: the pre-order box,
   the bell, or for both a pre-order box with a small bell where its clock is. The countdown is
   alone top right. Rows keep their two small grey icons.
3. **"d" four a row.** With four cards a row: "43d", "1d" for tomorrow, "Today" for today (games
   and events). Three a row keeps "43 days", "Tomorrow", "Out today" ("Today" for events).

## Non-goals

- Event card shape (IGDB's event pictures are wide): parked by the owner.

## Approaches

- **Pure helpers beside calendarGroups (chosen):** `nextItemIds(groups, today)` and
  `cardBadge(countdown, dense, isEvent)` in calendar-groups.ts, tested; the template uses them.
  The both-icon is an option on the existing PreorderIcon (`bell`).
- *Template-only logic:* no page spec exists to test it.
