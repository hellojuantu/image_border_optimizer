# Layers and drawing

Select an object to edit it. Its position in the stack changes only when you reorder layers.

## Sub-features

- `draw` creates shapes, text and pen strokes.
- `connect` binds arrow endpoints and labels to objects.
- `select` targets one or several objects on the canvas or in **Layers**.
- `rotate` turns an object around its center.
- `arrange` groups, aligns, distributes and reorders objects.
- `lock` protects layers and groups from edits.
- `erase` previews removals before release.
- `history` undoes and redoes edits.

## How to get to it (user POV)

Drag with **Rectangle**, **Diamond**, **Ellipse**, **Arrow** or **Line**. A completed shape switches to **Select**. Press Q to keep the tool active. **Pen** and **Eraser** already stay active. Use **Text** for standalone text. Double-click a shape or arrow, or select it and press Enter, for an attached label.

Drag from empty canvas to select several objects. Shift-click objects or layer names to toggle membership. Group with Ctrl+G. Ctrl+Shift+G removes the outer group and keeps any inner groups together. Double-click to enter one group level at a time. Escape leaves the group. Duplicate with Alt-drag or Ctrl+D, nudge with arrow keys and remove with Delete. Hover or focus a layer to reorder it with **Move up** or **Move down**, or drag the row handle. Select two independent objects to align them and three to distribute them.

Select a rectangle, diamond, ellipse, stroke, image or standalone text. Drag the round handle above it to rotate. Hold Shift to snap to 15° steps. Drag an endpoint to change the direction of a line or arrow. Hold Ctrl or Cmd to suspend arrow binding.

Right-click an object or press Shift+F10 on its layer. Choose **Lock** or use Ctrl+Shift+L. Hover or focus a desktop row to reveal **Lock layer**. On touch screens, tap **Layer actions** to duplicate or delete, or use the visible lock button. Click or tap a locked object or group member to show a read-only outline. Choose **Unlock selection** beside the outline. **Unlock layer** stays visible on locked rows.

## Driving it with Playwright

Start at 100% zoom on a blank board.

- **Draw.** Run `node --test test/tool_lifecycle.test.cjs test/drawing.test.cjs`. Compare one shape with repeated drawing under Q. Test Shift constraints, separate pen marks and cancellation.
- **Text.** Run `node --test test/text_editing.test.cjs test/typography.test.cjs test/text_alignment.test.cjs`. Double-click a label, compose text, insert a line break and change fonts. Align text to the bottom right and rotate the container. Check the caret and compare the ink before and after committing at 150% zoom.
- **Image layers.** Run `node --test test/image_properties.test.cjs test/image_board.test.cjs test/crop.test.cjs`. Insert a large screenshot and check all four handles fit. Try rounded edges, opacity, all four stacking buttons and an HTTPS link. Duplicate the layer and change the copy independently. Enter crop with the button, Enter or a double-click. Drag, cancel, apply, undo, rotate and expand back to the full image. Check the exported PNG and reopen the editable board. Cropping keeps the original pixels in the board file.
- **Group transforms.** Run `node --test test/nested_groups.test.cjs test/group_editing.test.cjs test/alt_drag.test.cjs test/group_resize.test.cjs test/mirrored_image.test.cjs test/selection_style.test.cjs`. Enter a nested group, duplicate one member and check that locking applies to the whole group. Drag corners of a mixed group. Test Alt for centered scaling and Shift for proportional scaling of loose shapes. Check linked arrows, mirrored pen strokes and exported image pixels. Cancel with Escape, then commit a second resize and undo once. Mixed style changes should affect only eligible layers.
- **Transform.** Run `node --test test/transform.test.cjs test/mobile.test.cjs`. Check that only style controls show at first. Expand **Transform** to edit position, dimensions or rotation. On the release example at 568 × 320, tap **Properties → Transform** and check all five inputs are in view. Select a group or locked layer and check the section disappears.
- **Alignment guides.** Run `node --test test/smart_guides.test.cjs test/guide_drag.test.cjs`. Drag a rectangle near an arrow tip. Hold Cmd on macOS or Ctrl elsewhere to align within eight screen pixels. Release the key before dropping to resume free movement. Check both axes while moving a group, Escape cancellation and a single undo. Guides must disappear from the canvas on release and never appear in a PNG or saved board.
- **Rotation.** Run `node --test test/rotation.test.cjs test/rotation_storage.test.cjs test/rotated_bindings.test.cjs test/rotated_hits.test.cjs`. Draw a rectangle from (360, 180) to (520, 260). Drag from (440, 156) to (376, 220) for a quarter turn counterclockwise. Undo once, redo, reload and check the angle on duplicated and pasted groups. Save a board while editing rotated text and reopen it in a fresh profile. Check the PNG margins and marquee hits against the rotated outline. Verify that connectors meet the visible edges and labels stay in place on commit.
- **Style.** Run `node --test test/board.test.cjs test/style_clipboard.test.cjs`. Copy a style with Ctrl+Alt+C and paste with Ctrl+Alt+V. Use Cmd+Option on Mac. Undo once and check the original styles. Set a custom stroke, independent fill, dashed line and 50% opacity. Reload and check the properties. Incomplete color input and invalid numeric edits should preserve the last valid value.
- **Selection and order.** Run `node --test --test-name-pattern='selecting a lower layer|layer controls|marquee selection|releasing a lower|rectangle handle|long strokes|editing text|reverse drags' test/editor.test.cjs`. Select blue below green. The overlap stays green until blue moves up. Check the exported pixel. Group and drag two objects, reload, ungroup and delete both. The unrelated line remains.
- **Layer actions.** Run `node --test test/keyed_layers.test.cjs test/context_menu.test.cjs test/lock.test.cjs`. Relabel and reorder a row, then delete its neighbor. Check the remaining move buttons. Lock a labeled shape and reload. Check that editable objects underneath still receive clicks. Tap a locked object with no editable hit, pan and zoom, and check the padlock follows it. The PNG stays unchanged. Lock a group, try erasing and pressing Delete, then unlock it via either member.
- **Labels and arrows.** Run `node --test test/shape_label.test.cjs test/arrow_labels.test.cjs test/arrow_label_gap.test.cjs test/connectors.test.cjs test/arrow_gestures.test.cjs test/arrow_modifier.test.cjs`. Connect two shapes, move and resize one, then reload. Check straight, elbow and loopback routes. Drag an endpoint away and press Escape. Move the original node to confirm it still follows. Check short arrows keep labels clear of the wings in the PNG. Color the paper and confirm that only the arrow disappears under its label.
- **Arrange and undo.** Run `node --test test/alignment.test.cjs test/history.test.cjs test/eraser.test.cjs`. Distribute a group and two shapes. Member offsets stay fixed. Sweep over a group with **Eraser** and retrace with Alt to recover it. Ctrl+Z reverses one committed gesture and Ctrl+Shift+Z reapplies it. Pan and zoom stay put.

## Gotchas

Keep focus outside editable fields for canvas shortcuts. The drag test in `test/keyed_layers.test.cjs` checks the layer handle and canvas switcher separately from the move buttons. Use [Image layers and paste](import.md) for copying editable objects across canvases.
