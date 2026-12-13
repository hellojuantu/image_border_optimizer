# Find, zoom and return to content

```sh
.agent/skills/verify-inktack/check.cjs run navigation
```

## Find on canvas

- Save an empty board. Add text `Review one` and a rectangle labeled `Review two`. Press Ctrl+F and type `review`. Expect **1 of 2**. Drop the saved `.board` onto the drawing while Find is open. The appended empty canvas becomes active and Find closes. Search again for `review`. Expect **No results** and disabled navigation buttons.
- Return to the first canvas. Add an arrow labeled `Review review`. Search again. Expect three matching layers. Enter and Shift+Enter wrap in both directions. Check the selected row and visible label at each step. Group and lock two layers, pan away and find one of their labels. Escape then Delete must leave the locked group intact.
- Try `STRASSE` against `Straße`, `ΚΟΣ` against `ΚΟΣΜΟΣ` and `OFFICE` against `oﬃce`. On the second of two matches, start composing `ni` with a Chinese input method and cancel composition. Both the query and the second selection should survive.
- Press Ctrl+F from the main, zoom and context menus. Each menu closes and focus moves to Find. Repeat from a theme radio after typing a new label. The label should be searchable. With the caret still editing canvas text, Ctrl+F should leave that edit alone.
- In Find, Ctrl+S downloads a board and preserves the query. Tab to **Previous match**. Cut and paste must leave the layers intact. Ctrl+Shift+E opens **Selection**. Check the actual label in the preview, then press Escape and check canvas focus. If a pending paste completes during Find, expect the old search to close. See [Import](import.md).

## Browser magnification

Use page magnification for these checks. Keep the editor zoom at 100% before searching.

- At 1280 × 720 and 2×, then 390 × 720 and 3×, find a short word such as `hello`. Read the count and operate Previous, Next and Close. Every control must fit inside the visible screen. At 701 × 600 and 1×, the canvas row’s **Export canvas** button must still accept a click.
- With the word selected at 3×, rotate from 320 × 540 to 540 × 320. Check every letter below the search bar. At 720 × 390, exit with Escape, then repeat by tabbing past Close. The sidebar must leave the word visible after both exits.

## Canvas zoom and minimap

- Open the percentage menu on a blank board. **Zoom to selection** is disabled. Zoom in to 125%, then reset with Shift+0. Undo stays disabled. Draw a small rectangle and use Shift+2 to center and enlarge it. Shift+1 fits the drawing. Give two canvases different zoom levels. Switch between them and reload to check that each keeps its own zoom.
- In a fresh board, draw one rectangle and save a canvas PNG. Open **Minimap** on desktop and pan away with Hand. Click the distant mark in the map, then drag the viewport box. The drawing follows and its layer coordinates stay unchanged. Compare PNG exports before and after navigation. A single Undo should remove the rectangle.
- At 701 × 500 with a long canvas list, select the first layer above the map. Open the zoom menu. Escape closes the menu and returns focus to its trigger. A second Escape closes the map. At phone width, expect inline zoom buttons and no map toggle.

## Return to content

- Pan until the last stroke just leaves the screen, zoom into the hollow center of an outline, or hide a small image under the phone crop toolbar. Each blank view should offer **Return to content**. Click once. Visible artwork returns and the button disappears.
- Draw a small rectangle at 100%. Zoom out to 1%, pan 2,000 screen pixels and zoom back in to draw another. Pan halfway back. Even at the 1% limit, one click must reveal at least one rectangle. Set one rectangle to 0% opacity and reload while facing it. Return and Shift+1 must each reveal the visible rectangle. The transparent layer must leave the minimap viewport at its normal size. Set both to 0% and check that the return button stays hidden.
