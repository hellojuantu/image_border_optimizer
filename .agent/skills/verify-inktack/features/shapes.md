# Shapes and lines

## Sub-features

Rectangle, Ellipse, Diamond and Line support constrained drawing, immediate selection and repeated drawing with **Lock tool**.

## How to get to it

Start on a blank canvas at 100% zoom with focus outside the property fields. In **Drawing tools** choose Rectangle (R), Ellipse (O), Diamond (D) or Line (L).

## Driving it

1. Press R and click without dragging. Start a drag and press Escape before release. Layers stays empty and Undo stays disabled. Press R again and drag from (340, 170) to (480, 250). Select activates and the rectangle is selected.
2. Drag the center 30 pixels right and 45 down. The rectangle moves intact to (370, 215). Delete it and repeat with O, D and L. For Line, grab the middle of the shaft and check that both ends move together.
3. Select each tool before holding Shift. Shift-drag a rectangle 120 pixels right and 60 down. Expect a 120 × 120 square. Repeat with Ellipse for a circle and Diamond for equal diagonals. Shift-drag a line from (320, 310) to (490, 325). It stays horizontal at y = 310.
4. Press Q, then R. Draw two rectangles, starting the second at the first one's lower right corner. Both shapes remain unselected and Rectangle stays active. Press Q again and select the first rectangle. Its original size should be unchanged.

```sh
node --test test/tool_lifecycle.test.cjs test/drawing.test.cjs test/welcome.test.cjs
node --test .agent/skills/verify-inktack/geometry.test.cjs
```

## Gotchas

Use the [fast drag commands](../SKILL.md#fast-mouse-drags) to check the final coordinates. A release can extend a drag or finish one without any moves. To shrink a visible shape, move back while holding the button. A backward jump only on mouse release should keep the preview. The pen still records the final sample. In the intercepted mouse release test, both up events are blocked. Chrome reports capture loss with no buttons held. The rectangle should remain selected and one Undo should remove it.

A click with Rectangle leaves it active. Pointer cancellation also leaves the tool ready for another drag. Q controls tool reuse. A locked tool still creates editable layers. Line and [Arrow](connectors.md) share 15° Shift increments, but only Arrow binds to shapes.
