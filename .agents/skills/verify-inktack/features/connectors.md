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
9. Select a rectangle and two bound arrows with different routes. **Route** shows **Mixed**. Choose **Elbow**. Only the arrows change, both stay connected and one Undo restores both routes.
10. Cover a rectangle’s left edge with a photo or a locked, filled shape. Draw an arrow into the covered area. Move the rectangle by its exposed edge. The tip stays put. Repeat with an unlocked, filled shape on top. The tip follows that shape.

```sh
node --test test/binding_occlusion.test.cjs test/arrow_stacking.test.cjs test/selection_route.test.cjs
node --test test/same_target_route.test.cjs test/group_arrow_order.test.cjs test/round_outline.test.cjs
node --test test/arrow_anchors.test.cjs test/diamond_contact.test.cjs test/arrow_route.test.cjs test/connectors.test.cjs test/arrow_modifier.test.cjs test/arrow_gestures.test.cjs test/rotated_bindings.test.cjs test/alt_drag.test.cjs test/arrow_labels.test.cjs test/arrow_label_gap.test.cjs
node --test .agents/skills/verify-inktack/geometry.test.cjs .agents/skills/verify-inktack/label-position.test.cjs
```

## Gotchas

- Draw a **Round** diamond from (400, 200) to (600, 400) with a 4 px stroke. Drag a straight arrow from (445, 355) to (555, 245). Save, reload and switch the diamond to **Sharp**. Both ends should remain attached. Repeat with Alt held from (760, 200) to (555, 245) and check the tip.
- Draw an arrow first and a filled rectangle beside it. Drag the tip inside. The shaft should stay visible over the fill during the drag and after release. Escape before release cancels the change. Undo after release restores both position and layer order.
- Rotate a filled **Round** square 45°. End a **Straight** or **Elbow** arrow just above its rounded top. Expect the usual gap from the curve. A straight tip dropped well inside stays at the drop point.
- Check the middle of a rectangle edge. At 100% zoom the highlight appears 14 pixels outside it and disappears at 15. A straight arrow snapped to the midpoint leaves 5 canvas units plus half the target stroke width, 6 with the default stroke. [Move guides](snapping.md) have a separate threshold.
- Group the original side-by-side boxes and their Loopback arrow. Rotate the group 90° and reload. The return path should run to the right of the stacked boxes without crossing either one.
- For **Elbow** and **Loopback**, drag between two distinct points inside one box. Reload and move the box. Both points should follow. A click or a drag back to its start adds no arrow. Hold Ctrl only at release to free just the tip. Dragging a bound arrow by its shaft alone detaches it from both boxes.
