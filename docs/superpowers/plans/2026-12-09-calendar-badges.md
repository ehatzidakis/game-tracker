# Calendar card badges — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use `- [ ]`.

**Goal:** Blue countdown on the nearest game or event; one top-left icon on game cards; "Nd" four a row.
**Spec:** docs/superpowers/specs/2026-12-09-calendar-badges-design.md
**Tests:** `npx ng test --watch=false`; `npx tsc -p tsconfig.app.json --noEmit`.

## Review Focus

- A game and an event on the same nearest day: both blue.
- An event that started yesterday and still runs: it has no countdown, and the next item stays blue.
- Searching doesn't move the blue.
- 4 a row at 360px: icon top left and "Today" top right don't overlap.

### Task 1: nextItemIds and cardBadge (calendar-groups.ts)
- [ ] Tests: `nextItemIds` picks event and game ids on the earliest day ≥ today; skips vague dates and earlier days; empty when nothing dated. `cardBadge('in 43 days', true)` → '43d'; 'Tomorrow' dense → '1d'; 'Out today' dense → 'Today'; not dense unchanged ("43 days", "Tomorrow", "Out today"), event not dense 'Out today' → 'Today'.
- [ ] Watch fail, implement, pass, commit.

### Task 2: Template and icon
- [ ] PreorderIcon `bell` input draws a small bell in place of the clock.
- [ ] calendar.ts: `nextIds` = `nextItemIds(allGroups(), today)` (set of item ids); `badge`/`eventBadge` use `cardBadge` with `dense`.
- [ ] calendar.html: one top-left icon span (preorder / bell / preorder+bell), countdown alone top right, blue by item id on cards and rows (event rows: the countdown in its own span).
- [ ] Suite + tsc; browser check at 360 and 390 with 3 and 4 a row; commit.

### Task 3: Notes
- [ ] DESIGN.md Calendar paragraph in place; PLAN.md log; ask the owner about a What's new entry.
