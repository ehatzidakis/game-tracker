# Search opens from a button (Calendar and Library)

**Why:** the owner wants the space the always-open search field takes back on the Calendar and the Library. Search should still be one tap away.

**What the person sees**
- The search field under the title is gone until it's asked for.
- The toolbar row gets a round magnifier button, the size and colours of the ones beside it. It is first in the group on the right: before Now playing on the Calendar, before the sort pill on the Library.
- Tapping it slides a row open under the title, about 0.25 s, with the field as before and the keyboard up. The rows below move down smoothly. The button is blue while the row is open.
- Tapping the button again closes the row and clears any search, so the full list returns.
- Leaving the field while it's empty closes the row. A typed search keeps the row open.
- Coming back to the Calendar or Library with a search still typed shows the row open, with the search in it.
- With Reduce Motion on, the row appears and goes without sliding.
- The Game art page keeps its always-open field.

**Approaches**
1. **Chosen: the field collapses itself.** `SearchField` gets a collapsible mode that holds the open state, the slide (grid rows 0fr→1fr) and the open, close and focus logic. The pages add only the button.
2. Each page holds its own open signal and animation wrapper. That repeats the logic in two pages.
3. A new search-bar component replacing `SearchField` on those pages. That's more surface for the same result.

**Rules**
- Shown when opened or when there is a search. Closed it is `inert`, so it can't be focused or read.
- Opening must focus the field inside the tap itself, or iOS won't raise the keyboard. So `inert` is lifted and focus called in the click handler.
- The button keeps the field's focus on pointerdown, like the field's clear button. Without that, the field's blur would close the row before the tap reopens it.
- The button has `aria-expanded` and `aria-controls`, and the label "Search".
- The pinned top already follows its own height (ResizeObserver), so the list follows the slide.
- The 8px gap above the field is inside the collapsing part, so a closed row leaves no gap.

**Left to the builder:** the exact timing and easing, within iOS norms (about 250 ms, ease-out).
