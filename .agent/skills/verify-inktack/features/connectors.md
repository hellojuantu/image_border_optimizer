# Arrows and connectors

## Sub-features

Arrow routes, shaft styles, arrowheads, labels, endpoint binding and independent copies of connected diagrams.

## How to get to it

At 100% zoom draw two rectangles from (300, 160) to (400, 240) and (700, 160) to (800, 240). Press A for **Arrow**. Drag from (405, 200) to (695, 200), just outside the two facing edges. Select the shaft to change **Route** and stroke style in Properties. Use Cmd for Ctrl on macOS.

## Driving it

1. With **Straight** selected, expect endpoints near (406, 200) and (694, 200). Move one box, resize the other, undo the resize and reload. Both ends should follow the outlines. Repeat diagonally between an ellipse and a rotated diamond and check the sloping edge.
2. Drag the tip into blank space and press Escape. Move its box to confirm the binding survived. Reselect the arrow by its shaft, then drag the tip again and release in blank space. The tip now stays put. Drop it back on the box, delete the box and check the tip stays at its last position. Undo and move the restored box to verify rebinding.
3. Hold Ctrl over a box with Arrow active. Its highlight disappears. Draw through both centers with Ctrl held and move both boxes. The arrow stays put. Start a fresh arrow without Ctrl and press Ctrl only at the far box. Only the end being placed detaches. Release Ctrl without moving the pointer and drop to bind again.
4. On a fresh pair press A, choose **Loopback** and drag from center to center. Click the return segment below the boxes at (550, 336). Move the right box 80 pixels down, reload and select the new segment at (550, 416). Switch to **Elbow** and click the vertical bend between the offset boxes. Switch back to **Straight** and check that the bends disappear.
5. Try **Solid**, **Dashed** and **Dotted**. Both arrowhead wings stay solid. On a short elbow they should stop before the bend. Select an 80-pixel horizontal arrow, press Enter, type `Yes` and press Escape. The label sits above the shaft. On a 300-pixel arrow it sits in a gap at the center.
6. Select both boxes and their arrow. Alt-drag the selection down, then move one copied box alone. Only its copied arrow should follow. Reload and move an original box to check the reverse.
7. With fresh boxes draw three **Straight** arrows from x=404 to x=696 at y=170, 200 and 230. Select the middle one. The two endpoint circles should sit outside the shapes with no dashed lines across the labels. Select the upper arrow and drag the inner circle on its dashed guide. The shaft changes direction while the tip stays outside. Start another adjustment, press Escape and release. Check that the previous direction survives a reload.
8. From (375, 180) drag to (725, 220). Both ends stay inside as the boxes move, resize or rotate. Drag one end into empty space. The other end stays pinned. Hold Alt to pin a point on the outline. Compare Shift-dragging the tip with dragging the inner focus handle. Only the tip should snap to 15° steps.

```sh
node --test test/same_target_route.test.cjs test/group_arrow_order.test.cjs test/round_outline.test.cjs
node --test test/arrow_anchors.test.cjs test/diamond_contact.test.cjs test/arrow_route.test.cjs test/connectors.test.cjs test/arrow_modifier.test.cjs test/arrow_gestures.test.cjs test/rotated_bindings.test.cjs test/alt_drag.test.cjs test/arrow_labels.test.cjs test/arrow_label_gap.test.cjs
node --test .agent/skills/verify-inktack/geometry.test.cjs .agent/skills/verify-inktack/label-position.test.cjs
```

## Gotchas

- Draw a rectangle from (300, 200) to (560, 420) and a circle from (700, 227) to (866, 393). Connect (560, 310) to (701, 310). Drag the circle by its top through (403, 227), (377, 227) and (313, 227), then back. Watch the shaft at (506, 310). The tail stays on the right edge while the circle crosses the left edge. Repeat from (565, 310). The outside snap follows the outline to the left at x=294 when the circle reaches (313, 227), then returns to x=566.

- At 100% draw a rectangle from (300, 200) to (400, 300) and a diamond from (600, 200) to (700, 300). Connect (405, 250) to (595, 250) with a **Straight** arrow. Drag the diamond by its top vertex to (462, 200). The tail stays at x=406 and the tip reaches x=412. At (450, 200) look for a dot. The ends are about one pixel apart. Continue to (390, 200) and check the shaft runs from x=400 to x=340. At (265, 200) the tail should meet the left side at x=294 while the tip reaches x=215. Move farther to (160, 200). Once the shapes are apart, the tail should meet the left side at x=294 and the tip should reach x=216. Return to (650, 200) and reload. Both six-unit gaps should return.
- Repeat the rectangle-to-diamond connection above. Drag the top vertex from (650, 200) to (390, 255). Both ends meet near (340, 306). Drag it again to (249, 255). The arrow should reappear from (294, 280) to (199, 306). Undo once and reload. Both ends should meet again. Move the diamond away to verify the connection survived.
- Draw a rectangle from (600, 200) to (700, 300) and connect (416, 250) to (595, 250). Keep the first end free. Drag the rectangle by its top edge until the left edge reaches x=432. The shaft should span x=416 to x=426. Move the left edge to x=300. The shaft should now run from x=416 to x=406. Repeat with the arrow reversed and with an ellipse and a diamond.
- Draw a **Round** diamond from (400, 200) to (600, 400) with a 4 px stroke. Drag a straight arrow from (445, 355) to (555, 245). Save, reload and switch the diamond to **Sharp**. Both ends should remain attached. Repeat with Alt held from (760, 200) to (555, 245) and check the tip.
- Draw an arrow first and a filled rectangle beside it. Drag the tip inside. The shaft should stay visible over the fill during the drag and after release. Escape before release cancels the change. Undo after release restores both position and layer order.
- Rotate a filled **Round** square 45°. End a **Straight** or **Elbow** arrow just above its rounded top. Expect the usual gap from the curve. A straight tip dropped well inside stays at the drop point.
- Check the middle of a rectangle edge. At 100% zoom the highlight appears 14 pixels outside it and disappears at 15. A straight arrow snapped to the midpoint leaves 5 canvas units plus half the target stroke width, 6 with the default stroke. [Move guides](snapping.md) have a separate threshold.
- Group the original side-by-side boxes and their Loopback arrow. Rotate the group 90° and reload. The return path should run to the right of the stacked boxes without crossing either one.
- For **Elbow** and **Loopback**, drag between two distinct points inside one box. Reload and move the box. Both points should follow. A click or a drag back to its start adds no arrow. Hold Ctrl only at release to free just the tip. Dragging a bound arrow by its shaft alone detaches it from both boxes.
- Draw a 400 × 20 sharp diamond from (300, 240) to (700, 260). Draw a rectangle from (800, 190) to (920, 310). Connect (705, 250) to (795, 250). Drag the top of the rectangle from (860, 190) to (269, 198), then one pixel down. The tip should stay on the left at x=209. Move the rectangle back to check that both ends still follow.
- On a fresh board draw an ellipse from (300, 190) to (391, 311) and a rectangle from (600, 217) to (801, 284). Connect (590, 280) to (396, 250). Drag the rectangle by (700, 217) to (484, 255), then one pixel left. The tip stays near (391, 251) and the tail moves from (378, 302) to (377, 303).
