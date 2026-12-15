# Minimap

## Sub-features

- Locate distant artwork on the active canvas
- Recenter by clicking a mark or drag the viewport box to pan
- Keep layers, export bounds and undo history intact

## How to get to it

At 1280 × 720 press R, choose **Fill Sky** and draw a rectangle from (630, 200) to (830, 350). Press Escape and save a canvas PNG. Click **Minimap** beside the zoom percentage. The overview opens above the zoom controls.

## Driving it

```sh
node --test test/minimap.test.cjs test/viewport.test.cjs test/focus.test.cjs test/board.test.cjs
```

1. Choose Hand with H and drag left until the rectangle is about 2,200 pixels from its starting position. Its mark appears left of the shrinking viewport box. Click the mark. Press V and click the center of the drawing area to select the rectangle.
2. Drag the viewport box 24 pixels right. While holding the pointer down, check that the box moves 24 pixels and the drawing shifts left. Release and zoom in to 125%. The box stays visible. The rectangle’s stored x coordinate stays at 630.
3. Save another canvas PNG. Both files should have identical bytes. Undo once. The rectangle disappears from the drawing, **Canvas objects** and the overview.
4. Insert `test/fixtures/tile.png`. The image appears in the overview. Undo the import and check that the image disappears.

## Gotchas

- Set the canvas background to `#004265` and reload. Reopen the map and save a canvas PNG. Both backgrounds must match the chosen color.
- At 701 × 500 with a mouse, select a rectangle and open the map. Check the right inspector and the zoom controls remain usable.
- Open the percentage menu and press Escape. Focus returns to the percentage button and the map stays open. Repeat with **Main menu**. A second Escape closes the map and releases its toggle.
- At 390 × 844 expect inline zoom controls and no map toggle. At desktop width a distant layer with 0% opacity must leave the viewport box at its normal size. See [Return to content](return-to-content.md).
