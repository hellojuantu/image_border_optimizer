# Layers and drawing

Select or edit an annotation without moving it above another layer. Reorder layers explicitly to change the visible overlap.

## Sub-features

- `draw` creates a selectable shape.
- `select` targets an exposed or obscured layer.
- `multi` selects several layers by dragging a marquee or toggling individual objects.
- `group` keeps objects together across edits and reloads until ungrouped.
- `delete` removes the current selection.
- `order` changes which image covers the overlap.
- `ink` draws freehand strokes.
- `text` edits a label in place.

## How to get to it (user POV)

Choose **Pen**, **Rectangle**, **Arrow**, **Ellipse** or **Line** and drag on the canvas. Use **Text** to add a label and double-click it to edit. Click with **Select** or choose a row under **Layers**. Use **Move up**, **Move down** or the drag handle to change the order.

With **Select** active, drag from empty canvas around multiple objects. Shift-click an object to add or remove it. Press Cmd+G on macOS or Ctrl+G elsewhere to group the selection. Drag a member to move the group. Use Cmd+Shift+G or Ctrl+Shift+G to ungroup. Press Delete to remove the selected objects.

## Driving it with Playwright

Preconditions: Use the blank canvas at 100% zoom. The overlap tests supply blue and green images.

- **Draw and export.** Run `.agent/skills/verify-image-border-optimizer/check.cjs proof`. Inspect the selected rectangle and the graphite stroke in the downloaded PNG. After reload the same layer can be resized from 180 to 120 pixels.
- **Select and move.** Run `node --test --test-name-pattern='selecting a lower layer|layer controls' test/editor.test.cjs`. Selecting blue keeps green visible on top. Moving blue up changes the exported overlap to blue.
- **Select several.** Run `node --test --test-name-pattern='marquee selection' test/editor.test.cjs`. Check the marquee selects both objects. Shift-clicking a member twice should remove it and then add it back.
- **Group and restore.** Follow the same test through grouping, dragging and reload. Both members must move by the same offset and retain their separation. After reload, moving one member must still move both.
- **Ungroup and delete.** Check that the ungroup shortcut makes members independently selectable. Select one and press Delete. The other object must remain. When several objects are selected, Delete should remove only that selection.
- **Drag and draw.** Run `node --test --test-name-pattern='releasing a lower|rectangle handle|two-point pen|long strokes' test/editor.test.cjs`. A drag keeps the grabbed layer selected. The opposite corner stays fixed through a reverse resize. Isolated pen clicks leave separate dots. Arrow and line endpoints move independently.
- **Edit.** Run `node --test --test-name-pattern='editing text|reverse drags' test/editor.test.cjs`. Revised text stays behind the newer rectangle. Reverse drags and inspector edits agree on the displayed bounds.

## Gotchas

Start a marquee off the objects. Starting on an object moves it. Keep keyboard focus outside text inputs when using shortcuts. The arrow buttons and the drag handle are different entry points. Report drag coverage separately. A selected row alone cannot prove the stacking order. Check the overlap pixel too.

## Diagrams

Run `node --test --test-concurrency=3 test/shape_label.test.cjs test/connectors.test.cjs test/arrow_gestures.test.cjs test/eraser.test.cjs test/alignment.test.cjs test/clipboard.test.cjs test/commit.test.cjs`.

Double-click a shape or press Enter. Move it after entering text and check that its label and attached arrows follow. Try straight, elbow and loopback routes. Drag one endpoint away and press Escape before releasing. Move its original node to verify the binding survived. Copy the whole diagram to a second board and edit one label independently. Sweep across a group with the eraser, retrace it with Alt, then release. A single undo should reverse the entire committed stroke.
