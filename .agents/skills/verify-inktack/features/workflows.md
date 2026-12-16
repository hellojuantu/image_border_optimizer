# Editing across features

## Sub-features

- Canvas deletion, group order and delayed paste across undo and redo
- Exporting a search match and comparing paper colors across grid changes
- Checking cropped pixels after mirroring, saving, reopening and touch navigation

## How to get to it

Start each check at 100% on a fresh board. For cropping, use a 120 × 80 image with a red left half and blue right half.

## Driving it

```sh
node --test test/pending_paste.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
node --test test/crop.test.cjs .agents/skills/verify-inktack/crop.test.cjs
```

1. Draw a rectangle, save it, then add a diamond. Press Ctrl+O and confirm **Open board** before choosing the saved file. Undo once to recover both shapes. Redo to return to the rectangle.
2. Group a rectangle with a diamond. Add an ellipse. Select the group and click **Bring to front**. Both members move above the ellipse. Undo restores the previous order.
3. **Finish a paste after drawing.** Draw a rectangle. Right-click blank space at (350, 430) and choose **Paste**. Hold the clipboard read until after drawing and releasing a diamond. Resolve it with `Late`. Expect Late, Diamond, Rectangle from top to bottom. Undo twice, checking that Late disappears first and Diamond second. Compare [completion during a drag](recovery.md).
4. **Export from Find.** Double-click to create `Review one` and then `Review two`, pressing Escape after each. Press Ctrl+F and enter `review`. Expect **Review two** first. Press Enter for **Review one**, then Tab to focus **Previous match**. Press Ctrl+Shift+E and choose **SVG → Save SVG**. The file contains a single text element reading `Review one`. Focus returns to the canvas.
5. Insert two images together. Save and reopen the drawing. Check both are editable and can move independently.
6. Cancel a selection export with Escape. Press Delete and undo once. The selected shape returns.
7. Set the paper to `#123456` and save a canvas PNG. Toggle **Grid** and save again. The two files must be identical. Undo twice to restore plain white paper.
8. **Transfer a mirrored crop.** Drop the image at (440, 220). Draw a rectangle from (410, 310) to (590, 330). Select all and group. Alt-drag the bottom right corner to (410, 330). Double-click the image at (500, 260), press Enter, drag its left edge from (440, 260) to (500, 260) and press Enter again. Save the board and open it in a fresh profile. Export both versions with **Canvas**, **Paper** and **1×**. In both PNGs expect red at (140, 60) and white at (80, 60).
9. **Crop by touch.** At 320 × 568 drop the original image at (100, 180). Tap **Fit → Properties → Crop image**. Drag the left edge to the center and lift. Pan offscreen with two fingers and tap **Return to content → Cancel crop**. Check the whole image returns. Repeat with the [pinch and rotation check](mobile.md) before **Apply crop**. The retained half is 60 pixels wide and the **Canvas** PNG at **1×** is blue at (50, 60).

## Gotchas

- Mirroring reverses which source pixels survive the same visible crop. The reopened image keeps its horizontal flip and the left half of the source. The unmirrored phone crop keeps the right half.
- The suite controls clipboard timing. Use a disposable profile for manual checks.
