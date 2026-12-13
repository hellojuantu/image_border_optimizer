# Editing across features

## Sub-features

- Canvas deletion, group order and delayed paste across undo and redo
- Exporting a search match, an inactive canvas or a complete set of canvases
- Checking cropped pixels after mirroring, saving, reopening and touch navigation

## How to get to it

Start each check with a fresh board at 100% zoom. Use **Main menu → New canvas** for extra canvases. For the two crop checks use a 120 × 80 image named `colors.png` with red on the left half and blue on the right. Export the whole canvas at 1× on white paper for pixel comparisons.

## Driving it

```sh
node --test test/pending_paste.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
node --test test/crop.test.cjs .agent/skills/verify-inktack/crop.test.cjs
```

1. **Delete and restore a canvas.** Draw a rectangle, diamond and ellipse on three successive canvases, each starting at (360, 180). Select **Canvas 2.png** and confirm **Delete canvas → Delete**. **Whiteboard.png** becomes active. Undo restores the middle row in place and leaves the rectangle visible. Reopen that row, select Diamond and press Right once. Its x position becomes 361. The third canvas still holds only the ellipse.
2. **Reorder a group.** Draw a rectangle and a diamond side by side, press Ctrl+A then Ctrl+G and add an ellipse. Double-click the diamond and drag its layer handle above Ellipse. The order stays Ellipse, Diamond, Rectangle. Press Escape and repeat the drag. Both group members move above Ellipse. Undo restores the original order. Redo and reload to verify Diamond, Rectangle, Ellipse.
3. **Finish a paste after drawing.** Draw a rectangle. Right-click blank space at (350, 430) and choose **Paste**. Hold the clipboard read until after drawing and releasing a diamond. Resolve it with `Late`. Expect Late, Diamond, Rectangle from top to bottom. Undo twice, checking that Late disappears first and Diamond second. Compare [completion during a drag](recovery.md).
4. **Export from Find.** Double-click to create `Review one` and then `Review two`, pressing Escape after each. Press Ctrl+F and enter `review`. Expect **Review two** first. Press Enter for **Review one**, then Tab to focus **Previous match**. Press Ctrl+Shift+E and choose **SVG → Save SVG**. The file contains a single text element reading `Review one`. Focus returns to the canvas.
5. **Export another row.** Draw a rectangle on the first canvas and an ellipse on the second. Save **Settings → File names → Numbered (1, 2, …)** and reload. Select Ellipse on the second canvas. On the first row choose **Export canvas → SVG → Transparent → Save SVG**. Expect `1.svg` with just the rectangle. Repeat from that row with **SVG → All → Transparent → Save ZIP**. Check that `1.svg` matches the first download byte for byte and `2.svg` contains the ellipse. The second canvas and Ellipse stay selected.
6. **Retry a folder export.** Repeat the two drawings with **Canvas names** and **Export mode → Separate files**. Prepare a folder containing a file `Whiteboard.svg` with text `original` and a directory `Canvas 2.svg`. Choose **Export → SVG → All → Save files** and cancel. **All** stays selected without a success message. Retry into that folder. Both originals survive. Expect the rectangle in `Whiteboard (2).svg` and the ellipse in `Canvas 2 (2).svg`, with no browser download.
7. **Separate the grid from the paper.** Draw a rectangle, create a second canvas and return to the first. Set **Main menu → Background** to `#123456`. Save a canvas PNG, turn on **Grid** and save again. The files match byte for byte. The second canvas stays white with Grid off. Return to the first and undo twice. The dots disappear first and the paper turns white second.
8. **Transfer a mirrored crop.** Drop the image at (440, 220). Draw a rectangle from (410, 310) to (590, 330). Select all and group. Alt-drag the bottom right corner to (410, 330). Double-click the image at (500, 260), press Enter, drag its left edge from (440, 260) to (500, 260) and press Enter again. Save the board and open it in a fresh profile. In both canvas PNGs expect red at (140, 60) and white at (80, 60).
9. **Crop by touch.** At 320 × 568 drop the original image at (100, 180). Tap **Fit → Properties → Crop image**. Drag the left edge to the center and lift. Pan offscreen with two fingers and tap **Return to content → Cancel crop**. Check the whole image returns. Repeat with **Apply crop**. The retained half is 60 pixels wide and the PNG is blue at (50, 60).

## Gotchas

- Mirroring reverses which source pixels survive the same visible crop. The reopened image keeps its horizontal flip and the left half of the source. The unmirrored phone crop keeps the right half.
- The suite controls clipboard timing and redirects the folder picker to browser storage. Use a disposable folder for a manual retry. A browser without folder access offers a ZIP instead.
