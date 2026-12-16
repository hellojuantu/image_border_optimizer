# Shapes and lines

## Sub-features

Rectangle, Ellipse, Diamond and Line support constrained drawing, immediate selection and repeated drawing with **Lock tool**.

## How to get to it

Start on a blank canvas at 100% zoom with focus outside the property fields. In **Drawing tools** choose Rectangle (R), Ellipse (O), Diamond (D) or Line (L).

## Driving it

1. Press R and click without dragging. Start a drag and press Escape before release. The canvas stays empty and Undo stays disabled. Press R again and drag from (340, 170) to (480, 250). Select activates and the rectangle is selected.
2. Drag the center 30 pixels right and 45 down. The rectangle moves intact to (370, 215). Delete it and repeat with O, D and L. For Line, grab the middle of the shaft and check that both ends move together.
3. Select each tool before holding Shift. Shift-drag a rectangle 120 pixels right and 60 down. Expect a 120 × 120 square. Repeat with Ellipse for a circle and Diamond for equal diagonals. Shift-drag a line from (320, 310) to (490, 325). It stays horizontal at y = 310.
4. Press Q, then R. Draw two rectangles, starting the second at the first one's lower right corner. Both shapes remain unselected and Rectangle stays active. Press Q again and select the first rectangle. Its original size should be unchanged.
5. Drag a rectangle 200 pixels right and 60 down, pause and press Shift without moving. The preview and final shape should be a 200 × 200 square. Repeat with a horizontal drag and tap Shift before release.
6. At 800% zoom draw a horizontal arrow and a solid line from left to right with 4 px strokes. Deselect and click 11 screen pixels left of each start. Both round ends should respond. At 18 screen pixels neither should respond. Repeat with dashed and dotted lines.
7. At 100% draw a rectangle, ellipse and diamond 8, 6 and 4 units tall. Set a 4 px stroke, **Fill Sky** and a transparent stroke color. Check that all three keep their sky fill on the canvas and in the transparent SVG preview.

```sh
node --test test/tool_lifecycle.test.cjs test/drawing.test.cjs test/shift_recompute.test.cjs test/visible_ink.test.cjs test/line_caps.test.cjs test/welcome.test.cjs
node --test .agents/skills/verify-inktack/geometry.test.cjs
```

## Gotchas

For [fast drags](../SKILL.md#fast-mouse-drags), compare the held preview against geometry in the downloaded board. Include a pass through the starting axis before release.
