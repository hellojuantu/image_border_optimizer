# Snapping to object guides

## Sub-features

Align edges, centers and line or arrow endpoints while moving a selection. Each axis uses the nearest eligible target.

## How to get to it

On a blank canvas at 100% zoom draw an arrow from (550, 150) to (800, 250). Draw a rectangle from (350, 370) to (480, 460). With Select (V), grab its center at (415, 415). Hold Ctrl or Cmd on macOS during the move.

## Driving it

1. Move to (415, 304). The top edge is 9 screen pixels below the arrow tip and moves freely. Move up one pixel to (415, 303). At 8 pixels the top snaps to y = 250 and a pink guide reaches the tip.
2. Keep the pointer still. Release the modifier and check that the guide disappears and the top returns to y = 258. Press it again to restore the guide. Release the pointer first. The guide clears and the top stays at y = 250. Undo restores y = 370.
3. Repeat the snapped drag and press Escape before releasing. The rectangle returns to y = 370 and the guide clears. Undo now removes the rectangle. Repeat the boundary check in dark mode and look for a lighter pink guide.
4. On a fresh canvas group rectangles at (320, 300) and (460, 405), each 60 × 50. Add a target rectangle from (700, 110) to (850, 200). Ctrl-drag the first member by its top edge from (350, 300) to (524, 204). The group's right edge snaps to x = 700 and its top to y = 200. Ungroup and check that the members still differ by 140 horizontally and 105 vertically.

```sh
node --test test/smart_guides.test.cjs test/guide_drag.test.cjs
```

## Gotchas

Start on the top edge of a selected ellipse. Hold Shift and Ctrl and drag horizontally toward a rectangle 5 units lower at 100% zoom. The ellipse should snap to the vertical guide without moving down.

The threshold stays at 8 screen pixels. At 50%, 100%, 200% and 400% zoom this spans 16, 8, 4 and 2 canvas units respectively. Drag a free arrow by its shaft toward a box to check the reverse direction. Guides meet real endpoints. Dragging an endpoint with Ctrl suppresses [binding](connectors.md).
