# Moving, resizing and rotating

## Sub-features

- Move objects, resize from corners and rotate around a shared pivot.
- Check geometry, labels, ink and connector attachments after rotation, cancellation and reopening.

## How to get to it

Use a blank canvas at 100% zoom. Press R and drag from (400, 240) to (600, 320). Press V and select the rectangle. Use the canvas handles for geometry changes. Properties contains style controls.

## Driving it

1. Drag the rectangle body 40 units right, then undo and reselect it. Drag a corner with Shift to keep proportions and with Alt to keep the center fixed. Shift+Alt preserves both. Undo each resize and reselect the rectangle. Alt on a corner leaves one rectangle. Alt on the body creates a [copy](selection.md). Undo the copy and reselect the original.
2. Drag the rotation handle from (500, 216) to (564, 280). Expect a quarter turn. Drag the visible lower-left corner from (460, 380) to (440, 420). The opposite corner stays at (540, 180). Saved width and height are 240 and 100 along the rotated axes. Undo once to get the rotated 200 × 80 rectangle back.
3. Undo the rotation, reselect and zoom in. The handle stays 24 screen pixels above the top edge. Shift-drag it toward a diagonal and check that the angle snaps in 15° steps, including 45°.
4. Select two boxes with Ctrl+A and resize the selection. Their positions and sizes scale together. Undo once, reselect both with Ctrl+A, group them with Ctrl+G and pull one corner horizontally outward. The group scales proportionally. Start rotating it and press Escape before release. Both members return to their resized positions. Undo now reverses the resize.
5. Label a wide rectangle `Plan`, connect the facing edges of two boxes with default strokes and rotate it 90°. Save and reopen. Check the label and outline in the PNG. The connector stays six board units from the visible edge and follows a move. Sweep Eraser inside an unlabeled hollow rotated box and then across its visible edge. Only the edge crossing should fade it. Press Escape to cancel.

```sh
node --test test/rotation_axis.test.cjs
node --test test/shift_recompute.test.cjs test/mirror_resize.test.cjs test/round_outline.test.cjs
node --test test/transform.test.cjs test/group_resize.test.cjs test/rotation.test.cjs test/rotation_storage.test.cjs test/rotated_hits.test.cjs test/rotated_bindings.test.cjs
node --test --test-name-pattern='cross the opposite corner' test/context_menu.test.cjs
```

Repeat a 90° rotation with a 1 px arrow and a 4 px arrow at the same coordinates. Check that the shaft rotates around the same point in both cases. Repeat with the arrow grouped with a rectangle. Neither stroke width nor arrowhead size should shift the pivot.

## Gotchas

- Pause a rotation near 20° and press Shift without moving. Release the pointer to save 15°. One Undo restores the original angle.
- Rotate a hollow **Round** rectangle 45°. Draw a marquee about two pixels beyond its visible outline. It should select the rectangle. Change to **Sharp**, deselect and repeat the same marquee. The corners now extend outside it.
- Draw a horizontal arrow between interior points halfway down the two [connector boxes](connectors.md). Select the arrow and only the left box. Alt-drag the top left corner straight up 20 pixels. The stationary tip stays bound and follows a later move of the right box.
- Repeat with a diagonal arrow from (375, 180) to (725, 220). Alt-drag the top left corner straight down 80 pixels to mirror vertically. The tip moves to (725, 180) and detaches from the unselected box. The left end stays bound. Undo restores both bindings.
- Drag a corner exactly onto its opposite corner, pause, then cross both axes. The shape should expand again from the same anchor. A cancelled pointer during a resize should restore the prior geometry with no undo entry.
- The storage suite opens a diamond with a string angle of `"45"`. Expect **Could not open this board.** The current drawing must remain intact and Undo should still remove the original diamond.
