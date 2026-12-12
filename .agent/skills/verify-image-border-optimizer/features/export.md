# Export

Save or copy a flattened image from any thumbnail, or export all canvases in order. To keep objects editable, use [Save board](canvases.md).

## Sub-features

- `png` downloads one canvas as a PNG.
- `batch` saves a ZIP or individual PNGs.
- `copy` writes a PNG to the clipboard.
- `recover` handles cancellation, missing picker support and write failures.

## How to get to it (user POV)

Reveal the thumbnails with **Show panels** on an empty desktop board or **Canvases and layers** on a phone. Choose **Export PNG** or **Copy image** below the desired thumbnail. For a batch, choose **Main menu → Settings → Export mode**, save and choose **Export all**. Without folder picker support the editor falls back to ZIP. Without a save picker it downloads the ZIP directly.

## Driving it with Playwright

- **PNG.** Run `.agent/skills/verify-image-border-optimizer/check.cjs proof`. At 1× the 180 × 100 rectangle exports as `Whiteboard.png` at 220 × 140 with 20 pixels of space on each side.
- **Inactive canvas.** Run `node --test test/commit.test.cjs`. Edit text, switch canvases and export the previous thumbnail. Check the new text changes the PNG width. Copy the inactive canvas and check the requested image dimensions and current selection.
- **ZIP and folder.** Run `node --test --test-name-pattern='ZIP|folder export' test/editor.test.cjs`. The ZIP picker opens before rendering. Read back the files and verify their order, duplicate suffixes and preservation of existing files.
- **Recovery.** Run `node --test --test-name-pattern='cancelling|failed write|failed compression|rejected clipboard' test/editor.test.cjs`. Cancellation starts no download. Failures release the editor and avoid a success message.

## Gotchas

The suite substitutes picker responses and reads files back from browser storage. It checks PNG data passed to a simulated clipboard and handles rejected writes. Report native dialogs, system clipboard and live compression separately if exercised.
