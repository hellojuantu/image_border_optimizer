# Shapes and lines

## Sub-features

Rectangle, Ellipse, Diamond and Line support constrained drawing, immediate selection and repeated drawing with **Lock tool**.

## How to get to it

Start on a blank canvas at 100% zoom with focus outside the property fields. In **Drawing tools** choose Rectangle (R), Ellipse (O), Diamond (D) or Line (L).

## Driving it

1. Press R and click without dragging. Start a drag and press Escape before release. Layers stays empty and Undo stays disabled. Press R again and drag from (340, 170) to (480, 250). Select activates and the Rectangle row is selected.
2. Drag the center 30 pixels right and 45 down. The rectangle moves intact to (370, 215). Delete it and repeat with O, D and L. For Line, grab the middle of the shaft and check that both ends move together.
3. Select each tool before holding Shift. Shift-drag a rectangle 120 pixels right and 60 down. Expect a 120 × 120 square. Repeat with Ellipse for a circle and Diamond for equal diagonals. Shift-drag a line from (320, 310) to (490, 325). It stays horizontal at y = 310.
4. Press Q, then R. Draw two rectangles, starting the second at the first one's lower right corner. Both rows remain unselected and Rectangle stays active. Press Q again and select the first rectangle. Its original size should be unchanged.
5. On a fresh board, pick Rectangle in the toolbar. Press at (340, 200) and release at (530, 355) in one fast motion. Expect one selected 190 × 155 rectangle, even if Chrome sent no intermediate move. Undo once to return to the empty board. Repeat with Diamond, Ellipse, Arrow and Line. Both endpoints of a line or arrow should match the press and release. Pen should reach the same endpoint and stay active.

```sh
node --test test/tool_lifecycle.test.cjs test/drawing.test.cjs
node --test .agent/skills/verify-inktack/geometry.test.cjs
```

## Gotchas

A click with Rectangle leaves it active. Pointer cancellation also leaves the tool ready for another drag. Q controls tool reuse. A locked tool still creates editable layers. Line and [Arrow](connectors.md) share 15° Shift increments, but only Arrow binds to shapes.

The fast drag test uses Chrome's input protocol to release beyond the last move. A normal stepped drag sends a move at the destination and can hide a truncated shape. The preview test intercepts pointerup at the window, lets mouseup through and checks the saved rectangle after reload.

Drag a box diagonally, then back to the starting horizontal or vertical axis. The last nonempty preview should survive release. Release Shift without moving a constrained line and check that its angle stays put. When a mouse release loses capture over Properties, measure the endpoint relative to the canvas.
