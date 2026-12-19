# Framing a game's artwork and background

## Why

IGDB's images are mostly much wider than where we show them. A card is 3:4, and GTA VI's artworks are mostly 16:9 (3840×2160): we fill the card from the image's centre, so it shows about the middle 42% of the width. Some picks look blown up or cut off, like a logo in the middle with the characters off to the sides. The game page's banner (full width × 300px) crops screenshots too, less so. The owner wants to frame both by hand: move the image and zoom it.

## What the person sees

- In Edit my data, under the Artwork grid and under the Background grid, an **Adjust** button for the image picked in that tab.
- Adjust replaces the grid with a large preview of that image in its frame: the card's 3:4 for Artwork, the banner's shape for Background (the phone's width : 300). It shows the result live.
  - Drag to move the image.
  - Pinch, or use the zoom slider under the preview, to zoom.
  - **Reset** puts it back to centred and unzoomed. **Done** returns to the grid.
- Zoom runs from 1 to 3. At 1 the image just fills the frame, as today; zooming out further is not possible (the owner's choice: no empty bars, no blurred fill). The image's edge always stays at the frame's edge: you can't move past it.
- The framing is saved with the sheet (Save), like the picks. It shows everywhere the art shows:
  - the card art: Library, Calendar (cards and list), Now playing, the game's page header, Collection, Trophies, PlayStation, and the card grids;
  - the banner across the top of the game's page.
- Picking another image drops the framing: a framing belongs to one image. Adjusting the banner without picking a screenshot frames the first screenshot, the one shown.
- The IGDB cover can be adjusted too, when it is the pick. It is already 3:4, so only zooming changes it.

## How it works

- Stored on your copy of the game, next to the picks: `artworkFrame` and `backgroundFrame`, each `{ id, x, y, zoom }` or missing. `id` is the image the framing belongs to, `x` and `y` run from 0 to 1, and `zoom` from 1 to 3. A framing applies only while its `id` is the image shown, so a changed pick or an IGDB change never misplaces it.
- It is drawn with CSS only, with no image-size lookup: `object-position: x% y%`, `transform: scale(zoom)` and `transform-origin: x% y%` on the cover-fitted image. This zooms about the point it is moved to. 0 and 1 are always the image's edges at any zoom, and the same framing looks the same at every card size.
- In the editor, a drag of `d` pixels moves `x` by `−d ÷ (overflow)`, where the overflow is how far the zoomed, cover-fitted image is wider (or taller) than the frame. It is worked out from the image's natural size, read when it loads.
- Zoomed art loads a larger IGDB size so it stays sharp:
  - card artwork: one screenshot size up past zoom 1.5 (`screenshot_huge`, or `screenshot_big` at list size), not `1080p`: the screenshot sizes keep the 16:9 crop the editor shows;
  - the IGDB cover: one size up past zoom 1.5 (`720p`, or `cover_big` at list size);
  - the banner: `screenshot_huge` past zoom 1.25 (keeps the 16:9 crop the editor shows; `1080p` keeps the image's own shape).

## Not doing

- Zooming out past filling the frame (no bars, no blurred fill).
- Rotating.
- Framing images you haven't picked.
- Different framings per screen.

## Left to the builder

The editor's exact layout within the card, beyond what's above.
