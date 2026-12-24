# Sale cart (Wishlist, On sale)

**Approved by the owner 2026-12-24.**

**Why (our reading, the owner hasn't corrected it):** during a big sale many Wishlist games are on sale at once. The owner wants to pick a few and see what they'd cost together before opening the PS Store.

**Asked for by the owner:** select games, see a virtual cart with the total, only while On sale is on. Option A below was picked by the owner. Everything else here is our proposal.

**Not goals:** filling the PS Store's own cart, budgets, sharing, games that aren't on sale.

## What the person sees

**Select button.** With On sale on, a round button with a check icon takes the hourglass's place in the toolbar (the hourglass is hidden then), so the row is no wider than today. Blue while selecting. Tap it again to finish.

**Selecting.** Each cover gets the setup screen's mark, top right: an empty white ring, or a blue check and blue outline once picked. A tap picks or unpicks the game and doesn't open it. The DLC and copy badge in that corner hides while selecting. Sorting and four a row work as usual.

**The bar.** Floats just above the tab bar, in the same frosted glass:

    ╭──────────────────────────────╮
    │ 2 games · €44.98     Cart  › │
    │ You save €65.00              │
    ╰──────────────────────────────╯

- While selecting with nothing picked, it says "Tap games to add them up".
- After selecting it stays while the cart has games, and hides when the cart is empty.
- It shows only on the Wishlist with On sale on, and not while searching.
- Tapping it opens the cart.

**The cart.** A sheet from the bottom:

    Cart                          Clear
    ▢ Dying Light     €8.99  €49.99   ✕
      Until 2 Jan
    ▢ Stalker 2      €35.99  €59.99   ✕
      Deluxe Edition · Until 9 Jan
    ───────────────────────────────────
    Full price                  €109.98
    You save                    −€65.00
    Total                        €44.98

- Later the same day, at the owner's request: a cart icon stands in for the word "Cart" in the bar and the sheet's title, and each row shows its sale percentage beside the struck full price. "You save" shows the whole cart's percentage (the saving over the full price) before the amount.
- The sale that ends soonest is first; games with no end date are last.
- A PS Plus price has the PS Plus mark.
- The row names the edition the price is for ("Deluxe Edition"), as the game page's edition list does, when the game has more than one edition for sale. Nothing is added when that name is just the game's own. (Asked for by the owner, 2026-12-24.)
- Tapping a game closes the sheet and opens its page, which has the store button. ✕ removes it.
- Clear empties the cart at once. Emptying it either way closes the sheet.

## Rules

- **Prices:** the ones on the covers, so PS Plus prices count exactly when they do there. Amounts are added in cents. The bar and cart follow the sale check as it corrects prices.
- **Kept:** picks are remembered on this phone, per account. Turning On sale off, changing tab or closing the app keeps them, but ends selecting.
- **Dropped:** a pick is forgotten when the store check says the game is no longer on sale, or when it leaves the Wishlist. It is not forgotten because prices are still loading, a check failed or the store's page couldn't be read: it just isn't counted until there is a price.
- **Room:** the page scrolls far enough for its last row to clear the bar, and toasts appear above the bar.
- **Accessibility:** covers are pressed/unpressed buttons while selecting, the total is announced as it changes, targets are at least 44px in the bar and sheet, and Reduce Motion skips the slides.

**Known limits:** the covers and the bar still don't name the edition; only the cart does. A game the store stops selling stays as a hidden pick, not counted, until Clear or until it leaves the Wishlist.

## Approaches

**The look**
1. **Picked by the owner: A, a select mode** like iPhone Photos. Big targets and a pattern the app already has; while selecting, a tap doesn't open the game.
2. B, a + on every cover. One tap quicker, but clutters covers and is tiny at four a row.
3. C, a checklist in place of the covers. Best for comparing prices, but loses the art.

**The build (our call)**
1. **Chosen: a small cart service, with the bar in the app frame** beside the tab bar. The Library hands it the current sales. Bars placed there sit correctly on iOS, and toasts can make room for it.
2. Bar inside the Library page. Less wiring, but iOS home-screen apps misplace bars pinned from a scrolling page (the reason the tab bar is in the frame).
3. Cart saved to the account, shared between devices. More to build and sync for a short-lived list.

## Left to the builder

Exact icon, spacing and timing within DESIGN.md; tests for the totals, order, keeping and dropping. DESIGN.md and PLAN.md are updated with the work. Whether it gets a What's new entry is asked before pushing, since that notifies everyone.
