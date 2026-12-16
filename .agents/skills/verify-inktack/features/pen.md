# Pen

## Sub-features

Freehand previews, independent strokes, single dots, stroke resizing and imported ink outside its saved frame.

## How to get to it

On a blank canvas at 100% zoom, turn off **Lock tool**. Choose **Pen** (P), choose **4 px** under **Pen width**. Return focus to the canvas before using shortcuts.

## Driving it

1. Draw from (360, 180) to (440, 260), lift and draw from (360, 260) to (440, 180). The preview should follow the tip through release. Expect two unselected **Pen stroke** objects and an active Pen.
2. Press V. Click (375, 220) in the gap between diagonals. Neither stroke is selected. Click (375, 195) on the first stroke. The first stroke is selected.
3. Drag the lower right handle from (440, 260) to (520, 260). Change **Stroke width** to **1 px** and reload. Select each stroke separately. The first stroke spans 160 pixels at width 1 and the second still spans 80 at width 4.
4. Press P and tap once at (340, 170). Press V and drag the dot 70 pixels right. Only the dot moves. Press E and tap its new position to remove just that dot.

```sh
node --test test/drawing.test.cjs test/canvas_frames.test.cjs test/rotated_hits.test.cjs test/export_svg.test.cjs test/tool_lifecycle.test.cjs
```

## Gotchas

A dot has no corner handles. For imported strokes, the canvas frame and export tests construct strokes with vertices outside the saved box. Pan away and back, then right-click the visible ink. The stroke should be selected, and PNG and SVG should include the whole stroke.
