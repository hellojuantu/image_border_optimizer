# Import and arrange images

## Sub-features

Multi-file selection, drop targets, MIME filtering, image decoding, fit, stacking, styling and resizing. See [clipboard](clipboard.md) for pasted images and [crop](crop.md) for mirrored pixels.

## How to get to it

On a fresh board choose **Getting started → Open images**. Cancel once and check that the guide stays visible. Open [tile.png](../../../../test/fixtures/tile.png) and expect one editable layer on **Whiteboard.png**. In an existing drawing use **Insert image**, I or 9 with canvas focus. On a phone open **More tools**.

## Driving it

1. Draw a rectangle on a blank canvas. Click **Insert image** and choose two copies of the tile named `first.png` and `second.png` together. Expect one canvas with `second.png` selected above `first.png` and Rectangle. Undo once to leave Rectangle. Repeat with I and then 9 on the same page. Each opens the same multi-file picker once and accepts the same pair again.
2. Drop a broken PNG and a valid `photo.png` together. Expect a warning for the broken file and only the photo added. Choose **New canvas**. Drop a 100 × 80 tile on the inactive row. The active canvas stays selected and the tile centers between its panels. Collapse the sidebar and drop at (8, 200) at the default view. The new layer starts at (8, 200).
3. Insert a 700 × 200 image first on an empty canvas. Check its center after both panels appear. Repeat with a 2000 × 1200 screenshot. Zoom should fit it between the panels and **Save board** should preserve both dimensions.
4. Overlap blue and green images with green on top. Select green and choose **Send to back**. Its row moves below blue and **Send backward** disables. Use **Move up** on green. Check that green covers blue both on screen and in the full canvas PNG.
5. Set **Round**, 50% opacity and a web link on the tile. Duplicate it, check **Open link** on the copy, then remove its link and choose **Sharp**. Delete the copy and verify the original still has all three settings.
6. At 390 × 844 drag the top left handle 100 pixels left and 60 up. Rotate to 844 × 390 and drag the opposite handle 40 right and 30 down. Expect a total increase of 140 × 90.

```sh
node --test test/image_entry.test.cjs test/image_properties.test.cjs test/editor.test.cjs test/welcome.test.cjs test/board_file.test.cjs test/clipboard.test.cjs test/pending_paste.test.cjs test/activity.test.cjs test/mobile.test.cjs .agent/skills/verify-inktack/menu-target.test.cjs
node --test .agent/skills/verify-inktack/import-crop.test.cjs
.agent/skills/verify-inktack/check.cjs drive upload 'Open images' test/fixtures/tile.png within region Layers expect button tile.png root click 'Main menu' download 'Save board'
```

The drive command saves a board with a single `tile.png` layer. Reopen that file to check the image before testing multiple imports.

## Gotchas

- Supply PNG bytes as `tile.bin` with MIME type `application/octet-stream` through the simulated picker. Save and reopen the board and compare the PNGs. The pixels should match. For the drop check, give `tile.bin` the MIME type `image/png` and `ignored.png` the type `application/octet-stream`. Only the first imports, with the normalized name `tile.png`.
- Pause decoding in the clipboard suite. Undo a rectangle and resume. The image appears and undoes separately. Repeat after switching A → B and A → B → A. Both visits should show **Canvas changed. Try importing again.** and add nothing to either canvas.
- Pause two imports in the activity suite and finish the second first. **Importing images** stays visible until both finish. Expect two rows and no progress bar.
- Lock a group containing a rectangle and an ellipse. Pause a tile import and press Shift+F10 on the Rectangle row. Resume decoding while **Unlock** has focus. Press Enter. Both members unlock and focus returns to Rectangle. Undo relocks the group and a second Undo removes the tile.
