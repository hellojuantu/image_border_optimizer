# Import and arrange images

## Sub-features

Multi-file selection, drop targets, MIME filtering, image decoding, fit, stacking, styling and resizing. See [clipboard](clipboard.md) for pasted images and [crop](crop.md) for mirrored pixels.

## How to get to it

On a fresh board choose **Getting started → Open images**. Cancel once and check that the guide stays visible. Open [tile.png](../../../../test/fixtures/tile.png) and expect one editable layer on **Whiteboard.png**. In an existing drawing use **Insert image**, I or 9 with canvas focus. On a phone open **More tools**.

## Driving it

1. Draw a rectangle on a blank canvas. Click **Insert image** and choose two copies of the tile named `first.png` and `second.png` together. Both images are selected, with `first.png` on the left and `second.png` on the right. At 100% zoom the gap is 50 px. Rectangle stays unselected. Undo once to leave Rectangle. Repeat with I and then 9 on the same page. Each opens the same multi-file picker once and accepts the same pair again.
   At 200% zoom drop three different-sized images together. The first two align at the top with a 25-unit gap. The last image centers below them, 25 units below the taller image. The pointer marks the center of the entire grid.
2. Drop a broken PNG and a valid `photo.png` together. Expect a warning for the broken file and only the photo added. Press Escape and drop a 100 × 80 tile at (8, 200) at the default view. The new layer starts at (8, 200).
3. Insert a 700 × 200 image first on an empty canvas. Check its center in the space beside the inspector. Repeat with a 2000 × 1200 screenshot. Zoom should fit it beside the inspector and **Save board** should preserve both dimensions.
4. Overlap blue and green images with green on top. Select green and choose **Send to back**. Blue covers it. Click **Send backward** again and verify that the order stays the same. Select green again and click **Bring forward** in Properties, or right-click green and choose **Move up**. Check that green covers blue both on screen and in the full canvas PNG.
5. Set **Round**, 50% opacity and a web link on the tile. Duplicate it, check **Open link** on the copy, then remove its link and choose **Sharp**. Delete the copy and verify the original still has all three settings.
6. At 390 × 844 drag the top left handle 100 pixels left and 60 up. Rotate to 844 × 390 and drag the opposite handle 40 right and 30 down. Expect a total increase of 140 × 90.

```sh
node --test test/image_entry.test.cjs test/image_properties.test.cjs test/editor.test.cjs test/welcome.test.cjs test/board_file.test.cjs test/clipboard.test.cjs test/pending_paste.test.cjs test/activity.test.cjs test/mobile.test.cjs .agent/skills/verify-inktack/menu-target.test.cjs
node --test .agent/skills/verify-inktack/import-crop.test.cjs
.agent/skills/verify-inktack/check.cjs drive upload 'Open images' test/fixtures/tile.png within group 'Canvas objects' expect button tile.png root click 'Main menu' download 'Save board'
```

The drive command saves a board with a single `tile.png` layer. Reopen that file to check the image before testing multiple imports.

## Gotchas

- Supply PNG bytes as `tile.bin` with MIME type `application/octet-stream` through the simulated picker. Save and reopen the board and compare the PNGs. The pixels should match. For the drop check, give `tile.bin` the MIME type `image/png` and `ignored.png` the type `application/octet-stream`. Only the first imports, with the normalized name `tile.png`.
- Pause image decoding. Undo a rectangle and resume. The image appears and undoes separately. Repeat with a different board opened during the wait. Expect **Canvas changed. Try importing again.** and no insertion.
- Pause two imports in the activity suite and finish the second first. **Importing images** stays visible until both finish. Expect two images and no progress bar.
- Lock a group containing a rectangle and an ellipse. Pause a tile import and press Shift+F10 with the Rectangle object focused. Resume decoding while **Unlock** has focus. Press Enter. Both members unlock and focus returns to Rectangle. Undo relocks the group and a second Undo removes the tile.
