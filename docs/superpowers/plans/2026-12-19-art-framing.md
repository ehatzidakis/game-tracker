# Framing a game's artwork and background — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a person move and zoom (from filling the frame up to 3×) their picked card artwork and their game-page background, from Edit my data. The framing shows everywhere that art shows.

**Architecture:**

- A framing `{ id, x, y, zoom }` is stored on the tracked game (`artworkFrame`, `backgroundFrame`). It applies only while `id` is the image shown.
- It is drawn with CSS only (`object-position`, `transform: scale`, `transform-origin`) on the existing cover-fitted images.
- Pure math lives in `src/app/core/art-frame.ts`. An editor component, `ArtAdjust`, lives inside the art card of the details sheet.

**Tech Stack:** Angular 22 (zoneless, signals), Tailwind 4, Vitest via the Angular test builder.

**Spec:** docs/superpowers/specs/2026-12-19-art-framing-design.md

## Global Constraints

- Branch `art-framing`; never commit to master; never push.
- `ArtFrame = { id: string; x: number; y: number; zoom: number }`. `x` and `y` are clamped to 0–1 and `zoom` to 1–3 (`ZOOM_MAX = 3`), both when drawn and when edited. No zooming out below 1 (no bars, no blurred fill).
- A framing applies only when `frame.id` equals the image id being drawn (`frameFor`). Missing or mismatched means centred and unzoomed, exactly as today.
- CSS for a framing: `object-position: X% Y%; transform: scale(Z); transform-origin: X% Y%`, with X = x·100 and Y = y·100. No framing: no style at all.
- Sharper sizes when zoomed:
  - card artwork one size up when zoom > 1.5: `screenshot_huge` (else today's `screenshot_big`), or `screenshot_big` at list size (else `screenshot_med`); not `1080p`, because the screenshot sizes keep the 16:9 crop the editor shows;
  - IGDB cover one size up when zoom > 1.5: `720p` (else `cover_big`), or `cover_big` at list size (else `cover_small`);
  - banner `screenshot_huge` when zoom > 1.25 (else `screenshot_big`); not `1080p`, which keeps the image's own shape, while `screenshot_huge` keeps the 16:9 crop the editor shows.
- Mobile only: no sideways scroll, no page zoom. Only the editor's frame takes `touch-action: none`.
- No new Vercel function file. Fields are saved through `library.edit` (`GameEdits`).
- Tests:
  - one spec: `npx ng test --watch=false --include <spec>`;
  - full suite: `npx ng test --watch=false`;
  - API types: `npx tsc --noEmit -p tsconfig.api.json`;
  - build: `npx ng build` (an initial-budget warning, 27.3 kB over, predates this plan).
- Prettier: `npx prettier --check --end-of-line auto <touched files>`. UTF-8: `iconv -f UTF-8 -t UTF-8 <file> >/dev/null`.
- Windows: edit with the Edit tool. Specs need TS4111 bracket access. Never read `.env`.
- Keep PLAN.md's Log. Never compact DESIGN.md. No What's new entry in this plan (asked at merge).

## Review Focus

1. **A framing saved for one image, after the pick changes or IGDB drops that image:** never applied to the new image. Tests: Task 1 `frameFor`; Task 2 the cover test with a mismatched id.
2. **Dragging in the editor before the image has loaded (natural size unknown):** nothing moves, nothing jumps, nothing becomes NaN. The slider still zooms. Test: Task 1 `panFrame` with `image: null`.
3. **A 3:4 or square image in a 3:4 frame at zoom 1 (no overflow on an axis):** a drag along that axis does nothing, with no divide-by-zero. Test: Task 1 `panFrame` zero overflow.
4. **A two-finger pinch inside the sheet on iPhone:** zooms the image, clamped to 1–3. The page neither zooms nor scrolls (`touch-action: none` on the frame only). Test: Task 3 pinch and frame style.
5. **A stored framing with out-of-range values (hand-edited, or a future format):** clamped when drawn. Test: Task 1 `frameStyle` clamps.

---

### Task 1: The framing model and its math

**Files:**

- Modify: `api/_lib/models.ts` (the `ArtFrame` type, `frameFor`, two `TrackedGame` fields, and `cardArt` returning `frame`)
- Modify: `src/app/core/library.service.ts` (`GameEdits` gains `artworkFrame` and `backgroundFrame`)
- Create: `src/app/core/art-frame.ts`
- Test: `src/app/core/art-frame.spec.ts`

**Interfaces:**

- Produces, in `api/_lib/models.ts`:
  - `export interface ArtFrame { id: string; x: number; y: number; zoom: number }`
  - `export function frameFor(frame: ArtFrame | null | undefined, id: string | null | undefined): ArtFrame | null`
  - `TrackedGame.artworkFrame?: ArtFrame | null`
  - `TrackedGame.backgroundFrame?: ArtFrame | null`
  - `cardArt(game: Pick<TrackedGame, 'coverId' | 'artworkId' | 'artworkFrame'>): { id: string | null; artwork: boolean; frame: ArtFrame | null }`, where `frame = frameFor(game.artworkFrame, id)`.
- Produces, in `src/app/core/art-frame.ts`:
  - `export const ZOOM_MAX = 3;`
  - `export function frameStyle(frame: ArtFrame | null): Record<string, string> | null`
  - `export function panFrame(frame: ArtFrame, dx: number, dy: number, box: { w: number; h: number }, image: { w: number; h: number } | null): ArtFrame`
  - `export function zoomFrame(frame: ArtFrame, zoom: number): ArtFrame`
  - `export function newFrame(id: string): ArtFrame` (returns `{ id, x: 0.5, y: 0.5, zoom: 1 }`)

- [ ] **Step 1: Write the failing tests** in `src/app/core/art-frame.spec.ts`:

```ts
import { cardArt, frameFor, type ArtFrame } from '../../../api/_lib/models.js';
import { frameStyle, newFrame, panFrame, zoomFrame } from './art-frame';

const f = (over: Partial<ArtFrame> = {}): ArtFrame => ({
  id: 'a1',
  x: 0.5,
  y: 0.5,
  zoom: 1,
  ...over,
});
const card = { w: 300, h: 400 };
const wide = { w: 1920, h: 1080 };

describe('frameFor', () => {
  it('applies a framing only to its own image', () => {
    expect(frameFor(f(), 'a1')).toEqual(f());
    expect(frameFor(f(), 'a2')).toBeNull();
    expect(frameFor(null, 'a1')).toBeNull();
    expect(frameFor(f(), null)).toBeNull();
  });
});

describe('cardArt', () => {
  it('carries the framing of the art shown, and drops one for another image', () => {
    const game = { coverId: 'c1', artworkId: 'a1', artworkFrame: f({ zoom: 2 }) };
    expect(cardArt(game)).toEqual({ id: 'a1', artwork: true, frame: f({ zoom: 2 }) });
    expect(cardArt({ ...game, artworkId: 'a2' }).frame).toBeNull();
    expect(
      cardArt({ coverId: 'c1', artworkId: null, artworkFrame: f({ id: 'c1' }) }).frame,
    ).toEqual(f({ id: 'c1' }));
  });
});

describe('frameStyle', () => {
  it('positions and zooms about the same point', () => {
    expect(frameStyle(f({ x: 0.3, y: 0.5, zoom: 1.5 }))).toEqual({
      'object-position': '30% 50%',
      transform: 'scale(1.5)',
      'transform-origin': '30% 50%',
    });
  });
  it('is nothing without a framing', () => {
    expect(frameStyle(null)).toBeNull();
  });
  it('clamps values out of range', () => {
    expect(frameStyle(f({ x: -1, y: 2, zoom: 9 }))).toEqual({
      'object-position': '0% 100%',
      transform: 'scale(3)',
      'transform-origin': '0% 100%',
    });
  });
});

describe('panFrame', () => {
  it('moves a wide image sideways by the drag over its overflow', () => {
    // Cover-fitted, 1920×1080 in 300×400 is 711.1 wide: 411.1px over at zoom 1.
    const moved = panFrame(f(), -41.111, 50, card, wide);
    expect(moved.x).toBeCloseTo(0.6, 3);
    expect(moved.y).toBe(0.5); // no vertical overflow at zoom 1
  });
  it('moves both ways once zoomed', () => {
    // At zoom 2: 1422.2 wide (1122.2 over), 800 tall (400 over).
    const moved = panFrame(f({ zoom: 2 }), 0, -40, card, wide);
    expect(moved.y).toBeCloseTo(0.6, 3);
  });
  it('stops at the edges', () => {
    expect(panFrame(f(), 10_000, 0, card, wide).x).toBe(0);
    expect(panFrame(f(), -10_000, 0, card, wide).x).toBe(1);
  });
  it('does nothing before the image has loaded, or along an axis with no overflow', () => {
    expect(panFrame(f(), -40, -40, card, null)).toEqual(f());
    expect(panFrame(f(), -40, 0, card, { w: 300, h: 400 })).toEqual(f());
  });
});

describe('zoomFrame and newFrame', () => {
  it('clamps zoom to 1–3 and starts centred', () => {
    expect(zoomFrame(f(), 2.5).zoom).toBe(2.5);
    expect(zoomFrame(f(), 0.4).zoom).toBe(1);
    expect(zoomFrame(f(), 7).zoom).toBe(3);
    expect(newFrame('s1')).toEqual({ id: 's1', x: 0.5, y: 0.5, zoom: 1 });
  });
});
```

- [ ] **Step 2: Run it to watch it fail**

Run: `npx ng test --watch=false --include src/app/core/art-frame.spec.ts`
Expected: FAIL (the module and its exports don't exist yet).

- [ ] **Step 3: Implement**
  - `ArtFrame` and `frameFor` go in models.ts, beside `cardArt`.
  - Add the two `TrackedGame` fields, each with a doc comment: "yours: the daily job and the sync never write it".
  - `cardArt` adds `frame`.
  - Add both fields to `GameEdits`.
  - Write `art-frame.ts`.
  - Pan math, from the spec:
    - `s = max(box.w / image.w, box.h / image.h)`;
    - `overX = zoom · image.w · s − box.w` and `overY = zoom · image.h · s − box.h`;
    - `x' = clamp(x − dx / overX)` only when `overX > 0`, and the same for y.
  - Callers that read `cardArt(...)` and type it as `{ id; artwork }` must still compile: an extra field is fine. Fix any that spell the type out (playstation.ts `coverOf` gains `frame: ArtFrame | null`, null on its IGDB branch).

- [ ] **Step 4: Run it to see it pass**, then the full suite and `npx tsc --noEmit -p tsconfig.api.json`.
      Expected: all green.

- [ ] **Step 5: Commit**: `git commit -m "Art framing: the model and its math"`.

### Task 2: Show the framing wherever the art shows

**Files:**

- Modify: `src/app/shared/cover.ts` (a `frame` input that applies only when `frame.id === coverId`, plus the sharper size)
- Modify: `src/app/shared/card-grid.ts` (`GridCard.frame?: ArtFrame | null`; `gameMarks` passes `art.frame`; the grid passes `[frame]` to `app-cover`)
- Modify: the `[frame]` pass-through at every `cardArt` call site:
  - `src/app/pages/art/art.ts`
  - `src/app/pages/calendar/calendar.html` (2)
  - `src/app/pages/calendar/now-playing.ts`
  - `src/app/pages/library/library.html`
  - `src/app/pages/playstation/playstation.ts`
  - `src/app/pages/trophies/trophies.ts`
- Modify: `src/app/pages/game/game.ts` and `game.html`:
  - the header cover carries `frameFor(t.artworkFrame, id)` for whichever art it shows;
  - the banner `img` gets `frameStyle(frameFor(t.backgroundFrame, heroId))` and `screenshot_huge` past zoom 1.25.
- Test: `src/app/shared/cover.spec.ts`, `src/app/shared/card-grid.spec.ts`, `src/app/pages/game/game.spec.ts`

**Interfaces:**

- Consumes from Task 1: `ArtFrame`, `frameFor`, `frameStyle`, and `cardArt(...).frame`.
- Produces:
  - `Cover` input `frame = input<ArtFrame | null>(null)`;
  - `GridCard.frame?: ArtFrame | null`;
  - in game.ts, a computed `hero` returning `{ url: string; style: Record<string, string> | null } | null`, which replaces `heroUrl`. The page's background id is unchanged: the pick, else the first screenshot, else the first artwork.

- [ ] **Step 1: Write the failing tests**

`cover.spec.ts` (exists; add to it, with its own render helper). The tests:

- "draws its own framing": coverId `a1`, artwork true, frame `{id:'a1',x:0.3,y:0.5,zoom:2}`.
  - The img's `style.transform` is `scale(2)`, `style.objectPosition` is `30% 50%`, and `style.transformOrigin` is `30% 50%`.
  - The src contains `t_screenshot_huge`.
- "ignores a framing for another image": frame id `a2`. No transform, and the src contains `t_screenshot_big`.
- "loads a zoomed IGDB cover at 720p": artwork false, frame `{id:'c1',…,zoom:1.6}`. The src contains `t_720p`.

`card-grid.spec.ts`, in `describe('gameMarks')`:

- "passes the framing of your picked artwork": a game with `artworkId: 'a1'` and `artworkFrame: {id:'a1',x:0.2,y:0.5,zoom:1.4}` gives `gameMarks(g).frame` equal to that frame.

`game.spec.ts`, in `describe('the page background')`:

- "frames the background with your framing, sharper when zoomed": `tracked({ backgroundFrame: { id: 'sc1', x: 0.25, y: 0.5, zoom: 2 } })` with the `shots` details.
  - The `.hero-art img` src contains `t_screenshot_huge/sc1.jpg`.
  - Its `style.transform` is `scale(2)`.
- "drops a framing for another screenshot": `backgroundId: 'sc2'` with a framing for `sc1`. No transform, and the src contains `t_screenshot_big/sc2.jpg`.
- "frames the header cover with your artwork framing": `tracked({ artworkId: 'a1', artworkFrame: {id:'a1',x:0.5,y:0.5,zoom:1.5} })`. The header's `app-cover img` `style.transform` is `scale(1.5)`.

- [ ] **Step 2: Run the three specs to watch them fail**
      Run: `npx ng test --watch=false --include src/app/shared/cover.spec.ts --include src/app/shared/card-grid.spec.ts --include src/app/pages/game/game.spec.ts`
      Expected: the new tests FAIL (no `frame` input, no style).

- [ ] **Step 3: Implement**
  - Cover: `[style]="style()"` on its `img`, where `style = computed(() => frameStyle(frameFor(this.frame(), this.coverId())))`. `src` takes the sharper size by the thresholds in Global Constraints.
  - Pass `[frame]="art.frame"` (and `listArt.frame`, `tr.cover.frame`, `coverOf(game).frame`, `card.frame`) at each call site.
  - game.ts: replace `heroUrl` with `hero`, and update `game.html` to `@if (hero(); as h) { <img [src]="h.url" [style]="h.style" …> }`. The swipe preload keeps its plain URL (no framing needed to warm the cache), using the same size rule.

- [ ] **Step 4: Run the specs to see them pass**, then the full suite and `npx ng build`.
      Expected: all green; the budget warning unchanged within a few hundred bytes.

- [ ] **Step 5: Commit**: `git commit -m "Art framing: shown on cards, covers and the game's banner"`.

### Task 3: The Adjust editor in Edit my data

**Files:**

- Create: `src/app/shared/art-adjust.ts` (the editor) and `src/app/shared/art-adjust.spec.ts`
- Modify: `src/app/shared/details-sheet.ts` (an Adjust button under each grid, the editor in place of the grid, the frame state, and the result fields)
- Modify: `src/app/pages/game/game.ts` (pass the saved framings in `extras`)
- Test: `src/app/shared/details-sheet.spec.ts`, `src/app/pages/game/game.spec.ts`
- Docs: `DESIGN.md` (extend **Card artwork** and **Game background** in place) and a `PLAN.md` Log line

**Interfaces:**

- Consumes: Task 1's `newFrame`, `panFrame`, `zoomFrame`, `frameStyle`, `frameFor`, `ZOOM_MAX`.
- Produces:
  - `ArtAdjust` (selector `app-art-adjust`), with:
    - inputs `src: string`, `imageId: string`, `aspect: number` (frame width ÷ height) and `frame: ArtFrame | null`;
    - outputs `frameChange: ArtFrame | null` and `done: void`.
  - `EditExtras.artworks.frame: ArtFrame | null`
  - `EditExtras.backgrounds.frame: ArtFrame | null`
  - `SheetResult.artworkFrame?: ArtFrame | null`
  - `SheetResult.backgroundFrame?: ArtFrame | null`

**Editor behaviour:**

- The preview is a frame box, `relative overflow-hidden rounded-[6px]`, with an inline `aspect-ratio`, `touch-action: none` and a hairline ring like the cover's. The `img` is `size-full object-cover`, with `[style]` from `frameStyle(frame ?? newFrame(imageId))`.
- The artwork frame is 3:4 at 2/3 of the card's width, centred. The background frame is full width, with aspect `window.innerWidth / 300`.
- On the img's `load`, store `{ w: naturalWidth, h: naturalHeight }`.
- Pointer events on the box:
  - With one pointer, each move calls `panFrame` with that move's dx/dy and the box's `getBoundingClientRect()` size.
  - With two pointers, `zoom = startZoom × distance ÷ startDistance` through `zoomFrame`.
  - Pointer capture is taken on pointerdown.
- Below the box:
  - a range input, `aria-label="Zoom"`, min 1, max 3, step 0.01, whose `input` event calls `zoomFrame`;
  - **Reset**, which emits `null`;
  - **Done**, which emits `done`.
- Every change emits `frameChange`. A frame that is back at exactly `x 0.5, y 0.5, zoom 1` is emitted as `null`, so an unchanged framing saves nothing.

**Sheet behaviour:**

- There is an **Adjust** button under each grid (Tint Blue text): "Adjust artwork" for the shown pick (`artworkNow() ?? art.cover`), and "Adjust background" for `backgroundNow()`. It is shown only when that id exists.
- Tapping it shows the editor in place of the grid; Done returns to the grid.
- Frame state: `artworkFrameEdit` and `backgroundFrameEdit` are `signal<ArtFrame | null | undefined>(undefined)`, reset on opening.
- The framing shown is `frameFor(edit !== undefined ? edit : extras.frame, currentId)`, so picking another image drops it.
- On Save, include `artworkFrame` or `backgroundFrame` only when its edit is not `undefined` and differs from `frameFor(extras.frame, currentId)` (compare as JSON). The value is the shown framing, which is `null` after Reset.

- [ ] **Step 1: Write the failing tests**

`art-adjust.spec.ts`. Render with TestBed and `setInput`. Helpers:

- define `naturalWidth` 1920 and `naturalHeight` 1080 on the img with `Object.defineProperty`, then dispatch `load`;
- stub the box's `getBoundingClientRect` to `{ width: 300, height: 400 }`.

The tests:

- "drags the image sideways": pointerdown at (100,100) with pointerId 1, then pointermove to (58.889,100). The last `frameChange` has `x` close to 0.6.
- "pinches to zoom, up to 3×": pointers 1 and 2 go down 100px apart, then pointer 2 moves to 200px apart. The last emit has `zoom` 2. Moving it to 1000px apart gives `zoom` 3.
- "zooms with the slider, and Reset emits null": set the range's value to `'2'` and dispatch `input`; the last emit has `zoom` 2. Click Reset; the last emit is `null`.
- "takes the whole gesture inside its frame": the box's `style.touchAction` is `'none'`.

`details-sheet.spec.ts`, a new `describe('framing the art')` reusing `both()` from the background tests, extended so both `extras` entries carry `frame`:

- "adjusts the picked artwork and saves its framing": open `both(null)` with `artworks.current: 'a1'`.
  - Click "Adjust artwork"; `app-art-adjust` is shown and the grid is not.
  - Set the Zoom range to `'2'` and dispatch `input`. Click Done; the grid is back.
  - Save: the result's `artworkFrame` equals `{ id: 'a1', x: 0.5, y: 0.5, zoom: 2 }`.
- "frames the first screenshot when no background is picked": click the Background tab, then "Adjust background". Zoom to 2 and save: `backgroundFrame.id` is `'s1'`.
- "Reset removes a saved framing": `artworks.frame` is `{ id: 'a1', x: 0.2, y: 0.5, zoom: 2 }` with current `'a1'`. Click Adjust, then Reset, then Done, then save: `artworkFrame` is `null`.
- "saves no framing when untouched, and drops it with another pick": open, then save; the result has no `artworkFrame` property. Then reopen with a saved framing for `'a1'`, pick `'a2'`, and click Adjust: the Zoom range value is `'1'`.

`game.spec.ts`:

- "offers your framings in Edit my data": `tracked({ backgroundId: 'sc2', backgroundFrame: F2, artworkFrame: F1 })`. Open the pencil. `extras.backgrounds.frame` equals F2 and `extras.artworks.frame` equals F1.
- The existing "offers the screenshots…" assertion changes to include `frame: null`.

- [ ] **Step 2: Run the specs to watch them fail**
      Run: `npx ng test --watch=false --include src/app/shared/art-adjust.spec.ts --include src/app/shared/details-sheet.spec.ts --include src/app/pages/game/game.spec.ts`
      Expected: FAIL (no editor, no Adjust buttons, no frames in extras).

- [ ] **Step 3: Implement** the editor and the sheet wiring as described above. game.ts passes `frame: t.artworkFrame ?? null` and `frame: t.backgroundFrame ?? null`. The sheet's result already flows into `library.edit` through `...edits`.

- [ ] **Step 4: Run the specs to see them pass**, then:
  - the full suite;
  - `npx tsc --noEmit -p tsconfig.api.json`;
  - `npx ng build`;
  - Prettier and iconv on the touched files.

- [ ] **Step 5: Docs.**
  - DESIGN.md: under **Card artwork** and **Game background**, add the Adjust button, the editor (frame shapes, drag, pinch, slider, Reset, Done, 1–3×, edges held) and where the framing shows. Edit in place and never compact.
  - PLAN.md Log: a dated line with the test count, "No What's new entry yet."

- [ ] **Step 6: Commit**: `git commit -m "Edit my data: adjust the artwork's and background's framing"`.

## Closing checks

- Restart nothing: no api runtime change (types only). The phone picks up the client from the running dev server.
- Ask the owner to check on the phone: GTA VI's wide key art adjusted on its card, and a banner adjusted.
