# Wishlist sale check and price graph — design

Date: 2026-12-21. Size: small change (two parts).

## Intent

1. **Sale check on press.** The Wishlist's On sale (%) filter reads the prices the server has
   stored, which can be up to 20 hours old. The owner wants pressing % to ask the PS Store again,
   so the list is right at that moment, without making a big wishlist wait.
2. **Price graph.** The game page's price history is a list. The owner wants a switch to see it as
   a graph (reference: a step chart of price and PS Plus price over time). Our history only starts
   when the app began recording each game (mostly December 2026), so the graph is near empty for
   now; that's accepted — it's for when the history has grown.

The search field's X was raised and settled: it already clears the text and keeps the keyboard
and field up, as wanted. No change.

## Approaches (sale check)

- **A — picked.** Show the stored sales at once, then check the store 20 games at a time; each
  batch updates its cards in place (a finished sale drops out, a new one appears), with a small
  "Checking prices · 20 of 64" line until done. Instant list; the check only corrects it.
- B. Show nothing until the first 20 are checked, then grow batch by batch. Never shows an old
  price, but waits every time and cards arrive in jumps.

The owner picked A: sales rarely change day to day.

## Sale check

- Runs when On sale is turned on, and when the Wishlist opens with On sale already on.
- Batches of 20, in the wishlist's order, one after another (each batch is one request).
- The server re-reads the store for each game in the batch whose price wasn't checked yet today, a
  few at a time, then answers with that batch's sales. A game it can't check keeps its stored price
  (a failed check is logged, as now). "Today" (2026-12-22, was: the last 10 minutes) turns when the
  store's sales end, 23:59 UTC (01:59 in Greece), and the background refresh's checks count too.
- The stored-sales request stays as it is for the instant first answer.
- Turning % off, leaving the tab or the page stops further batches.
- Errors: a failed batch doesn't stop the rest; the stored answer stands for its games.

## Price graph

- A List | Graph switch at the top of the price history; the last choice is remembered.
- Graph: a stepped line of the price from the first record to today (each step down is a sale);
  the PS Plus price, when lower, as a second line in yellow; the launch price as a faint dashed
  line labelled "Launch €19.99". The untracked months before the first record aren't drawn.
- Drawn as SVG by the app, no chart library (the initial bundle is over budget; the game page is
  lazy, but a library would still be weight for little).
- With one point only, the graph is a flat line to today.
- Added after the owner's first look (2026-12-21): a key under the graph (Price, and PS Plus when
  there is a Plus line); touch or slide to pick a day — a vertical line follows the finger, a
  readout above the graph shows that day's date, price and PS Plus price, a day at a time; it stays
  after lifting (a tap works), a tap elsewhere or switching to List goes back to today; an
  up-and-down swipe still scrolls the page. The readout row is always there (today when not
  touched) so nothing moves. A PS Plus price shows only where the store gave one (e.g. members'
  early access to a sale), never as a standing price.

## Editions on sale (added 2026-12-21)

- When an edition you didn't pick is on sale, the game counts as on sale and shows the edition with
  the biggest sale you'd get (PS Plus prices for members; a PS Plus-only sale doesn't count without
  PS Plus). Your pick, or the default, stays shown when its sale is as big as any.
- Only while the sale runs: your saved pick isn't changed, and is shown again once the sale ends.
- Game page: the header price and the marked edition follow the sale edition; an edition you tap
  still wins (and is saved, as before). Price alerts stay on your own edition.

## Left to the builder

- Concurrency of store checks within a batch, and the request's time limit.
- Axis labels, sizes and colours, from the app's tokens.
- Where the switch's choice is stored (as the app's other remembered choices).
