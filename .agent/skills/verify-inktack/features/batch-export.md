# Exporting all canvases

## Sub-features

- ZIP archives, separate files, canvas order and duplicate names
- Validation across canvases, cancellation and delayed writes

## How to get to it

Draw a 100 × 70 rectangle on **Whiteboard**. Add a canvas, draw a 120 × 100 ellipse and rename that canvas `Whiteboard` too. In **Main menu → Settings** choose **Canvas names** and **ZIP archive**, then **Save**. Open [Export](export.md) on the second canvas and choose **All → Transparent**. Expect **2 canvases** in place of Copy.

## Driving it

```sh
node --test test/export_batch.test.cjs test/export_image.test.cjs test/export_svg_image.test.cjs test/editor.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
node --test .agent/skills/verify-inktack/export-retry.test.cjs .agent/skills/verify-inktack/folder-retry.test.cjs
```

1. Choose [PNG](png.md) at 2× and **Save ZIP**. Open the archive and verify its checksums. Expect `Whiteboard.png` at 280 × 220 then `Whiteboard (2).png` at 320 × 280. Both have zero alpha at (0, 0). With identical `3em Arial` labels on two identical canvases, compare both 1× entries byte for byte with the preview.
2. Repeat with [SVG](svg.md) at 320 px screen width. All area buttons fit. **Canvas** brings back **Copy SVG code** and **All** hides it again. Expect `Whiteboard.svg` at 140 × 110 without white paper and `Whiteboard (2).svg` identical to the second canvas preview. Repeat both formats with **Settings → Export mode → Separate files** in an empty folder.
3. Choose **File names → Numbered (1, 2, …)**, restore **ZIP archive**, save and reload. Select the second ellipse and use **Export canvas** on the first row. Save a transparent `1.svg` containing only the rectangle. Reopen that row and save **SVG → All → Transparent**. The first entry must match `1.svg` byte for byte. The ellipse belongs in `2.svg` and stays selected on the active second canvas.
4. Restore **Canvas names** and **Separate files** with canvases named `Whiteboard` and `Canvas 2`. Cancel **Save files** for SVG. The dialog stays open without a download or success message. Retry in a folder containing a file `Whiteboard.svg` and a directory `Canvas 2.svg`. Both survive. Expect the rectangle in `Whiteboard (2).svg` and ellipse in `Canvas 2 (2).svg`. Two canvases named `map` beside an existing `map.png` should produce `map (2).png` and `map (3).png`.
5. At 5% zoom drag a rectangle from (340, 200) to (540, 360) on the second canvas. From either row choose **All → PNG → 3×**. Both output modes must block saving before any write. Choose 1× or return to **Canvas** on the valid row to clear the warning. Repeat from either row with a 16 × 16 vector enlarged to 8001 × 8000 on one canvas. **All → SVG** must report **too large to embed** even when the preview is valid.
6. With the original duplicate names, delay the first PNG encoding at 1× during **Save ZIP**. Press Escape, delete the selected ellipse and resume. The later `Whiteboard (2).png` must still match the captured transparent preview byte for byte.
7. Cancel the ZIP picker and check for no download or canvas change. Simulate **ZIP failed** with the preview open. Switching to **Canvas** clears the alert and enables **Save PNG**. For both ZIP and folder output, delay the write, close the dialog and reject the write with **Disk full**. Expect a visible editor alert, no **Export complete** and a responsive canvas.

## Gotchas

- The suites simulate pickers. Check native cancellation and collisions in a disposable folder. The ZIP picker should open before encoding. Without folder access, expect a ZIP and a warning. Without a ZIP picker, check browser downloads.
- In an empty folder fail the second write after creating its file. Retry **Save files**. Expect the original `Whiteboard.svg` and empty `Canvas 2.svg` to survive. Check the rectangle in `Whiteboard (2).svg` and the ellipse in `Canvas 2 (2).svg`.
