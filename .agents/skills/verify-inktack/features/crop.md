# Crop and mirror images

## Sub-features

Recoverable crops, rotated handles, group flips on both axes, touch controls and pixel checks after export and board transfer.

## How to get to it

At 100% zoom drop a 120 × 80 PNG with a red left half and blue right half at (440, 220). Double-click the image or select it and press Enter. On a phone use **Properties → Crop image**. Start each check with the full image.

## Driving it

1. Drag the left edge to x = 500 and the top to y = 240. Press Enter. Expect a blue 60 × 60 frame at (500, 240). One Undo restores both edges. Redo, reopen the crop and pull the top left corner past (440, 220). Click outside to recover all 120 × 80 pixels.
2. Shrink the frame to its upper left quarter. Drag its interior beyond the bottom right of the source and apply. The frame stops at the blue lower right quarter. Reopen, move it back and choose **Cancel crop**. The last committed quarter remains.
3. Rotate the image 90° clockwise. Move one crop handle, then press Escape while dragging another. Release and check that the whole rotated image returns. Reopen, zoom to 200% around (500, 260) and drag (580, 140) to (540, 200). **Apply crop** should leave a 90 × 60 frame measured along the image axes.
4. Draw a rectangle from (410, 310) to (590, 330). Press Ctrl+A and Ctrl+G. Alt-drag the group corner from (590, 330) to (410, 330) to flip horizontally. Double-click the image to select the member, press Enter, drag its visible left edge to the center and press Enter again. The remaining half is red. Save the board and reopen it in a fresh profile. The reopened image should retain `flipX` and the left half of the source. In both full canvas PNGs check red at (140, 60) and white at (80, 60).
5. At 320 × 568 drop the tile at (100, 180), tap **Fit** and start a crop. Properties closes. Drag the left edge from x = 100 to 160, lift, then pan offscreen with two fingers. Tap **Return to content** and **Cancel crop**. Expect the original image. Repeat with **Apply crop**. The saved width is 60 and the PNG shows blue. Repeat with a horizontal wheel pan to check the compact controls.

```sh
node --test test/crop.test.cjs test/mirrored_image.test.cjs test/mirror_resize.test.cjs test/image_board.test.cjs test/viewport.test.cjs test/export_svg_image.test.cjs .agents/skills/verify-inktack/crop.test.cjs
node --test .agents/skills/verify-inktack/import-crop.test.cjs
```

## Gotchas

- Drag the right crop edge left. Right-click the discarded strip over empty paper to apply the crop. Expect the canvas menu. Undo once to restore the full image.
- Space-drag and Ctrl+F keep a crop pending. Escape cancels it. Opening another layer’s context menu applies the crop first. Escape then closes only the menu.
- Outside crop mode, select a single square image with red in its upper left corner. Drag the lower left handle past the upper right on both axes. Red moves to the lower right. Undo, rotate 90° and Alt-drag a handle across the center. Escape before release restores the rotated image.
- Group a four-color tile with a rectangle. Start with red and green above blue and yellow. Alt-drag across the vertical center to swap columns. Cross the horizontal center and cancel mid-drag with Escape. Only the column swap remains. Complete the vertical flip, undo, redo and reload. Expect yellow and blue above green and red.
- Set `flipX` to null or extend the saved crop beyond the source. Opening either board should fail and preserve the current drawing.
- A saved board retains the source. A transparent SVG export should embed only the cropped pixels and preserve both flips, rounded corners and 50% opacity. For a blue square inside a red border, crop to the blue square and check all four edges of the 3× PNG for red bleed.
