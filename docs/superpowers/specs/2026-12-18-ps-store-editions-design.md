# PS Store prices for every edition

Date: 2026-12-18. Status: agreed in conversation; written design awaiting the owner's review.
Builds on [PS Store prices](2026-12-18-ps-store-prices-design.md) (same branch, `ps-store-prices`,
not yet merged). Everything that design says still holds unless this one changes it.

## Why

A game's store page sells several editions (Elden Ring: the base game €59.99, Shadow of the Erdtree
Edition €79.99, Deluxe Edition €99.99, a €49.99 bundle; GTA VI: standard €79.99, Ultimate €99.99).
The app shows one: the edition named like the game, else the store's default. The owner wants to see
every edition's price and pick the one they care about, so the price beside the store button, its
history and the Wishlist price-drop alert are about the edition they would actually buy.

## What the person sees

**Header.** Unchanged in look: the pill beside the PlayStation Store button shows the price of
**your edition**, with the same sale, ✚ and greying rules as today.

**Your edition** is the one you picked for this game; before you pick, the default (the edition
named like the game, else the store's default product, as today). A pick whose edition the store no
longer sells falls back to the default.

**Panel.** Tapping the pill opens the panel as today. When the store sells two or more editions, it
starts with them:

```
Editions
  ◉ Elden Ring                                   €59.99   €38.99 ✚
  ○ Shadow of the Erdtree Edition                €79.99
  ○ Shadow of the Erdtree Premium Bundle         €49.99
  ○ Shadow of the Erdtree Deluxe Edition         €99.99
─────────────────────────────────────────────
-35% with PS Plus · ends 21 Dec
Lowest in 30 days                                €59.99
18 Dec 2026                                      €59.99   €38.99 ✚
Launch · Feb 2022                                €69.99
```

- One row per edition, in the store's order: its name, what it costs now (sale price and % when on
  sale; the ✚ price after it, greyed for a non-member as elsewhere; "Free" when free). Your edition
  is marked. Tapping another row makes it your edition: the pill, the sale lines and the history
  below switch to it at once.
- Names are the store's, shortened _(my call)_: trailing platform tags ("PS4 & PS5",
  "(PS4™ & PS5™)", "(PlayStation®5)") are dropped, and so is a leading game name when the rest
  still says something ("ELDEN RING Shadow of the Erdtree Edition" → "Shadow of the Erdtree
  Edition"; "ELDEN RING" alone stays). If two rows would read the same, both keep their full names.
- With one edition, no Editions list: the panel looks as it does today.
- Below the list, everything is about your edition: its sale lines, lowest in 30 days, its history
  and launch price. The edition's name line at the top of today's panel goes (the list says it); with
  one edition it stays.

**Where the pick is kept** _(my call)_: on your library copy of the game, so it follows you to other
devices and drives your alerts. On a game that isn't in your library you can still tap an edition; it
holds while the page is open and isn't saved.

**Alerts.** A Wishlist price drop alerts you about **your edition**: you get one when the edition you
picked (or the default, if you never picked) gets cheaper for you, never for the others. When your
edition isn't the default, the alert names it _(my call)_: title "<Game> is cheaper", body
"Deluxe Edition: €79.99 (-20%)" (the shortened name). The default edition's body stays as today.
All other alert rules stay (once per change, the switch, Wishlist only, not pre-orders, PS Plus rules).

## Goals, non-goals, anti-goals

- Goals: every edition's price and history, a per-game pick, alerts that follow the pick.
- Non-goals: add-ons and DLC sold separately (only what the concept page lists as its products);
  other countries; comparing editions' contents (the IGDB Editions section already does that).
- Anti-goals: more store requests than today (one concept page already carries every edition); an
  alert about an edition you didn't pick; a pill that jumps or empties while a pick is being saved.

## Constraints

- Same store page, same one fetch per game, same refresh timing and queue.
- One Firestore document per game (`psPrices/{igdbId}`), still well under 1 MB with every edition's
  history.
- Records written before this change exist only from local testing (the feature was never deployed),
  so a record in the old shape is read as missing and replaced by the next check _(my call)_.
- Mobile-only layout rules: no sideways scroll, rows wrap rather than cut prices.

## Approaches considered

1. **One record per game holding every edition** (chosen): the page fetch already has them all; one
   read per game page; alerts look up each user's edition inside the record.
2. One record per edition (`psPrices/{igdbId}_{productId}`): simpler documents, but a game page
   reads several and the refresh writes several; the queue and alert step multiply.
3. Keep one edition's history and only show the others' current prices: cheapest, but the history
   and alerts wouldn't follow the pick, which the owner asked for.

## Data, as decided

- The parser returns every product of the concept that has a price or is free (same offer rules as
  today), plus which one is the default (by name, else the store's default product).
- `psPrices/{igdbId}` keeps, per edition (by `productId`): its current price, its history and its
  pending alert. A top-level flag says some edition has an alert pending, so the alert step can still
  query for pending records.
- `GET /api/psn?game=` returns the concept id, the default edition's id and every edition's current
  price and history.
- The pick is a new user field on the library game, `psEdition` (a product id; missing: default).

## Left to the builder

Field and type names, the exact record shape, the shortening function's details within the rule
above, and how the panel's list is laid out within the app's existing list styles (DESIGN.md).

## Refined after the builder check (my calls)

- **An edition missing from a later check** (delisted, unpriced, or left out of the page) keeps its
  history and any pending alert; its current price becomes none, so it drops out of the list and a
  pick on it falls back to the default. If it comes back, its history carries on. A page that can't
  be read at all is handled as today (no current price for any edition, history kept; a store that
  doesn't answer keeps everything and retries within the hour). The record grows only by the
  concept's own products, so it stays small.
- **The default edition:** the edition named like the game, else the store's default product, else
  the first edition the store lists that has a price. No edition with a price: no price, as today.
- **What an alert compares:** each edition keeps its own "price before the changes not yet alerted";
  you're alerted when *your* edition's price fell since then. Switching your pick to a cheaper
  edition is a choice, not a price drop, so it never alerts.
- **Picking before adding the game:** an edition picked on a game outside your library holds for the
  visit; if you add the game on that visit, the pick is saved with it.
