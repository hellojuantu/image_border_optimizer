# Image layers and paste

```sh
.agent/skills/verify-inktack/check.cjs run import images
```

Use [tile.png](../../../../test/fixtures/tile.png) or synthetic images. The suites simulate file selection, drops, clipboard data and permission errors. Add `welcome` for **Getting started → Open images** and `settings` for main menu navigation.

## Insert a batch or drop files

- Draw a rectangle. Use **Insert image** to choose `first.png` and `second.png` together. Expect one canvas with `second.png` selected above `first.png` and Rectangle. Undo once to leave only Rectangle. Repeat with I and then 9 on the same page using the same files. Each shortcut opens one picker and each batch undoes together.
- Drop a broken PNG alongside a valid image. Only the valid layer appears and **New canvas** still works. Drop another image on the inactive canvas row. It should land in the center of the active canvas without switching rows. Collapse the sidebar and drop at (8, 200) at the default view. The image’s top left should follow the pointer.
- Insert a 2000 × 1200 screenshot. It should fit between the panels and retain both dimensions in the [saved board](canvases.md).

## Choose what to paste

- Cut a group containing a labeled shape and an arrow. Undo, create another canvas and paste. Selecting one member selects the group. Undo removes only the pasted copy.
- Copy a rectangle and right-click blank space. **Paste copied layers** places an editable rectangle at the click. **Paste from clipboard** uses the supplied system text. A layer copied in a different tab falls back to its text. Inside a font field, cut and paste stay in the field.
- Supply one item with unavailable SVG, readable PNG and text. **Paste** should insert one image. Make the PNG unavailable too. **Main menu → Paste image** should report no images and leave the canvas unchanged. Right-click **Paste** should insert editable text. Denied access should show a permissions error.

## Finish a delayed read

- Pause image decoding or a clipboard read in the suite. Undo a drawing, then finish the read. The insertion should appear and undo separately. Repeat after switching from A to B, then again after A → B → A. Expect **Canvas changed** and no insertion on either canvas.
- Finish a paste while dragging out a rectangle. Expect **Finish the current action and try again**. Release to keep the rectangle. Repeat with the read completing after release. Expect both layers. For other pending edits, check [layer menus and reordering](layers.md), [text and width focus](properties.md) and [Find](navigation.md).

## Reorder, crop and mirror

- Overlap two images. **Send to back** should update the layer list and disable **Send backward**. Move the image up in the list and check the visible overlap and exported PNG.
- Double-click an image. Drag two crop edges and press Enter. One Undo restores the entire frame. Redo, reopen the crop and pull the edges back to recover the source. Escape mid-drag should restore the last committed crop. Repeat after rotating and zooming. See [phone crop controls](mobile.md).
- Group a red-left, blue-right image with a rectangle. Alt-drag a group corner across the vertical center to mirror it. Double-click the image to select the member and press Enter to crop. Remove the visible left half and press Enter. The remaining pixels should be red. Compare the canvas, [PNG](export.md) and reopened board.
