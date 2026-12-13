# Export

Save or copy a flattened image from any canvas row, or export all canvases in order. To keep objects editable, use [Save board](canvases.md).

## Sub-features

- `png` downloads one canvas as a PNG.
- `batch` saves a ZIP or individual PNGs.
- `copy` writes a PNG to the clipboard.
- `recover` handles cancellation, missing picker support and write failures.

## How to get to it (user POV)

Reveal the canvas list with **Show panels** on an empty desktop board or **Canvases and layers** on a phone. Choose **Export PNG** or **Copy image** in the desired row. For a batch, choose **Main menu → Settings → Export mode**, save and choose **Export all**. Without folder picker support the editor falls back to ZIP. Without a save picker it downloads the ZIP directly.

## Driving it with Playwright

- **PNG.** Run `.agent/skills/verify-inktack/check.cjs proof`. At 1× the 180 × 100 rectangle exports as `Whiteboard.png` at 220 × 140 with 20 pixels of space on each side. Check 140 × 220 after the quarter turn and after changing themes and reloading. Editing the rotated width to 120 gives 140 × 160. Insert the original PNG on a new canvas and export again. The 260 × 180 result adds a 20-pixel margin around the original pixels. Compare the files in both OS modes.
- **Rotated ink.** Run `node --test test/rotated_hits.test.cjs test/rotation.test.cjs`. Check the margins of tilted rectangles, ellipses, diamonds and pen caps. Verify the rotation handle at zoom, Shift snapping, resizing along local axes and cancelling a group rotation.
- **Inactive canvas.** Run `node --test test/commit.test.cjs`. Edit text, switch canvases and export the previous row. Check the new text changes the PNG width. Copy the inactive canvas and check the requested image dimensions and current selection.
- **ZIP and folder.** Run `node --test --test-name-pattern='ZIP|folder export' test/editor.test.cjs`. The ZIP picker opens before rendering. Read back the files and verify their order, duplicate suffixes and preservation of existing files.
- **Recovery.** Run `node --test --test-name-pattern='cancelling|failed write|failed PNG encoding|PNG and ZIP exports|rejected clipboard' test/editor.test.cjs`. Cancellation starts no download. Failures release the editor and avoid a success message.

## Gotchas

The suite substitutes picker responses and reads files back from browser storage. It checks PNG data passed to a simulated clipboard and handles rejected writes. Compare the downloaded PNG with its ZIP entry and check that neither export makes a network request. Report native dialogs and system clipboard separately if exercised.
